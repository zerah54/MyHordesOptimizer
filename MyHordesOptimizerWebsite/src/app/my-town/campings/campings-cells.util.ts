import { BURIED_RUIN_ID } from '../../_abstract_model/const';
import { CampingBonus } from '../../_abstract_model/types/camping-bonus.class';
import { Cell } from '../../_abstract_model/types/cell.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { localizedLabel, normalizeString } from '../../_core/utilities/string.utils';

/** Coordonnées tapées par le joueur : « 5/-3 », « [5 ; -3] », « 5 -3 ». */
const COORDINATES: RegExp = /^\s*\[?\s*(-?\d+)\s*[/;,\s]\s*(-?\d+)\s*]?\s*$/;

/** Case où camper : nom du bâtiment ou désert, coordonnées affichées et distance. */
export interface CampingCell {
    readonly x: number;
    readonly y: number;
    readonly displayed_x: number;
    readonly displayed_y: number;
    readonly nb_km: number;
    readonly place: string;
    /** Bâtiment, déterré ou non. */
    readonly has_building: boolean;
    /** Places dans le bâtiment ; nul sans bâtiment déterré ou sans limite. */
    readonly capacity: number | null;
    /** Chance de survie apportée par la case à qui a une place : bâtiment et distance. */
    readonly points: number;
}

/**
 * Cases de la carte où l'on peut camper : bâtiments d'abord, puis les plus favorables, puis les plus proches.
 * @param {readonly Cell[]} cells Cases de la carte.
 * @param {readonly Ruin[]} ruins Référentiel des bâtiments.
 * @param {CampingBonus} bonus Bonus de camping.
 * @param {string} locale Langue du site.
 * @returns {CampingCell[]} Cases, ville exclue.
 */
export function campingCells(cells: readonly Cell[], ruins: readonly Ruin[], bonus: CampingBonus, locale: string): CampingCell[] {
    const ruins_by_id: ReadonlyMap<number, Ruin> = new Map<number, Ruin>(ruins
        .filter((ruin: Ruin): boolean => ruin.id >= 0)
        .map((ruin: Ruin): [number, Ruin] => [ruin.id, ruin]));
    return cells
        .filter((cell: Cell): boolean => !cell.is_town)
        .map((cell: Cell): CampingCell => {
            const ruin: Ruin | undefined = ruins_by_id.get(cell.ruin_id);
            return {
                x: cell.x,
                y: cell.y,
                displayed_x: cell.displayed_x,
                displayed_y: cell.displayed_y,
                nb_km: cell.nb_km,
                place: placeOf(cell, ruin, locale),
                has_building: cell.ruin_id === BURIED_RUIN_ID || ruin !== undefined,
                capacity: ruin?.capacity !== undefined && ruin.capacity >= 0 ? ruin.capacity : null,
                // Bâtiment enseveli : compté comme le désert, le cas le moins favorable.
                points: (ruin?.camping ?? bonus.desert_bonus) + (bonus.dist_chances[Math.min(bonus.dist_chances.length - 1, cell.nb_km)] ?? 0)
            };
        })
        .sort((cell_a: CampingCell, cell_b: CampingCell): number =>
            Number(cell_b.has_building) - Number(cell_a.has_building) || cell_b.points - cell_a.points || cell_a.nb_km - cell_b.nb_km || cell_a.place.localeCompare(cell_b.place));
}

/** « Bâtiment [x ; y] ». */
export function cellLabel(cell: CampingCell): string {
    return `${cell.place} ${cellCoordinates(cell)}`;
}

export function cellCoordinates(cell: Pick<CampingCell, 'displayed_x' | 'displayed_y'>): string {
    return `[${cell.displayed_x} ; ${cell.displayed_y}]`;
}

/**
 * Cases qui répondent à une recherche : par coordonnées, sinon par nom de bâtiment ; les bâtiments seuls sans recherche.
 * @param {readonly CampingCell[]} cells Cases triées.
 * @param {string} query Recherche.
 * @param {number} limit Nombre de résultats au plus.
 * @returns {CampingCell[]} Résultats, dans l'ordre reçu.
 */
export function searchCells(cells: readonly CampingCell[], query: string, limit: number): CampingCell[] {
    const coordinates: RegExpExecArray | null = COORDINATES.exec(query);
    if (coordinates !== null) {
        const x: number = Number(coordinates[1]);
        const y: number = Number(coordinates[2]);
        return cells.filter((cell: CampingCell): boolean => cell.displayed_x === x && cell.displayed_y === y);
    }
    const searched: string = normalizeString(query.trim());
    return cells
        .filter((cell: CampingCell): boolean => cell.has_building && (searched === '' || normalizeString(cell.place).includes(searched)))
        .slice(0, limit);
}

/** Nom de la case : son bâtiment (`ruin`, absent s'il n'est pas connu), sinon le désert. */
export function placeOf(cell: Cell, ruin: Ruin | undefined, locale: string): string {
    if (cell.ruin_id === BURIED_RUIN_ID) {
        return $localize`Bâtiment enseveli`;
    }
    return ruin === undefined ? $localize`Désert` : localizedLabel(ruin.label, locale);
}
