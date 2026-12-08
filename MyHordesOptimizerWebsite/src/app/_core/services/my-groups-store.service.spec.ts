import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';

import { UserWishlistGroupDTO } from '../../_abstract_model/dto/user-wishlist-group.dto';
import { WishlistService } from '../../_abstract_model/services/wishlist.service';
import { MyGroupsStore } from './my-groups-store.service';

describe('MyGroupsStore', (): void => {
    const kit: UserWishlistGroupDTO = { id: 1, name: 'Kit', itemUids: ['a'], updatedAt: '' };
    const eau: UserWishlistGroupDTO = { id: 2, name: 'Eau', itemUids: ['b'], updatedAt: '' };
    let get_calls: number;
    let get_result: Observable<UserWishlistGroupDTO[]>;

    function create(): MyGroupsStore {
        TestBed.configureTestingModule({
            providers: [{
                provide: WishlistService,
                useValue: {
                    getMyGroups: (): Observable<UserWishlistGroupDTO[]> => {
                        get_calls++;
                        return get_result;
                    },
                    createMyGroup: (name: string, item_uids: readonly string[]): Observable<UserWishlistGroupDTO> =>
                        of({ id: 3, name, itemUids: [...item_uids], updatedAt: '' }),
                    updateMyGroup: (id: number, name: string, item_uids: readonly string[]): Observable<UserWishlistGroupDTO> =>
                        of({ id, name, itemUids: [...item_uids], updatedAt: '' }),
                    deleteMyGroup: (): Observable<void> => of(undefined)
                }
            }]
        });
        return TestBed.inject(MyGroupsStore);
    }

    beforeEach((): void => {
        get_calls = 0;
        get_result = of([kit, eau]);
    });

    it('charge mes groupes une seule fois', (): void => {
        const store: MyGroupsStore = create();
        store.load();
        store.load();

        expect(store.groups()).toEqual([kit, eau]);
        expect(get_calls).toBe(1);
    });

    it('garde une liste vide si le chargement échoue', (): void => {
        get_result = throwError((): Error => new Error('401'));
        const store: MyGroupsStore = create();
        store.load();

        expect(store.groups()).toEqual([]);
    });

    it('ajoute, remplace et retire un groupe après réponse de l\'API', (): void => {
        const store: MyGroupsStore = create();
        store.load();

        store.create('Armes', ['c']).subscribe();
        store.update(1, 'Kit 2', ['a', 'c']).subscribe();
        store.remove(2).subscribe();

        expect(store.groups().map((group: UserWishlistGroupDTO): string => group.name)).toEqual(['Kit 2', 'Armes']);
    });
});
