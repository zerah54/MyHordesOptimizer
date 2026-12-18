import { loadBuildingRefs } from '../api/building-plans';
import { lang, mho_building_list_sort_key } from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ApiBuildingRef } from '../types/building-plan';
import { getI18N } from '../utils/i18n';
import { getStorageItem, setStorageItem } from '../utils/storage';

export type BuildingSortMode = 'native' | 'alpha' | 'tree' | 'defense';

/** Données triables d'une ligne de la liste des chantiers construits. */
export interface BuildingRow {
    name: string;
    defense: number;
}

const sort_modes: readonly BuildingSortMode[] = ['native', 'alpha', 'tree', 'defense'];
const select_id: string = 'mho-building-list-sort';

/** Compare deux noms selon la langue du jeu. */
function compareNames(a: string, b: string): number {
    return a.localeCompare(b, lang, { sensitivity: 'base' });
}

/** Nom et défense réelle d'une ligne : la valeur barrée (défense réduite) et le niveau sont ignorés. */
export function readBuildingRow(li: Element): BuildingRow {
    const name: string = (li.querySelector('.data > span')?.textContent ?? '').trim();
    const em: Element | null = li.querySelector('.data > em');
    let defense: number = 0;
    if (em) {
        const copy: Element = em.cloneNode(true) as Element;
        copy.querySelectorAll('s').forEach((struck: Element): void => struck.remove());
        const matched: RegExpMatchArray | null = (copy.textContent ?? '').replace(/\s/g, '').match(/(\d+)/);
        defense = matched ? parseInt(matched[1], 10) : 0;
    }
    return { name, defense };
}

/** Rang de chaque chantier (par libellé traduit) dans l'arbre du jeu : parcours en profondeur, rang d'affichage puis nom. */
export function buildTreeRanks(refs: readonly ApiBuildingRef[]): Map<string, number> {
    const children: Map<number | null, ApiBuildingRef[]> = new Map();
    const ids: Set<number> = new Set(refs.map((ref: ApiBuildingRef): number => ref.id));
    refs.forEach((ref: ApiBuildingRef): void => {
        /** Un parent absent laisse son enfant à la racine. */
        const parent: number | null = ref.parentId !== null && ref.parentId !== undefined && ids.has(ref.parentId) ? ref.parentId : null;
        children.set(parent, [...(children.get(parent) ?? []), ref]);
    });
    const ranks: Map<string, number> = new Map();
    const visit = (parent: number | null): void => {
        [...(children.get(parent) ?? [])]
            .sort((a: ApiBuildingRef, b: ApiBuildingRef): number =>
                (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || compareNames(getI18N(a.label) ?? a.uid, getI18N(b.label) ?? b.uid))
            .forEach((ref: ApiBuildingRef): void => {
                const name: string = getI18N(ref.label) ?? ref.uid;
                if (!ranks.has(name)) ranks.set(name, ranks.size);
                visit(ref.id);
            });
    };
    visit(null);
    return ranks;
}

/** Ordonne visuellement la liste via la propriété CSS `order` : les nœuds gérés par le jeu ne sont jamais déplacés. */
export function applyBuildingListOrder(list: HTMLElement, mode: BuildingSortMode, tree_ranks: Map<string, number> | null): void {
    const items: HTMLElement[] = Array.from(list.querySelectorAll<HTMLElement>(':scope > li'));
    if (mode === 'native' || (mode === 'tree' && !tree_ranks)) {
        list.style.removeProperty('display');
        list.style.removeProperty('flex-direction');
        items.forEach((li: HTMLElement): void => {
            li.style.removeProperty('order');
            if (li.getAttribute('style') === '') li.removeAttribute('style');
        });
        if (list.getAttribute('style') === '') list.removeAttribute('style');
        return;
    }
    const rows: { li: HTMLElement; row: BuildingRow }[] = items.map((li: HTMLElement): { li: HTMLElement; row: BuildingRow } => ({ li, row: readBuildingRow(li) }));
    const unknown_rank: number = Number.MAX_SAFE_INTEGER;
    rows.sort((a: { row: BuildingRow }, b: { row: BuildingRow }): number => {
        if (mode === 'defense' && a.row.defense !== b.row.defense) return b.row.defense - a.row.defense;
        if (mode === 'tree') {
            const diff: number = (tree_ranks!.get(a.row.name) ?? unknown_rank) - (tree_ranks!.get(b.row.name) ?? unknown_rank);
            if (diff !== 0) return diff;
        }
        return compareNames(a.row.name, b.row.name);
    });
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    rows.forEach((entry: { li: HTMLElement }, index: number): void => {
        entry.li.style.order = String(index);
    });
}

/** Rangs de l'arbre, chargés une fois ; `null` si le référentiel est indisponible. */
let tree_ranks_promise: Promise<Map<string, number> | null> | null = null;

/** Rangs de l'arbre des chantiers, depuis le référentiel. */
function getTreeRanks(): Promise<Map<string, number> | null> {
    tree_ranks_promise ??= loadBuildingRefs()
        .then((refs: ApiBuildingRef[]): Map<string, number> => buildTreeRanks(refs))
        .catch((): null => {
            tree_ranks_promise = null;
            return null;
        });
    return tree_ranks_promise;
}

/** Trie la liste selon le mode. */
async function sortBuildingList(list: HTMLElement, mode: BuildingSortMode): Promise<void> {
    applyBuildingListOrder(list, mode, mode === 'tree' ? await getTreeRanks() : null);
}

/** Ajoute sous la liste des chantiers construits un sélecteur de tri, mémorisé. */
export async function displayBuildingListSort(): Promise<void> {
    const container: Element | null = document.querySelector('#town-building-list');
    const list: HTMLElement | null = container?.querySelector<HTMLElement>('.town-buildings > ul') ?? null;
    const existing: Element | null = document.getElementById(select_id);

    if (!state.mho_parameters?.sort_building_list || !container || !list) {
        existing?.remove();
        if (list) applyBuildingListOrder(list, 'native', null);
        return;
    }

    const stored: unknown = await getStorageItem(mho_building_list_sort_key);
    const mode: BuildingSortMode = sort_modes.includes(stored as BuildingSortMode) ? stored as BuildingSortMode : 'native';

    if (!document.getElementById(select_id)) {
        const select: HTMLSelectElement = document.createElement('select');
        select.id = select_id;
        sort_modes.forEach((sort_mode: BuildingSortMode): void => {
            const option: HTMLOptionElement = document.createElement('option');
            option.value = sort_mode;
            option.textContent = getI18N(texts[`building_sort_${sort_mode}`]) ?? sort_mode;
            select.appendChild(option);
        });
        select.addEventListener('change', (): void => {
            const selected: BuildingSortMode = select.value as BuildingSortMode;
            void setStorageItem(mho_building_list_sort_key, selected);
            const current: HTMLElement | null = document.querySelector<HTMLElement>('#town-building-list .town-buildings > ul');
            if (current) void sortBuildingList(current, selected);
        });
        container.after(select);
    }
    (document.getElementById(select_id) as HTMLSelectElement).value = mode;
    await sortBuildingList(list, mode);
}
