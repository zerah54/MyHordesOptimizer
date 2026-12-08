import { ANIMATION_MODULE_TYPE, DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';

import { ApiService } from '../../../_abstract_model/services/api.service';
import { ListForAddRemove } from '../../../_abstract_model/types/_types';
import { Item } from '../../../_abstract_model/types/item.class';
import { ListElementAddRemoveComponent } from '../../../_shared/list-elements-add-remove/list-element-add-remove.component';
import { PlanLockState } from '../../buildings/planning/planning.store';
import { NightwatchStore, SimulationDayView, SimulationVerdict, SimulationWatcherView } from '../nightwatch.store';
import { createFakeNightwatchStore, FAKE_NIGHTWATCH_STATE, FakeNightwatchStore, NO_WATCH_OUTCOME } from '../nightwatch.store.fake';
import { NightwatchSimulationDTO } from '../nightwatch.types';
import { NightwatchSimulationsTabComponent } from './nightwatch-simulations-tab.component';

const WOOD: Item = Object.assign(new Item(), { id: 22, uid: 'wood_#00', label: { fr: 'Planche', en: 'Wood' }, img: 'item/item_wood.gif', is_heaver: false });
const METAL: Item = Object.assign(new Item(), { id: 23, uid: 'metal_#00', label: { fr: 'Ferraille', en: 'Metal' }, img: 'item/item_metal.gif', is_heaver: false });

/** Simulation de test. */
function simulation(id: number, name: string, stock: Record<number, number> = {}): NightwatchSimulationDTO {
    return { id, name, lastDay: 12, stock, isRetained: false, version: 1, lastUpdateInfo: null };
}

/** Jour de simulation réduit aux champs affichés. */
function simDay(day: number, watchers: SimulationWatcherView[], verdict: SimulationVerdict | null): SimulationDayView {
    return {
        day, plan_id: 100 + day, attack: null, real_attack: null, prediction: null, attack_theoretical: false, goal: null, remaining: null, watch_defense: 0, stock: {}, verdict, watchers,
        defense: {
            buildings: 0, upgrades: 0, wall: 0, bankDefenseItems: 0, homes: 0, guardians: 0, guardTowerPa: 0, souls: 0,
            cemetery: 0, eveningVote: 0, dumpContribution: 0, fddCoefficient: 1, adLevel: -1
        },
        offered: { slots: 0, slots_known: true, heavy: 0 },
        candidate_risks: new Map<number, number>(),
        outcome: NO_WATCH_OUTCOME
    };
}

describe('NightwatchSimulationsTabComponent', (): void => {
    let fake: FakeNightwatchStore;
    let fixture: ComponentFixture<NightwatchSimulationsTabComponent>;

    /** Rend l'onglet. */
    async function render(): Promise<void> {
        fake = createFakeNightwatchStore();
        await TestBed.configureTestingModule({
            imports: [NightwatchSimulationsTabComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: NightwatchStore, useValue: fake.store },
                { provide: ApiService, useValue: { getItems: (): unknown => of([WOOD, METAL]) } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(NightwatchSimulationsTabComponent);
        fixture.detectChanges();
        await fixture.whenStable();
    }

    /** Racine du composant. */
    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    /** Texte d'un élément, espaces normalisés. */
    function text(element: Element | null | undefined): string {
        return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
    }

    /**
     * Composant de sac repéré par son attribut `data-bag`.
     * @param {string} name Valeur de `data-bag`.
     * @returns {ListElementAddRemoveComponent | undefined} Composant, absent s'il n'est pas rendu.
     */
    function bag(name: string): ListElementAddRemoveComponent | undefined {
        return fixture.debugElement.queryAll(By.directive(ListElementAddRemoveComponent))
            .find((element: DebugElement): boolean => element.attributes['data-bag'] === name)?.componentInstance as ListElementAddRemoveComponent | undefined;
    }

    /** Ouvre la simulation 1 (« J36 », dernier jour 12). */
    function selectSimulation(stock: Record<number, number> = {}): void {
        fake.simulations.set([simulation(1, 'J36', stock)]);
        fake.selected_simulation_id.set(1);
        fixture.detectChanges();
    }

    /** Déplie le panneau du stock de départ. */
    async function openStock(): Promise<void> {
        root().querySelector<HTMLElement>('mat-expansion-panel[data-panel="stock"] mat-expansion-panel-header')?.click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    afterEach((): void => {
        TestBed.resetTestingModule();
    });

    it('à sa construction, demande la lecture des attaques des jours du scénario, une fois', async (): Promise<void> => {
        await render();

        expect(fake.actions.showSimulationAttacks).toHaveBeenCalledTimes(1);
    });

    it('les scénarios ne sont plus choisis dans l\'onglet, et les libellés parlent de scénario', async (): Promise<void> => {
        await render();
        selectSimulation();
        fake.simulation_days.set([simDay(10, [], null)]);
        fixture.detectChanges();
        expect(root().querySelector('button[data-action="select-simulation"]')).toBeNull();
    });

    /** Tableau à trois citoyens et deux jours : Alice inscrite le J10 (risque 12,34 %), Chloé candidate (risque 7 %). */
    function setGrid(): void {
        fake.base_watch_defenses.set(new Map<number, number>([[1, 10], [2, 10], [3, 10]]));
        fake.simulations.set([simulation(1, 'J36')]);
        fake.selected_simulation_id.set(1);
        fake.simulation_citizen_ids.set([3, 2, 1]);
        fake.simulation_days.set([
            { ...simDay(10, [{ user_id: 1, risk: 0.1234, defense: 35, outcome: NO_WATCH_OUTCOME }], { covered: true, missing_watchers: 0 }),
              attack: 2190, remaining: 15, watch_defense: 35, candidate_risks: new Map<number, number>([[2, 0.05], [3, 0.07]]) },
            { ...simDay(11, [], { covered: false, missing_watchers: 2 }), attack: 1993, candidate_risks: new Map<number, number>([[1, 0.01], [2, 0.05], [3, 0.07]]) },
            simDay(12, [], null)
        ]);
        fixture.detectChanges();
    }

    /** Lignes du tableau, dans l'ordre affiché. */
    function gridRows(): HTMLElement[] {
        return Array.from(root().querySelectorAll<HTMLElement>('tr[data-user]'));
    }

    /** Case à cocher d'un citoyen pour un jour. */
    function box(user_id: number, day: number): HTMLInputElement {
        return root().querySelector<HTMLInputElement>(`tr[data-user="${user_id}"] td[data-day="${day}"] input[type="checkbox"]`) as HTMLInputElement;
    }

    it('une ligne par citoyen, triée par nom ; métier, défense, nombre de veilles', async (): Promise<void> => {
        await render();
        setGrid();

        expect(gridRows().map((row: HTMLElement): string => row.dataset['user'] as string)).toEqual(['1', '2', '3']);
        const alice: HTMLElement = gridRows()[0];
        expect(text(alice.querySelector('.citizen'))).toContain('Alice');
        expect(alice.querySelector('.citizen img.job')).not.toBeNull();
        expect(gridRows()[1].querySelector('.citizen img.job')).toBeNull();
        expect(text(alice.querySelector('.defense'))).toBe('10');
        expect(text(alice.querySelector('.watch_count'))).toBe('1');
        expect(text(gridRows()[2].querySelector('.watch_count'))).toBe('0');
    });

    it('une colonne par jour : attaque/défense, inscrits/requis, verdict', async (): Promise<void> => {
        await render();
        setGrid();

        const headers: string[] = Array.from(root().querySelectorAll('th[data-day-header]')).map((header: Element): string => text(header));
        expect(headers[0]).toContain('J 10');
        expect(headers[0]).toContain('Reste à couvrir 15');
        expect(headers[0]).toContain('Défense de la veille 35');
        expect(headers[0]).toContain('1 / 1');
        expect(headers[0]).toContain('Couvert');
        expect(headers[1]).toContain('0 / 2');
        expect(headers[1]).toContain('Manque 2 veilleurs');
        expect(headers[2]).toContain('Reste à couvrir ?');
        expect(headers[2]).toContain('0 / ?');
        expect(headers[2]).toContain('?');
    });

    it('cocher un non-inscrit → toggleSimulationWatcher(plan_id, user_id, true) ; décocher → false', async (): Promise<void> => {
        await render();
        setGrid();
        expect(box(1, 10).checked).toBe(true);
        expect(box(3, 10).checked).toBe(false);

        box(3, 10).click();
        expect(fake.actions.toggleSimulationWatcher).toHaveBeenCalledWith(110, 3, true);
        box(1, 10).click();
        expect(fake.actions.toggleSimulationWatcher).toHaveBeenCalledWith(110, 1, false);
    });

    it('risque affiché pour inscrits et non-inscrits (atténué)', async (): Promise<void> => {
        await render();
        setGrid();

        const enrolled: Element | null = root().querySelector('tr[data-user="1"] td[data-day="10"] .risk');
        expect(text(enrolled)).toBe('12.34 %');
        expect(enrolled?.classList.contains('candidate')).toBe(false);
        const candidate: Element | null = root().querySelector('tr[data-user="3"] td[data-day="10"] .risk');
        expect(text(candidate)).toBe('7 %');
        expect(candidate?.classList.contains('candidate')).toBe(true);
    });

    it('inscrit absent de l\'état : ligne présente, décochable', async (): Promise<void> => {
        await render();
        setGrid();
        fake.simulation_days.set([simDay(10, [{ user_id: 99, risk: 0.2, defense: 10, outcome: NO_WATCH_OUTCOME }], null)]);
        fake.simulation_citizen_ids.set([1, 99]);
        fixture.detectChanges();

        expect(gridRows().map((row: HTMLElement): string => row.dataset['user'] as string)).toContain('99');
        expect(box(99, 10).checked).toBe(true);
        expect(box(99, 10).disabled).toBe(false);
        box(99, 10).click();
        expect(fake.actions.toggleSimulationWatcher).toHaveBeenCalledWith(110, 99, false);
    });

    it('coches désactivées : jour passé, sans droit, plan verrouillé par un autre (cadenas + nom)', async (): Promise<void> => {
        await render();
        fake.actions.planLock.mockImplementation((plan_id: number): PlanLockState => plan_id === 111 ? { kind: 'other', userId: 3, sameUser: false } : { kind: 'free' });
        setGrid();
        fake.simulation_days.set([simDay(9, [], null), simDay(10, [], null), simDay(11, [], null)]);
        fixture.detectChanges();

        expect(box(1, 9).disabled).toBe(true);
        expect(box(1, 10).disabled).toBe(false);
        expect(box(1, 11).disabled).toBe(true);
        const locked: Element | null = root().querySelector('th[data-day-header="11"]');
        expect(locked?.querySelector('mat-icon')?.textContent).toContain('lock');
        expect(text(locked)).toContain('Chloé');
        expect(box(1, 10).getAttribute('aria-label')).toBe('Veille de Alice au jour 10');
        expect(root().querySelector('th[data-day-header="10"] mat-icon.lock')).toBeNull();

        fake.can_edit_simulations.set(false);
        fixture.detectChanges();
        expect(box(1, 10).disabled).toBe(true);
    });

    it('clic sur l\'en-tête d\'un jour → openDay émis avec le jour', async (): Promise<void> => {
        await render();
        setGrid();
        const opened: number[] = [];
        fixture.componentInstance.openDay.subscribe((day: number): void => void opened.push(day));

        root().querySelector<HTMLButtonElement>('th[data-day-header="11"] button')?.click();

        expect(opened).toEqual([11]);
    });

    it('frise : scénario arrêté avant le jour courant, « + » le prolonge jusqu\'au jour courant', async (): Promise<void> => {
        await render();
        fake.simulations.set([{ ...simulation(1, 'J36'), lastDay: 7 }]);
        fake.selected_simulation_id.set(1);
        fake.simulation_days.set([simDay(7, [], null)]);
        fixture.detectChanges();

        const add: HTMLButtonElement | null = root().querySelector<HTMLButtonElement>('button[data-action="add-day"]');
        expect(text(add)).toContain('J 10');
        add?.click();
        expect(fake.actions.setSimulationLastDay).toHaveBeenCalledWith(10);
    });

    it('frise : « + J13 » ajoute un jour à la simulation ; absent sans droit', async (): Promise<void> => {
        await render();
        selectSimulation();
        fake.simulation_days.set([simDay(10, [], null), simDay(11, [], null), simDay(12, [], null)]);
        fixture.detectChanges();

        const add: HTMLButtonElement | null = root().querySelector<HTMLButtonElement>('button[data-action="add-day"]');
        expect(text(add)).toContain('J 13');
        add?.click();
        expect(fake.actions.setSimulationLastDay).toHaveBeenCalledWith(13);

        fake.can_edit_simulations.set(false);
        fixture.detectChanges();
        expect(root().querySelector('button[data-action="add-day"]')).toBeNull();
    });

    it('stock de départ replié : nombre d\'objets en résumé, contenu rendu à l\'ouverture seulement', async (): Promise<void> => {
        await render();
        selectSimulation({ 22: 2, 23: 3 });

        expect(text(root().querySelector('[data-field="stock-count"]'))).toContain('5');
        expect(bag('stock')).toBeUndefined();
    });

    it('stock de départ : un objet par exemplaire, objets inconnus ignorés ; ajout, retrait → setSimulationStock ; vider → clearSimulationStock', async (): Promise<void> => {
        await render();
        selectSimulation({ 22: 2, 999: 1 });
        await openStock();

        const stock: ListElementAddRemoveComponent | undefined = bag('stock');
        expect(stock?.label()).toBe('Stock de départ');
        expect((stock?.currentList() as Item[]).map((item: Item): number => item.id)).toEqual([22, 22]);
        expect(stock?.readonly()).toBe(false);
        stock?.add.emit(22);
        expect(fake.actions.setSimulationStock).toHaveBeenCalledWith(22, 3);
        stock?.add.emit(23);
        expect(fake.actions.setSimulationStock).toHaveBeenCalledWith(23, 1);
        stock?.remove.emit(22);
        expect(fake.actions.setSimulationStock).toHaveBeenCalledWith(22, 1);
        stock?.empty.emit();
        expect(fake.actions.clearSimulationStock).toHaveBeenCalled();
    });

    it('stock de départ : listes « Banque » (avec quantités) et « Tous » ; lecture seule sans droit', async (): Promise<void> => {
        await render();
        fake.state.set({ ...FAKE_NIGHTWATCH_STATE, bank: { 23: 4 } });
        selectSimulation();
        await openStock();

        const lists: ListForAddRemove[] = bag('stock')?.lists() ?? [];
        expect(lists.map((list: ListForAddRemove): string => list.label)).toEqual(['Banque', 'Tous']);
        expect((lists[0].list as Item[]).map((item: Item): number => item.id)).toEqual([23]);
        expect(lists[0].counts?.get(23)).toBe(4);
        expect((lists[1].list as Item[]).map((item: Item): number => item.id)).toEqual([22, 23]);

        fake.can_edit_simulations.set(false);
        fixture.detectChanges();
        expect(bag('stock')?.readonly()).toBe(true);
    });
});
