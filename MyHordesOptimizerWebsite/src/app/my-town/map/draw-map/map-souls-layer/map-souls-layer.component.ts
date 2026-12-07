import { afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, input, InputSignal, Signal, viewChildren } from '@angular/core';

import { MapRoutePoint } from '../../../../_abstract_model/types/map-route.class';
import { soulCellProbabilities, SoulZone, SoulZones } from '../../../../_abstract_model/types/soul-zones.class';
import { FlightFrames, flightFrames, orderAroundSquare, PositionFrame, RotationFrame, zoneOutline } from './soul-flight.util';

/** Avance sur l'arrivée à laquelle le virage commence, en ms. */
const TURN_LEAD_MS: number = 220;
const PALETTE_SIZE: number = 6;
const DASH: string = '0.25 0.15';
/** Retards (ms) des fantômes de la traînée derrière l'âme. */
const TRAIL_LAGS: readonly number[] = [120, 240, 360, 480];

interface Halo {
    readonly key: string;
    readonly left: string;
    readonly top: string;
    readonly opacity: number;
}

interface Outline {
    readonly path: string;
    readonly palette: string;
    readonly dash: string | null;
}

interface SoulPin {
    readonly key: string;
    readonly left: string;
    readonly top: string;
}

interface Wanderer extends SoulPin {
    /** Cases parcourues en boucle. */
    readonly cells: readonly MapRoutePoint[];
}

interface SoulsView {
    readonly halos: Halo[];
    readonly outlines: Outline[];
    readonly fixed: SoulPin[];
    readonly wanderers: Wanderer[];
}

function cellLeft(cell: MapRoutePoint): string {
    return `calc(${cell.x} * var(--mho-cell))`;
}

function cellTop(cell: MapRoutePoint): string {
    return `calc(${cell.y} * var(--mho-cell))`;
}

/**
 * Calque des zones d'âmes : contour par zone, lueur par case selon sa probabilité, âme errante qui parcourt
 * les cases restantes. Positionné comme le calque des tracés (unités de case, `--mho-cell`).
 */
@Component({
    selector: 'mho-map-souls-layer',
    templateUrl: './map-souls-layer.component.html',
    styleUrls: ['./map-souls-layer.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        'aria-hidden': 'true',
        '[style.--mho-souls-columns]': 'width()',
        '[style.--mho-souls-rows]': 'height()'
    }
})
export class MapSoulsLayerComponent {
    /** Largeur de la carte, en cases. */
    public readonly width: InputSignal<number> = input.required();
    /** Hauteur de la carte, en cases. */
    public readonly height: InputSignal<number> = input.required();
    public readonly soulZones: InputSignal<SoulZones | null> = input.required();
    /** Image de l'objet « âme errante ». */
    public readonly soulIcon: InputSignal<string> = input.required();

    /** Faux sous « moins d'animations » ou sans Web Animations : âmes fixes, sans traînée. */
    protected readonly animated: boolean = typeof Element.prototype.animate === 'function'
        && !(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    protected readonly trail_lags: readonly number[] = TRAIL_LAGS;
    protected readonly view_box: Signal<string> = computed((): string => `0 0 ${this.width()} ${this.height()}`);

    protected readonly layer: Signal<SoulsView | null> = computed((): SoulsView | null => {
        const zones: SoulZones | null = this.soulZones();
        if (zones === null || zones.zones.length + zones.found_cells.length === 0) return null;
        const halos: Halo[] = [];
        soulCellProbabilities(zones).forEach((p: number, key: string): void => {
            const [x, y]: number[] = key.split(',').map(Number);
            halos.push({ key, left: cellLeft({ x, y }), top: cellTop({ x, y }), opacity: Number((0.15 + p * 0.7).toFixed(2)) });
        });
        const fixed: SoulPin[] = zones.found_cells.map((c: MapRoutePoint): SoulPin => ({ key: `f${c.x},${c.y}`, left: cellLeft(c), top: cellTop(c) }));
        const wanderers: Wanderer[] = [];
        const outlines: Outline[] = [];
        zones.zones.forEach((zone: SoulZone, index: number): void => {
            if (zone.cells.length === 0) return;
            if (zone.cells.length === 1) {
                const cell: MapRoutePoint = zone.cells[0];
                if (!zones.found_cells.some((f: MapRoutePoint): boolean => f.x === cell.x && f.y === cell.y)) {
                    fixed.push({ key: `z${index}`, left: cellLeft(cell), top: cellTop(cell) });
                }
            } else {
                const ordered: MapRoutePoint[] = orderAroundSquare(zone.cells);
                wanderers.push({ key: `z${index}`, left: cellLeft(ordered[0]), top: cellTop(ordered[0]), cells: ordered });
            }
            // Retrait croissant : les contours de zones qui se recouvrent restent distincts.
            outlines.push({
                path: zoneOutline(zone.cells, 0.06 + (index % 4) * 0.05),
                palette: `zone-${index % PALETTE_SIZE}`,
                dash: zone.cells.length > 1 ? DASH : null
            });
        });
        return { halos, outlines, fixed, wanderers };
    });

    private readonly movers: Signal<readonly ElementRef<HTMLElement>[]> = viewChildren<ElementRef<HTMLElement>>('mover');

    public constructor() {
        afterRenderEffect((onCleanup: (cleanup: () => void) => void): void => {
            const view: SoulsView | null = this.layer();
            const movers: readonly HTMLElement[] = this.movers().map((ref: ElementRef<HTMLElement>): HTMLElement => ref.nativeElement);
            if (view === null || !this.animated || movers.length === 0) return;
            const animations: Animation[] = movers.flatMap((element: HTMLElement): Animation[] =>
                this.fly(element, view.wanderers[Number(element.dataset['wanderer'])].cells, Number(element.dataset['lag'])));
            onCleanup((): void => animations.forEach((animation: Animation): void => animation.cancel()));
        });
    }

    /** Anime un élément le long des cases, en boucle ; `lag` décale un fantôme de traînée derrière l'âme. */
    private fly(element: HTMLElement, cells: readonly MapRoutePoint[], lag: number): Animation[] {
        const flight: FlightFrames = flightFrames(cells);
        const position: Keyframe[] = flight.position.map((frame: PositionFrame): Keyframe => ({
            offset: frame.offset,
            easing: 'linear',
            transform: `translate(calc(${frame.dx} * var(--mho-cell)), calc(${frame.dy} * var(--mho-cell)))`
        }));
        const animations: Animation[] = [element.animate(position, { duration: flight.cycle, iterations: Infinity, delay: lag === 0 ? 0 : -(flight.cycle - lag) })];

        const image: HTMLElement | null = element.querySelector('img');
        if (image !== null) {
            const rotation: Keyframe[] = flight.rotation.map((frame: RotationFrame): Keyframe => ({
                offset: frame.offset, easing: frame.easing, transform: `rotate(${frame.angle}deg)`
            }));
            animations.push(image.animate(rotation, { duration: flight.cycle, iterations: Infinity, delay: -TURN_LEAD_MS }));
        }
        return animations;
    }
}
