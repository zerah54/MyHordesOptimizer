import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { setTown } from '../../_core/utilities/localstorage.util';
import { ITEMS_KEY } from '../const';
import { ItemDTO, ItemEmotesDTO } from '../dto/item.dto';
import { Item } from '../types/item.class';
import { TownDetails } from '../types/town-details.class';
import { ApiService } from './api.service';

function buildItemDto(id: number): ItemDTO {
    return {
        uid: `item_#${id}`, img: '', imgBroken: null, label: {}, description: {},
        id, category: { idCategory: 1, name: 'Box', label: {}, ordering: 0 },
        deco: 0, isHeaver: false, guard: 0,
        properties: [], actions: [], recipes: [],
        openedWith: null, opens: [],
        openApCost: null, openSuccessRate: null, technicianOpenCpCost: null,
        catapultEffect: null,
        actionEffects: [], reloadCharges: null, watchImpact: 0, bagCapacityBonus: null, bagExclusiveGroup: null,
        bankCount: 0, wishListCount: 0, dropRateNotPraf: 0, dropRatePraf: 0
    };
}

describe('ApiService - emotes des objets', (): void => {
    let http: HttpTestingController;
    let result: ItemEmotesDTO | undefined;

    beforeEach((): void => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
        result = undefined;
        TestBed.inject(ApiService).getItemEmotes().subscribe((emotes: ItemEmotesDTO): void => {
            result = emotes;
        });
    });

    /**
     * Requête en attente vers le référentiel des emotes.
     * @returns {ReturnType<HttpTestingController['expectOne']>} Requête.
     */
    function pending(): ReturnType<HttpTestingController['expectOne']> {
        return http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/ItemEmotes'));
    }

    it('renvoie les balises par uid', (): void => {
        pending().flush({ 'wire_#00': ':item_wire:' });

        expect(result).toEqual({ 'wire_#00': ':item_wire:' });
    });

    it('renvoie un référentiel vide si l\'API ne le fournit pas : les posts restent sans emote', (): void => {
        pending().flush('', { status: 404, statusText: 'Not Found' });

        expect(result).toEqual({});
    });
});

describe('ApiService - objets', (): void => {
    let http: HttpTestingController;
    let service: ApiService;

    beforeEach((): void => {
        localStorage.clear();
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
        service = TestBed.inject(ApiService);
        const town: TownDetails = new TownDetails();
        town.town_id = 7772;
        setTown(town);
    });

    afterEach((): void => {
        http.verify();
        setTown(null);
        localStorage.clear();
    });

    it('getItems demande le catalogue sans la ville, même en ville, et le garde en cache', (): void => {
        service.getItems().subscribe();

        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush([]);

        expect(localStorage.getItem(ITEMS_KEY)).not.toBeNull();
    });

    it('getItems garde le catalogue en mémoire : ni cache local ni API au second appel, et une copie de la liste', (): void => {
        let first: Item[] = [];
        let second: Item[] = [];
        service.getItems().subscribe((items: Item[]): void => {
            first = items;
        });
        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush([buildItemDto(1)]);
        localStorage.clear();

        service.getItems().subscribe((items: Item[]): void => {
            second = items;
        });

        expect(second.map((item: Item): number => item.id)).toEqual([1]);
        expect(second).not.toBe(first);
        expect(second[0]).toBe(first[0]);
    });

    it('getItems ne garde ni un échec ni une liste vide', (): void => {
        service.getItems().subscribe({ error: (): void => undefined });
        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush(null, { status: 500, statusText: 'Erreur' });

        service.getItems().subscribe();
        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush([]);
        localStorage.clear();

        service.getItems().subscribe();
        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush([buildItemDto(1)]);
    });

    it('getTownItems demande les quantités de la ville sans écrire dans le cache commun', (): void => {
        service.getTownItems().subscribe();

        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items?townId=7772')).flush([]);

        expect(localStorage.getItem(ITEMS_KEY)).toBeNull();
    });

    it('getTownItems sans ville se rabat sur le catalogue', (): void => {
        setTown(null);
        service.getTownItems().subscribe();

        http.expectOne((request: HttpRequest<unknown>): boolean => request.url.endsWith('/Fetcher/items')).flush([]);
    });
});
