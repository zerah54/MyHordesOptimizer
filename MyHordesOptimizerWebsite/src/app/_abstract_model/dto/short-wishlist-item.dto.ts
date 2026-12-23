export interface ShortWishlistItemDTO {
    id: number;
    priority: number;
    count: number;
    depot: number;
    /** Début de la zone, en PA. */
    zoneMin: number;
    /** Fin de la zone, en PA ; 0 : sans limite. */
    zoneXPa: number;
    shouldSignal: boolean;
    /** Clé de la consigne (cf. `WishlistInstruction`). */
    instruction: string | null;
    groupUid: string | null;
}
