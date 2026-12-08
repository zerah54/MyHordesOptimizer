import { inject, Injectable, Signal, signal, WritableSignal } from '@angular/core';
import { catchError, Observable, of, tap } from 'rxjs';

import { UserWishlistGroupDTO } from '../../_abstract_model/dto/user-wishlist-group.dto';
import { WishlistService } from '../../_abstract_model/services/wishlist.service';

/** Mes groupes d'objets, partagés entre les pages qui les proposent et la fenêtre qui les gère. */
@Injectable({ providedIn: 'root' })
export class MyGroupsStore {
    private readonly api: WishlistService = inject(WishlistService);
    private readonly groups_state: WritableSignal<UserWishlistGroupDTO[]> = signal([]);
    private loaded: boolean = false;

    public readonly groups: Signal<UserWishlistGroupDTO[]> = this.groups_state.asReadonly();

    /** Charge mes groupes au premier appel ; un échec laisse la liste vide. */
    public load(): void {
        if (this.loaded) return;
        this.loaded = true;
        this.api.getMyGroups()
            .pipe(catchError((): Observable<UserWishlistGroupDTO[]> => of([])))
            .subscribe((groups: UserWishlistGroupDTO[]): void => this.groups_state.set(groups));
    }

    /**
     * Crée un groupe.
     * @param {string} name Nom du groupe.
     * @param {readonly string[]} item_uids Objets du groupe.
     * @returns {Observable<UserWishlistGroupDTO>} Groupe créé.
     */
    public create(name: string, item_uids: readonly string[]): Observable<UserWishlistGroupDTO> {
        return this.api.createMyGroup(name, item_uids)
            .pipe(tap((created: UserWishlistGroupDTO): void => this.groups_state.update((groups: UserWishlistGroupDTO[]): UserWishlistGroupDTO[] => [...groups, created])));
    }

    /**
     * Modifie un groupe.
     * @param {number} id Groupe modifié.
     * @param {string} name Nouveau nom.
     * @param {readonly string[]} item_uids Nouveaux objets.
     * @returns {Observable<UserWishlistGroupDTO>} Groupe modifié.
     */
    public update(id: number, name: string, item_uids: readonly string[]): Observable<UserWishlistGroupDTO> {
        return this.api.updateMyGroup(id, name, item_uids)
            .pipe(tap((updated: UserWishlistGroupDTO): void => this.groups_state.update((groups: UserWishlistGroupDTO[]): UserWishlistGroupDTO[] =>
                groups.map((group: UserWishlistGroupDTO): UserWishlistGroupDTO => group.id === id ? updated : group))));
    }

    /**
     * Supprime un groupe.
     * @param {number} id Groupe supprimé.
     * @returns {Observable<void>} Fin de la suppression.
     */
    public remove(id: number): Observable<void> {
        return this.api.deleteMyGroup(id)
            .pipe(tap((): void => this.groups_state.update((groups: UserWishlistGroupDTO[]): UserWishlistGroupDTO[] =>
                groups.filter((group: UserWishlistGroupDTO): boolean => group.id !== id))));
    }
}
