import { ANIMATION_MODULE_TYPE, DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';

import { ApiService } from '../../../../_abstract_model/services/api.service';
import { ListForAddRemove } from '../../../../_abstract_model/types/_types';
import { Category } from '../../../../_abstract_model/types/category.class';
import { Item } from '../../../../_abstract_model/types/item.class';
import { ListElementAddRemoveComponent } from '../../../../_shared/list-elements-add-remove/list-element-add-remove.component';
import { NightwatchStore, SimulationDayView } from '../../nightwatch.store';
import { createFakeNightwatchStore, FakeNightwatchStore, NO_WATCH_OUTCOME } from '../../nightwatch.store.fake';
import { emptyNightwatchContent, NightwatchPlanContentDTO, NightwatchReferentialDTO } from '../../nightwatch.types';
import { NightwatchSimulationDayComponent } from './nightwatch-simulation-day.component';

const DEFENSE: Category = Object.assign(new Category(), { id_category: 1, label: { fr: 'Défense', en: 'Defense' }, ordering: 1 });
const RESOURCES: Category = Object.assign(new Category(), { id_category: 2, label: { fr: 'Matériaux', en: 'Resources' }, ordering: 2 });
const COFFEE: Item = Object.assign(new Item(), { id: 20, uid: 'coffee_#00', label: { fr: 'Café', en: 'Coffee' }, img: 'item/item_coffee.gif', is_heaver: false });
const DOOR: Item = Object.assign(new Item(), { id: 21, uid: 'door_#00', label: { fr: 'Porte', en: 'Door' }, img: 'item/item_door.gif', is_heaver: true, category: DEFENSE });
const WOOD: Item = Object.assign(new Item(), { id: 22, uid: 'wood_#00', label: { fr: 'Planche', en: 'Wood' }, img: 'item/item_wood.gif', is_heaver: false, category: RESOURCES });
const ROCK: Item = Object.assign(new Item(), { id: 23, uid: 'rock_#00', label: { fr: 'Pierre', en: 'Rock' }, img: 'item/item_rock.gif', is_heaver: false, category: RESOURCES });

/** Référentiel réduit : objets de veille connus du site. */
const REFERENTIAL: NightwatchReferentialDTO = {
    items: {
        20: { defense: 0, usage: 'single', watchImpact: 0.05, isEssential: false },
        21: { defense: 30, usage: 'permanent', watchImpact: 0, isEssential: false },
        22: { defense: 5, usage: 'permanent', watchImpact: 0, isEssential: false }
    }
} as unknown as NightwatchReferentialDTO;

/**
 * Jour de simulation de test, sur la proposition 7 de la doublure.
 * @param {Partial<SimulationDayView>} overrides Champs modifiés.
 * @returns {SimulationDayView} Jour.
 */
function simDay(overrides: Partial<SimulationDayView> = {}): SimulationDayView {
    return {
        day: 10, plan_id: 7, attack: 500, real_attack: null, prediction: null, attack_theoretical: false, goal: 500,
        defense: {
            buildings: 100, upgrades: 20, wall: 40, bankDefenseItems: 2, homes: 30, guardians: 5, guardTowerPa: 0, souls: 1,
            cemetery: 2, eveningVote: 0, dumpContribution: 0, fddCoefficient: 1.5, adLevel: -1
        },
        remaining: 120, watch_defense: 80, offered: { slots: 4, slots_known: true, heavy: 1 }, stock: { 22: 3, 999: 1 },
        verdict: { covered: false, missing_watchers: 2 }, watchers: [], candidate_risks: new Map<number, number>(), outcome: NO_WATCH_OUTCOME,
        ...overrides
    };
}

describe('NightwatchSimulationDayComponent', (): void => {
    let fake: FakeNightwatchStore;
    let fixture: ComponentFixture<NightwatchSimulationDayComponent>;

    /**
     * Rend la vue du jour.
     * @param {Partial<NightwatchPlanContentDTO>} content Contenu de la proposition.
     * @param {Partial<SimulationDayView>} day Champs du jour modifiés.
     */
    async function render(content: Partial<NightwatchPlanContentDTO> = {}, day: Partial<SimulationDayView> = {}): Promise<void> {
        fake = createFakeNightwatchStore({ ...emptyNightwatchContent(), ...content });
        fake.referential.set(REFERENTIAL);
        await TestBed.configureTestingModule({
            imports: [NightwatchSimulationDayComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: NightwatchStore, useValue: fake.store },
                { provide: ApiService, useValue: { getItems: (): unknown => of([COFFEE, DOOR, WOOD, ROCK]) } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(NightwatchSimulationDayComponent);
        fixture.componentRef.setInput('day', simDay(day));
        fixture.detectChanges();
        await fixture.whenStable();
    }

    /** Racine du composant. */
    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    /**
     * Texte d'un élément, espaces normalisés.
     * @param {Element | null} element Élément.
     * @returns {string} Texte.
     */
    function text(element: Element | null): string {
        return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
    }

    /**
     * Composant de sac repéré par son attribut `data-bag`.
     * @param {string} name Valeur de `data-bag`.
     * @returns {ListElementAddRemoveComponent} Composant.
     */
    function bag(name: string): ListElementAddRemoveComponent {
        const host: DebugElement | undefined = fixture.debugElement.queryAll(By.directive(ListElementAddRemoveComponent))
            .find((element: DebugElement): boolean => element.attributes['data-bag'] === name);
        if (host === undefined) {
            throw new Error(`Sac ${name} absent`);
        }
        return host.componentInstance as ListElementAddRemoveComponent;
    }

    /**
     * Saisit une valeur dans un champ et déclenche `change`.
     * @param {string} field Valeur de `data-field`.
     * @param {string} value Saisie.
     */
    function type(field: string, value: string): void {
        const input: HTMLInputElement | null = root().querySelector<HTMLInputElement>(`input[data-field="${field}"]`);
        if (input === null) {
            throw new Error(`Champ ${field} absent`);
        }
        input.value = value;
        input.dispatchEvent(new Event('change'));
    }

    afterEach((): void => {
        TestBed.resetTestingModule();
        document.querySelectorAll('.cdk-overlay-container').forEach((overlay: Element): void => { overlay.innerHTML = ''; });
    });

    it('saisie de la muraille → setCityDefense, vidage → null ; la valeur pré-remplie est affichée comme valeur', async (): Promise<void> => {
        await render();

        expect(root().querySelector<HTMLInputElement>('input[data-field="wall"]')?.value).toBe('40');
        expect(root().querySelector('button[data-action="reset-wall"]')).toBeNull();
        type('wall', '20');
        expect(fake.actions.setCityDefense).toHaveBeenCalledWith('wall', 20);
        type('wall', '');
        expect(fake.actions.setCityDefense).toHaveBeenLastCalledWith('wall', null);
    });

    it('poste modifié : marqué, et « rétablir » revient à la valeur pré-remplie', async (): Promise<void> => {
        await render({ cityDefense: { wall: 20 } });

        root().querySelector<HTMLButtonElement>('button[data-action="reset-wall"]')?.click();
        expect(fake.actions.setCityDefense).toHaveBeenCalledWith('wall', null);
    });

    it('en-têtes repliables : objectif hors AD de l\'attaque et total de la défense de la ville', async (): Promise<void> => {
        await render({}, { goal: 480 });

        expect(text(root().querySelector('[data-field="attack-goal"]'))).toContain('480');
        expect(text(root().querySelector('[data-field="city-defense-total"]'))).toContain(`${40 + 2 * 1.5 + 100 + 20 + 30 + 5 + 1 + 2}`);
    });

    it('affiche « Apport des décharges » et transmet sa saisie', async (): Promise<void> => {
        await render();

        expect(text(root())).toContain('Apport des décharges');
        type('dumpContribution', '15');
        expect(fake.actions.setCityDefense).toHaveBeenCalledWith('dumpContribution', 15);
    });

    it('attaque connue : pas de mention théorique', async (): Promise<void> => {
        await render();
        expect(text(root().querySelector('label[for="sim-attack"]'))).not.toContain('(théorique)');
    });

    it('jour passé avec attaque réelle : mho-past-attack à la place du champ, sans mention théorique', async (): Promise<void> => {
        await render({}, { attack: 412, real_attack: 412, prediction: { attack: 398, kind: 'refined' } });

        expect(root().querySelector('mho-past-attack [data-field="real-attack"]')?.textContent).toContain('412');
        expect(root().querySelector('input[data-field="attack"]')).toBeNull();
        expect(text(root().querySelector('.lines'))).not.toContain('(théorique)');
        expect(text(root().querySelector('.line .label'))).toBe('Attaque réelle');
    });

    it('jour passé avec attaque réelle : la ligne reste non modifiée malgré une surcharge', async (): Promise<void> => {
        await render({ attackOverride: 500 }, { attack: 412, real_attack: 412 });

        expect(root().querySelector('.line.edited')).toBeNull();
    });

    it('jour sans attaque réelle : la ligne est marquée modifiée par une surcharge', async (): Promise<void> => {
        await render({ attackOverride: 500 });

        expect(root().querySelector('.line.edited')).not.toBeNull();
    });

    it('attaque théorique : signalée à côté du libellé et de l\'objectif replié', async (): Promise<void> => {
        await render({}, { attack: 1464, attack_theoretical: true });
        expect(text(root().querySelector('label[for="sim-attack"]'))).toContain('(théorique)');
        expect(text(root().querySelector('[data-field="attack-goal"]'))).toContain('(théorique)');
    });

    it('attaque, débordement, % retranché et dégâts du réacteur', async (): Promise<void> => {
        await render();

        expect(root().querySelector<HTMLInputElement>('input[data-field="attack"]')?.value).toBe('500');
        type('attack', '600');
        type('overflow', '10');
        type('reduction', '');
        type('reactor', '50');
        expect(fake.actions.setAttackOverride).toHaveBeenCalledWith(600);
        expect(fake.actions.setAllowedOverflow).toHaveBeenCalledWith(10);
        expect(fake.actions.setAttackReduction).toHaveBeenCalledWith(null);
        expect(fake.actions.setReactorDamage).toHaveBeenCalledWith(50);
    });

    it('stuff global : ajout et retrait → setGlobalItem', async (): Promise<void> => {
        await render({ globalItems: { 22: 2 } });

        bag('global').add.emit(20);
        expect(fake.actions.setGlobalItem).toHaveBeenCalledWith(20, 1);
        bag('global').remove.emit(22);
        expect(fake.actions.setGlobalItem).toHaveBeenCalledWith(22, 1);
        expect(bag('global').capacity()).toBe(4);
    });

    it('stuff global : onglet « Stock » = stock restant du jour, objets connus seulement', async (): Promise<void> => {
        await render();

        const stock: ListForAddRemove = bag('global').lists()[1];
        expect(stock.label).toBe('Stock');
        expect((stock.list as Item[]).map((item: Item): number => item.id)).toEqual([22]);
        expect(stock.counts?.get(22)).toBe(3);
    });

    it('niveau AD : affiche le niveau retenu ; « rétablir » → setCityDefense(adLevel, null)', async (): Promise<void> => {
        await render({ cityDefense: { adLevel: 2 } });

        root().querySelector<HTMLButtonElement>('button[data-action="reset-adLevel"]')?.click();

        expect(fake.actions.setCityDefense).toHaveBeenCalledWith('adLevel', null);
    });

    it('places dépassées → alerte « Pas assez de place dans le sac »', async (): Promise<void> => {
        await render({ globalItems: { 22: 5 } });

        expect(text(root().querySelector('[data-alert="slots"]'))).toContain('Anomalie dans l\'équipement : Pas assez de place dans le sac');
    });

    it('places inconnues : comparées au bonus Endurant maximal', async (): Promise<void> => {
        await render({ globalItems: { 22: 5 }, watchers: [{ userId: 1, statuses: [], items: {}, hasDiscourse: false }] },
                     { offered: { slots: 4, slots_known: false, heavy: 1 } });

        expect(root().querySelector('[data-alert="slots"]')).toBeNull();
    });

    it('encombrants dépassés → alerte « Trop d\'encombrants »', async (): Promise<void> => {
        await render({ globalItems: { 21: 2 } });

        expect(text(root().querySelector('[data-alert="heavy"]'))).toContain('Anomalie dans l\'équipement : Trop d\'encombrants');
    });

    it('ne rend ni les indicateurs ni le panneau « Veilleurs » (portés par le tableau et l’onglet Plan)', async (): Promise<void> => {
        await render({ watchers: [{ userId: 3, statuses: [], items: {}, hasDiscourse: false }] });

        expect(root().querySelector('.kpis')).toBeNull();
        expect(root().querySelector('[data-field="verdict"]')).toBeNull();
        expect(root().querySelector('[data-watcher]')).toBeNull();
        expect(root().querySelector('[data-field="add-watcher"]')).toBeNull();
        expect(Array.from(root().querySelectorAll('mat-panel-title')).map((title: Element): string => text(title)))
            .toEqual(['Attaque', 'Défense de la ville', 'Stuff de la nuit', 'Stock restant']);
    });

    it('stock restant : objets connus seulement', async (): Promise<void> => {
        await render();

        const lines: string[] = Array.from(root().querySelectorAll('[data-stock]')).map((line: Element): string => line.getAttribute('data-stock') ?? '');
        expect(lines).toEqual(['22']);
        expect(text(root().querySelector('[data-stock="22"]'))).toContain('3');
    });

    it('stock restant : par catégorie, objets de veille par défaut, « Tous » montre le reste', async (): Promise<void> => {
        await render({}, { stock: { 21: 1, 22: 3, 23: 4 } });
        const shown: () => string[] = (): string[] => Array.from(root().querySelectorAll('[data-stock]')).map((line: Element): string => line.getAttribute('data-stock') ?? '');

        expect(Array.from(root().querySelectorAll('.stock-category h4')).map((title: Element): string => text(title))).toEqual(['Defense', 'Resources']);
        expect(shown()).toEqual(['21', '22']);

        root().querySelector<HTMLButtonElement>('mat-button-toggle[data-stock-filter="all"] button')?.click();
        fixture.detectChanges();
        expect(shown()).toEqual(['21', '23', '22']);
    });

    it('lecture seule si la proposition sélectionnée n\'est pas celle du jour', async (): Promise<void> => {
        await render({}, { plan_id: 99 });

        expect(root().querySelector<HTMLInputElement>('input[data-field="wall"]')?.disabled).toBe(true);
    });
});
