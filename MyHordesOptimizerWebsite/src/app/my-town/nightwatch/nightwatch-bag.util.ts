import { Item } from '../../_abstract_model/types/item.class';

/** Bouclier du Gardien : objet de métier, compté d'office pour le Gardien sauf s'il est sanglé. */
export const GUARDIAN_SHIELD_UID: string = 'shield_#00';

/** Discours rassurant multicoloré : porté par un veilleur, il ajoute sa défense à chaque veilleur (règle du jeu). */
export const DISCOURSE_UID: string = 'chkspk_#00';

/**
 * Vrai si au moins un veilleur porte le Discours rassurant dans son sac.
 * @param {readonly { items: Record<number, number> }[]} watchers Veilleurs.
 * @param {ReadonlyMap<number, string>} item_uids Uid par objet.
 * @returns {boolean} Discours actif.
 */
export function carriesDiscourse(watchers: readonly { items: Record<number, number> }[], item_uids: ReadonlyMap<number, string>): boolean {
    return watchers.some((watcher: { items: Record<number, number> }): boolean =>
        Object.entries(watcher.items).some(([item_id, quantity]: [string, number]): boolean => quantity > 0 && item_uids.get(Number(item_id)) === DISCOURSE_UID));
}

/**
 * Contenu du sac pour le composant de sac : un objet par exemplaire ; objets hors catalogue omis.
 * @param {Record<number, number>} items Quantité par objet.
 * @param {readonly Item[]} catalog Objets du jeu.
 * @returns {Item[]} Objets du sac.
 */
export function bagItems(items: Record<number, number>, catalog: readonly Item[]): Item[] {
    return Object.entries(items).flatMap(([item_id, quantity]: [string, number]): Item[] => {
        const item: Item | undefined = catalog.find((candidate: Item): boolean => candidate.id === Number(item_id));
        return item === undefined ? [] : Array.from({ length: quantity }, (): Item => item);
    });
}

/**
 * Places occupées : une par exemplaire d'objet non essentiel.
 * @param {Record<number, number>} items Quantité par objet.
 * @param {ReadonlySet<number>} essential_ids Objets essentiels (ils rendent la place qu'ils prennent).
 * @returns {number} Places occupées.
 */
export function bagUsed(items: Record<number, number>, essential_ids: ReadonlySet<number>): number {
    return Object.entries(items)
        .filter(([item_id]: [string, number]): boolean => !essential_ids.has(Number(item_id)))
        .reduce((total: number, [, quantity]: [string, number]): number => total + quantity, 0);
}

/**
 * Uids des objets du sac connus du catalogue (extensions comprises).
 * @param {Record<number, number>} items Quantité par objet.
 * @param {readonly Item[]} catalog Objets du jeu.
 * @returns {string[]} Uids.
 */
export function bagItemUids(items: Record<number, number>, catalog: readonly Item[]): string[] {
    return Object.keys(items)
        .map((item_id: string): string | undefined => catalog.find((item: Item): boolean => item.id === Number(item_id))?.uid)
        .filter((uid: string | undefined): uid is string => uid !== undefined);
}
