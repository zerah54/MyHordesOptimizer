export interface WishlistGroupDTO {
    uid: string;
    name: string;
    priority: number;
    /** Début de la zone, en PA. */
    zoneMin: number;
    /** Fin de la zone, en PA ; 0 : sans limite. */
    zoneXPa: number;
    depot: number;
    count: number;
}
