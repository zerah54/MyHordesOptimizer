import { MapRoutePoint } from '../../../../_abstract_model/types/map-route.class';

/** Arête orientée de la bordure d'un ensemble de cases (intérieur à droite, axe y vers le bas). */
interface BorderEdge {
    readonly from: MapRoutePoint;
    readonly dx: number;
    readonly dy: number;
}

function vertexKey(p: MapRoutePoint): string {
    return `${p.x},${p.y}`;
}

function format(value: number): string {
    return String(Number(value.toFixed(4)));
}

/**
 * Orientation de l'âme en degrés : `atan2(dy, dx) − 90`, ramenée à moins d'un demi-tour de `previous`
 * (valeur cumulée, jamais réduite à ±180) pour que la rotation prenne le plus court chemin.
 */
export function soulHeading(previous: number | null, dx: number, dy: number): number {
    const angle: number = Math.atan2(dy, dx) * 180 / Math.PI - 90;
    if (previous === null) return angle;
    return previous + ((((angle - previous) % 360) + 540) % 360 - 180);
}

/**
 * Chemin SVG (unités de case) de la bordure extérieure d'un ensemble de cases : une boucle par bloc,
 * sommets aux seuls changements de direction, chaque côté rentré de `inset` vers l'intérieur.
 */
export function zoneOutline(cells: readonly MapRoutePoint[], inset: number): string {
    const edges: Map<string, BorderEdge[]> = new Map();
    const unit: Map<string, BorderEdge> = new Map();
    const add = (from: MapRoutePoint, dx: number, dy: number): void => {
        const edge: BorderEdge = { from, dx, dy };
        unit.set(`${vertexKey(from)}>${dx},${dy}`, edge);
    };
    for (const { x, y } of cells) {
        add({ x, y }, 1, 0);
        add({ x: x + 1, y }, 0, 1);
        add({ x: x + 1, y: y + 1 }, -1, 0);
        add({ x, y: y + 1 }, 0, -1);
    }
    // Une arête partagée par deux cases est parcourue dans les deux sens : elle est intérieure.
    unit.forEach((edge: BorderEdge): void => {
        const to: MapRoutePoint = { x: edge.from.x + edge.dx, y: edge.from.y + edge.dy };
        if (unit.has(`${vertexKey(to)}>${-edge.dx},${-edge.dy}`)) return;
        edges.set(vertexKey(edge.from), [...(edges.get(vertexKey(edge.from)) ?? []), edge]);
    });

    const used: Set<BorderEdge> = new Set();
    const loops: string[] = [];
    edges.forEach((starts: BorderEdge[]): void => {
        for (const first of starts) {
            if (used.has(first)) continue;
            const loop: BorderEdge[] = [];
            let current: BorderEdge | undefined = first;
            while (current && !used.has(current)) {
                used.add(current);
                loop.push(current);
                const end: string = vertexKey({ x: current.from.x + current.dx, y: current.from.y + current.dy });
                current = edges.get(end)?.find((e: BorderEdge): boolean => !used.has(e));
            }
            loops.push(loopPath(loop, inset));
        }
    });
    return loops.join('');
}

/** Sommets d'une boucle d'arêtes unitaires, décalés vers l'intérieur de `inset` le long des deux côtés adjacents. */
function loopPath(loop: readonly BorderEdge[], inset: number): string {
    const points: string[] = [];
    loop.forEach((edge: BorderEdge, index: number): void => {
        const previous: BorderEdge = loop[(index + loop.length - 1) % loop.length];
        if (previous.dx === edge.dx && previous.dy === edge.dy) return;
        // Normale intérieure (droite du sens de parcours) de chacun des deux côtés.
        const x: number = edge.from.x + inset * (-previous.dy - edge.dy);
        const y: number = edge.from.y + inset * (previous.dx + edge.dx);
        points.push(`${points.length === 0 ? 'M' : 'L'}${format(x)} ${format(y)}`);
    });
    return `${points.join('')}Z`;
}

/** Durée d'un déplacement d'une case, en ms ; proportionnelle à la distance parcourue. */
const MS_PER_CELL: number = 1800;
/** Durée d'un virage, en ms. */
const TURN_MS: number = 550;
/** Demi-tour du cercle de recherche : le départ du tour est le coin haut-gauche, à cette tolérance près. */
const START_TOLERANCE_DEG: number = 30;

export interface PositionFrame {
    readonly offset: number;
    /** Décalage par rapport à la première case, en cases. */
    readonly dx: number;
    readonly dy: number;
}

export interface RotationFrame {
    readonly offset: number;
    readonly angle: number;
    readonly easing: 'linear' | 'ease-in-out';
}

export interface FlightFrames {
    /** Durée d'un tour complet, en ms. */
    readonly cycle: number;
    readonly position: PositionFrame[];
    readonly rotation: RotationFrame[];
}

/**
 * Ordonne les cases d'une zone (au plus un carré 2×2) dans le sens horaire autour de leur centre, à partir
 * du haut-gauche : le vol ne coupe jamais en diagonale entre deux cases voisines du tour.
 */
export function orderAroundSquare(cells: readonly MapRoutePoint[]): MapRoutePoint[] {
    const cx: number = cells.reduce((sum: number, c: MapRoutePoint): number => sum + c.x, 0) / cells.length;
    const cy: number = cells.reduce((sum: number, c: MapRoutePoint): number => sum + c.y, 0) / cells.length;
    const rank = (c: MapRoutePoint): number => (((Math.atan2(c.y - cy, c.x - cx) * 180 / Math.PI + 135 + START_TOLERANCE_DEG) % 360) + 360) % 360;
    return [...cells].sort((a: MapRoutePoint, b: MapRoutePoint): number => rank(a) - rank(b));
}

/**
 * Images clés d'un tour de vol (au moins 2 cases) : position à vitesse constante, et cap dont chaque virage
 * (`TURN_MS`, adouci) part du départ du déplacement ; l'appelant l'avance de l'anticipation voulue.
 */
export function flightFrames(cells: readonly MapRoutePoint[]): FlightFrames {
    const count: number = cells.length;
    const leg = (index: number): [number, number] => [
        cells[(index + 1) % count].x - cells[index % count].x,
        cells[(index + 1) % count].y - cells[index % count].y
    ];
    const starts: number[] = [0];
    for (let index: number = 0; index < count; index++) {
        starts.push(starts[index] + Math.hypot(...leg(index)) * MS_PER_CELL);
    }
    const cycle: number = starts[count];

    const position: PositionFrame[] = starts.map((time: number, index: number): PositionFrame => ({
        offset: time / cycle,
        dx: cells[index % count].x - cells[0].x,
        dy: cells[index % count].y - cells[0].y
    }));

    let heading: number = soulHeading(null, ...leg(count - 1));
    const rotation: RotationFrame[] = [{ offset: 0, angle: heading, easing: 'ease-in-out' }];
    for (let index: number = 0; index < count; index++) {
        heading = soulHeading(heading, ...leg(index));
        rotation.push({ offset: (starts[index] + TURN_MS) / cycle, angle: heading, easing: 'linear' });
        if (index < count - 1) {
            rotation.push({ offset: starts[index + 1] / cycle, angle: heading, easing: 'ease-in-out' });
        }
    }
    rotation.push({ offset: 1, angle: heading, easing: 'linear' });
    return { cycle, position, rotation };
}
