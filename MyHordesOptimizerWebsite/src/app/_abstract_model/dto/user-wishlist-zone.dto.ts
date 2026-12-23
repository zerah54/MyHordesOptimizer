export interface UserWishlistZoneDTO {
    id: number;
    name: string;
    zoneMin: number;
    /** 0 : sans limite. */
    zoneMax: number;
}
