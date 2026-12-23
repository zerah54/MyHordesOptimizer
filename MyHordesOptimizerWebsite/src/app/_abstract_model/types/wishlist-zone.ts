/** Zone de la liste de courses, en PA depuis la ville ; une fin à 0 vaut « sans limite ». */
export interface WishlistZone {
    min: number;
    max: number;
}

/** Zone couvrant toute la carte. */
export const WHOLE_ZONE: Readonly<WishlistZone> = { min: 0, max: 0 };

/** Vrai si les deux zones ont les mêmes bornes. */
export function isSameZone(a: WishlistZone, b: WishlistZone): boolean {
    return a.min === b.min && a.max === b.max;
}

/** Bornes affichées : `∞` partout, `3-10` entre deux bornes, `12+` sans limite. */
export function zoneLabel(zone: WishlistZone): string {
    if (zone.max > 0) return `${zone.min}-${zone.max}`;
    return zone.min > 0 ? `${zone.min}+` : '∞';
}
