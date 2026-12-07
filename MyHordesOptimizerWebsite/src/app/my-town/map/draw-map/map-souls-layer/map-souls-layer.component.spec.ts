import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SoulZones } from '../../../../_abstract_model/types/soul-zones.class';
import { MapSoulsLayerComponent } from './map-souls-layer.component';

const THREE: SoulZones = {
    zones: [{ x: 1, y: 1, cells: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 1, y: 2 }] }],
    found_cells: []
};
const SINGLE: SoulZones = { zones: [{ x: 4, y: 3, cells: [{ x: 4, y: 3 }] }], found_cells: [] };

describe('MapSoulsLayerComponent', (): void => {
    let fixture: ComponentFixture<MapSoulsLayerComponent>;
    let animate: ReturnType<typeof vi.fn>;

    function render(zones: SoulZones | null): HTMLElement {
        fixture = TestBed.createComponent(MapSoulsLayerComponent);
        fixture.componentRef.setInput('width', 25);
        fixture.componentRef.setInput('height', 20);
        fixture.componentRef.setInput('soulZones', zones);
        fixture.componentRef.setInput('soulIcon', 'img/soul.gif');
        fixture.detectChanges();
        TestBed.tick();
        return fixture.nativeElement;
    }

    beforeEach((): void => {
        animate = vi.fn().mockReturnValue({ cancel: (): void => undefined });
        (Element.prototype as unknown as { animate: unknown }).animate = animate;
    });

    afterEach((): void => {
        delete (Element.prototype as unknown as { animate?: unknown }).animate;
        vi.restoreAllMocks();
        delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    });

    it('draws nothing without soul zones', (): void => {
        const element: HTMLElement = render(null);

        expect(element.querySelector('svg')).toBeNull();
        expect(element.querySelectorAll('.halo').length).toBe(0);
        expect(element.querySelectorAll('.soul').length).toBe(0);
    });

    it('draws a dashed outline and one halo per cell for a 3-cell zone', (): void => {
        const element: HTMLElement = render(THREE);

        expect(element.querySelectorAll('path.outline').length).toBe(1);
        expect(element.querySelector('path.outline')?.getAttribute('stroke-dasharray')).not.toBeNull();
        expect(element.querySelectorAll('.halo').length).toBe(3);
        expect(element.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 25 20');
    });

    it('lights only the remaining cells', (): void => {
        const element: HTMLElement = render(THREE);

        expect(element.querySelectorAll('.halo').length).toBe(THREE.zones[0].cells.length);
    });

    it('skips empty zones but keeps the original index for the palette', (): void => {
        const element: HTMLElement = render({ zones: [{ x: 0, y: 0, cells: [] }, THREE.zones[0]], found_cells: [] });

        expect(element.querySelectorAll('path.outline').length).toBe(1);
        expect(element.querySelector('path.outline')?.classList.contains('zone-1')).toBe(true);
    });

    it('animates the soul, its 4 trail ghosts and its heading, in infinite loops', (): void => {
        render(THREE);

        expect(animate).toHaveBeenCalledTimes(6);
        for (const call of animate.mock.calls) {
            expect(call[1].iterations).toBe(Infinity);
        }
        const trail_delays: number[] = animate.mock.calls.slice(0, 4).map((call: unknown[]): number => (call[1] as { delay: number }).delay);
        expect(trail_delays.every((delay: number): boolean => delay < 0)).toBe(true);
    });

    it('loops the position back to the first cell', (): void => {
        render(THREE);

        const frames: Keyframe[] = animate.mock.calls[4][0];
        expect(frames[frames.length - 1]['transform']).toBe(frames[0]['transform']);
    });

    it('flies a 4-cell zone around the square without diagonal steps', (): void => {
        render({ zones: [{ x: 4, y: 2, cells: [{ x: 4, y: 2 }, { x: 5, y: 2 }, { x: 4, y: 3 }, { x: 5, y: 3 }] }], found_cells: [] });

        const frames: Keyframe[] = animate.mock.calls[4][0];
        const moves: string[] = frames.map((f: Keyframe): string => String(f['transform']));
        expect(moves.length).toBe(5);
        expect(moves[1]).toContain('calc(1 * var(--mho-cell)), calc(0 * var(--mho-cell))');
        expect(moves[2]).toContain('calc(1 * var(--mho-cell)), calc(1 * var(--mho-cell))');
        expect(moves[3]).toContain('calc(0 * var(--mho-cell)), calc(1 * var(--mho-cell))');
    });

    it('cancels the previous animations when the zones change', (): void => {
        const cancel: ReturnType<typeof vi.fn> = vi.fn();
        animate.mockReturnValue({ cancel });
        render(THREE);

        fixture.componentRef.setInput('soulZones', SINGLE);
        fixture.detectChanges();
        TestBed.tick();

        expect(cancel).toHaveBeenCalledTimes(6);
    });

    it('flies a soul and its trail across a multi-cell zone', (): void => {
        render(THREE);

        expect(animate).toHaveBeenCalled();
    });

    it('keeps a one-cell zone solid with a fixed soul', (): void => {
        const element: HTMLElement = render(SINGLE);

        expect(element.querySelector('path.outline')?.hasAttribute('stroke-dasharray')).toBe(false);
        expect(element.querySelectorAll('.soul').length).toBe(1);
        expect(animate).not.toHaveBeenCalled();
    });

    it('keeps souls fixed under reduced motion', (): void => {
        window.matchMedia = vi.fn().mockReturnValue({ matches: true });

        const element: HTMLElement = render(THREE);

        expect(animate).not.toHaveBeenCalled();
        expect(element.querySelectorAll('.ghost').length).toBe(0);
        expect(element.querySelectorAll('.soul').length).toBe(1);
    });

    it('cancels the animations on destroy', (): void => {
        const cancel: ReturnType<typeof vi.fn> = vi.fn();
        animate.mockReturnValue({ cancel });
        render(THREE);

        fixture.destroy();

        expect(cancel).toHaveBeenCalled();
    });
});
