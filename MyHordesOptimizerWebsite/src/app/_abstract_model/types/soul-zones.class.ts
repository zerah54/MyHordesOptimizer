import { SoulZoneDTO, SoulZonesDTO } from '../dto/soul-zones.dto';
import { MapRoutePoint, toMapRoutePoint } from './map-route.class';

/** Zone d'âmes : case d'origine et cases encore possibles (coordonnées absolues). */
export interface SoulZone {
    readonly x: number;
    readonly y: number;
    readonly cells: readonly MapRoutePoint[];
}

export interface SoulZones {
    readonly zones: readonly SoulZone[];
    readonly found_cells: readonly MapRoutePoint[];
}

/** Convertit le DTO des zones d'âmes. */
export function toSoulZones(dto: SoulZonesDTO): SoulZones {
    return {
        zones: (dto.zones ?? []).map((z: SoulZoneDTO): SoulZone => ({ x: z.x, y: z.y, cells: (z.cells ?? []).map(toMapRoutePoint) })),
        found_cells: (dto.foundCells ?? []).map(toMapRoutePoint)
    };
}

function key(p: MapRoutePoint): string {
    return `${p.x},${p.y}`;
}

/**
 * Probabilité par case (clé "x,y") qu'elle contienne une âme : 1 − Π(1 − P_z), cases trouvées forcées à 1.
 * Une case trouvée couverte par k zones reçoit 1/k de chacune ; le reste est réparti sur les autres cases de la zone.
 */
export function soulCellProbabilities(zones: SoulZones): Map<string, number> {
    const found: Set<string> = new Set(zones.found_cells.map(key));
    const coverage: Map<string, number> = new Map();
    for (const zone of zones.zones) {
        for (const c of zone.cells) {
            coverage.set(key(c), (coverage.get(key(c)) ?? 0) + 1);
        }
    }

    const miss: Map<string, number> = new Map();
    for (const zone of zones.zones) {
        const attribution: Map<string, number> = new Map();
        const others: string[] = [];
        let sum: number = 0;
        for (const c of zone.cells) {
            const k: string = key(c);
            if (found.has(k)) {
                const a: number = 1 / (coverage.get(k) ?? 1);
                attribution.set(k, a);
                sum += a;
            } else {
                others.push(k);
            }
        }
        if (sum === 0) {
            others.forEach((k: string): void => { attribution.set(k, 1 / others.length); });
        } else if (sum >= 1 || others.length === 0) {
            attribution.forEach((a: number, k: string): void => { attribution.set(k, a / sum); });
            others.forEach((k: string): void => { attribution.set(k, 0); });
        } else {
            others.forEach((k: string): void => { attribution.set(k, (1 - sum) / others.length); });
        }
        attribution.forEach((p: number, k: string): void => { miss.set(k, (miss.get(k) ?? 1) * (1 - p)); });
    }

    const result: Map<string, number> = new Map();
    miss.forEach((m: number, k: string): void => { result.set(k, found.has(k) ? 1 : 1 - m); });
    found.forEach((k: string): void => { result.set(k, 1); });
    return result;
}
