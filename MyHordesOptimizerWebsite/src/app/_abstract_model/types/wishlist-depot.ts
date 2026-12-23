/** Valeurs de `depot` dans l'API : seul le signe distingue « ne pas ramener » (< -1) du reste. */
const BRING_BACK_DEPOT: number = 0;
const DO_NOT_BRING_BACK_DEPOT: number = -1000;

/** Vrai si la ligne ou le groupe reçu de l'API est à ne pas ramener. */
export function isDoNotBringBack(depot: number, priority: number): boolean {
    return depot < -1 || priority < 0;
}

/** Valeur de `depot` à envoyer à l'API. */
export function toDepot(do_not_bring_back: boolean): number {
    return do_not_bring_back ? DO_NOT_BRING_BACK_DEPOT : BRING_BACK_DEPOT;
}
