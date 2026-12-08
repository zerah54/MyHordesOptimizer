import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { Item } from '../../_abstract_model/types/item.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { citizenEntries, GlobalSearchIndex, itemEntries, ruinEntries } from '../../structure/header/global-search/global-search.util';

/** Index de la recherche de la carte : objets, bâtiments et citoyens vivants (les morts n'ont pas de position). */
export function mapSearchIndex(items: readonly Item[], ruins: readonly Ruin[], citizens: readonly Citizen[], locale: string): GlobalSearchIndex {
    return new Map([
        ['items', itemEntries(items, locale)],
        ['ruins', ruinEntries(ruins, locale)],
        ['citizens', citizenEntries(citizens.filter((citizen: Citizen): boolean => !citizen.is_dead), '')]
    ]);
}

/** Ids des cases portant l'un des bâtiments. */
export function ruinCellIds(cells: readonly Cell[] | undefined, ruin_ids: ReadonlySet<number>): Set<number> {
    const ids: Set<number> = new Set<number>();
    if (ruin_ids.size === 0) return ids;
    for (const cell of cells ?? []) {
        if (ruin_ids.has(cell.ruin_id)) ids.add(cell.cell_id);
    }
    return ids;
}

/** Ids des cases où se trouvent les citoyens ; un citoyen vivant qu'aucune case ne porte est en ville. */
export function citizenCellIds(cells: readonly Cell[] | undefined, citizen_ids: ReadonlySet<number>, citizens: readonly Citizen[] | undefined): Set<number> {
    const ids: Set<number> = new Set<number>();
    if (citizen_ids.size === 0 || !cells) return ids;
    const found: Set<number> = new Set<number>();
    for (const cell of cells) {
        for (const citizen of cell.citizens ?? []) {
            if (!citizen_ids.has(citizen.id)) continue;
            ids.add(cell.cell_id);
            found.add(citizen.id);
        }
    }
    const in_town: boolean = (citizens ?? []).some((citizen: Citizen): boolean =>
        citizen_ids.has(citizen.id) && !citizen.is_dead && !found.has(citizen.id));
    const town: Cell | undefined = in_town ? cells.find((cell: Cell): boolean => cell.is_town) : undefined;
    if (town) ids.add(town.cell_id);
    return ids;
}

/** Ids enregistrés dans les options de la carte : seuls les entiers sont gardés, sans doublon. */
export function sanitizeSpottedIds(value: unknown): number[] {
    if (!Array.isArray(value)) return [];
    return [...new Set<number>(value.filter((id: unknown): id is number => Number.isInteger(id)))];
}
