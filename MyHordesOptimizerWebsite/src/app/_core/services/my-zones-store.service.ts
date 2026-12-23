import { inject, Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { catchError, Observable, of, tap } from 'rxjs';

import { UserWishlistZoneDTO } from '../../_abstract_model/dto/user-wishlist-zone.dto';
import { WishlistService } from '../../_abstract_model/services/wishlist.service';
import { isSameZone, WishlistZone } from '../../_abstract_model/types/wishlist-zone';

/** Mes zones de liste de courses, triées par début puis par nom, partagées entre les sélecteurs et la fenêtre qui les gère. */
@Injectable({ providedIn: 'root' })
export class MyZonesStore {
    private readonly api: WishlistService = inject(WishlistService);
    private readonly zones_state: WritableSignal<UserWishlistZoneDTO[]> = signal([]);
    private loaded: boolean = false;

    public readonly zones: Signal<UserWishlistZoneDTO[]> = this.zones_state.asReadonly();

    /** Charge mes zones au premier appel ; un échec laisse la liste vide. */
    public load(): void {
        if (this.loaded) return;
        this.loaded = true;
        this.api.getMyZones()
            .pipe(catchError((): Observable<UserWishlistZoneDTO[]> => of([])))
            .subscribe((zones: UserWishlistZoneDTO[]): void => this.setZones(zones));
    }

    /**
     * Nom que je donne à une zone.
     * @param {WishlistZone} zone Bornes cherchées.
     * @returns {string | null} Nom de ma première zone de mêmes bornes, null si je n'en ai pas.
     */
    public nameOf(zone: WishlistZone): string | null {
        return this.zones_state()
            .find((mine: UserWishlistZoneDTO): boolean => isSameZone({ min: mine.zoneMin, max: mine.zoneMax }, zone))?.name ?? null;
    }

    /**
     * Crée une zone.
     * @param {string} name Nom de la zone.
     * @param {WishlistZone} zone Bornes.
     * @returns {Observable<UserWishlistZoneDTO>} Zone créée.
     */
    public create(name: string, zone: WishlistZone): Observable<UserWishlistZoneDTO> {
        return this.api.createMyZone(name, zone)
            .pipe(tap((created: UserWishlistZoneDTO): void => this.setZones([...this.zones_state(), created])));
    }

    /**
     * Modifie une zone ; les lignes de liste qui l'utilisaient gardent leurs bornes.
     * @param {number} id Zone modifiée.
     * @param {string} name Nouveau nom.
     * @param {WishlistZone} zone Nouvelles bornes.
     * @returns {Observable<UserWishlistZoneDTO>} Zone modifiée.
     */
    public update(id: number, name: string, zone: WishlistZone): Observable<UserWishlistZoneDTO> {
        return this.api.updateMyZone(id, name, zone)
            .pipe(tap((updated: UserWishlistZoneDTO): void =>
                this.setZones(this.zones_state().map((mine: UserWishlistZoneDTO): UserWishlistZoneDTO => mine.id === id ? updated : mine))));
    }

    /**
     * Supprime une zone.
     * @param {number} id Zone supprimée.
     * @returns {Observable<void>} Fin de la suppression.
     */
    public remove(id: number): Observable<void> {
        return this.api.deleteMyZone(id)
            .pipe(tap((): void => this.setZones(this.zones_state().filter((mine: UserWishlistZoneDTO): boolean => mine.id !== id))));
    }

    private setZones(zones: readonly UserWishlistZoneDTO[]): void {
        this.zones_state.set([...zones].sort((a: UserWishlistZoneDTO, b: UserWishlistZoneDTO): number =>
            a.zoneMin - b.zoneMin || a.name.localeCompare(b.name)));
    }
}
