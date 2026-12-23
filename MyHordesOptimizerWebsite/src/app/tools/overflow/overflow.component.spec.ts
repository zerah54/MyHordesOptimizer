import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of } from 'rxjs';
import type { Mock, MockInstance } from 'vitest';

import { RefinementViewDTO } from '../../_abstract_model/dto/refinement.dto';
import { HomeEnum } from '../../_abstract_model/enum/home.enum';
import { BuildingPlanService } from '../../_abstract_model/services/building-plan.service';
import { BuiltBuildingsService } from '../../_abstract_model/services/built-buildings.service';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { setTown } from '../../_core/utilities/localstorage.util';
import { encodeSnapshot, TOOL_SNAPSHOT_PARAM } from '../../_core/utilities/tool-snapshot.util';
import { ToolPresetsComponent } from '../../_shared/tool-presets/tool-presets.component';
import { HomeReferentialDTO } from '../../my-town/buildings/planning/home-referential.types';
import {
    BuildingPlanContentDTO,
    BuildingPlanDTO,
    BuildingPlansDTO,
    BuildingPlanStateDTO,
    emptyPlanContent,
    TownDefenseStateDTO
} from '../../my-town/buildings/planning/plan.types';
import { PlanDefenseService } from '../../my-town/buildings/planning/plan-defense.service';
import { OverflowComponent, ScenarioResult } from './overflow.component';

/** Itérations Monte-Carlo dès la création : les 10 000 par défaut, multipliées par le calcul inverse, font dépasser le délai des tests. */
const TEST_ITERATIONS: number = 200;

/**
 * Crée le composant avec {@link TEST_ITERATIONS} itérations, avant son premier calcul.
 * @returns la fixture, pas encore rendue
 */
function createLightFixture(): ComponentFixture<OverflowComponent> {
    const created: ComponentFixture<OverflowComponent> = TestBed.createComponent(OverflowComponent);
    created.componentInstance['iterations'] = TEST_ITERATIONS;
    return created;
}

describe('OverflowComponent', (): void => {
    let fixture: ComponentFixture<OverflowComponent>;
    let component: OverflowComponent;
    /** Chantiers construits renvoyés par la doublure du service ; nul = état indisponible. */
    let built_uids: ReadonlySet<string> | null;
    /** Propositions de chantiers renvoyées par la doublure du service. */
    let plans: BuildingPlanDTO[];
    /** Défense réelle de la ville renvoyée par la doublure du service ; nulle = indisponible. */
    let town_state: TownDefenseStateDTO | null;
    /** Défense projetée de chaque proposition, par identifiant. */
    let projected: Map<number, number>;
    /** Référentiel des maisons de la doublure : habitations niveaux 1 et 2. */
    const HOMES: HomeReferentialDTO = {
        levels: [
            { level: 1, label: 'Zelt', icon: '', def: 1, ap: 2, apUrbanism: 2, resources: [], resourcesUrbanism: [], buildingUid: null, allowsUpgrades: true, theft: false },
            { level: 2, label: 'Baracke', icon: '', def: 4, ap: 4, apUrbanism: 4, resources: [], resourcesUrbanism: [], buildingUid: null, allowsUpgrades: true, theft: false }
        ],
        upgrades: []
    };

    beforeEach((): void => {
        setTown(null);
        built_uids = null;
        plans = [];
        town_state = null;
        projected = new Map<number, number>();
        TestBed.configureTestingModule({
            imports: [OverflowComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: BuiltBuildingsService, useValue: { builtUids: (): Observable<ReadonlySet<string> | null> => of(built_uids) } },
                {
                    provide: BuildingPlanService, useValue: {
                        getPlans: (): Observable<BuildingPlansDTO> => of({ plans } as unknown as BuildingPlansDTO),
                        getHomeReferential: (): Observable<HomeReferentialDTO> => of(HOMES),
                        getState: (): Observable<BuildingPlanStateDTO> => of({ buildings: [], defense: town_state })
                    }
                },
                { provide: PlanDefenseService, useValue: { projectedDefense: (plan_id: number): Observable<number | null> => of(projected.get(plan_id) ?? null) } }
            ]
        });
        fixture = createLightFixture();
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach((): void => {
        vi.useRealTimers();
    });

    it('cocher "Ville en chaos" met à jour le facteur de zombies actifs dès le premier clic', (): void => {
        const checkbox: HTMLInputElement = fixture.debugElement
            .query(By.css('mat-checkbox input[type=checkbox]')).nativeElement;

        expect(component['activeZombiesTooltip']()).toContain('45%');
        expect(component['activeZombiesTooltip']()).toContain('55%');

        checkbox.click();
        fixture.detectChanges();

        expect(component['activeZombiesTooltip']()).toContain('55%');
        expect(component['activeZombiesTooltip']()).toContain('65%');
    });

    it('basculer la porte sur "Ouverte (< 30 min)" ignore la défense de ville dès le premier clic', (): void => {
        const door_group: DebugElement = fixture.debugElement.queryAll(By.css('mat-button-toggle-group'))[0];
        const open_toggle_button: HTMLButtonElement = door_group.queryAll(By.css('mat-button-toggle'))[1]
            .query(By.css('button')).nativeElement;
        const overflow_cell = (): string | null => fixture.debugElement.query(By.css('table.chain .key td')).nativeElement.textContent;

        expect(overflow_cell()?.trim()).toBe('200');

        open_toggle_button.click();
        fixture.detectChanges();

        expect(overflow_cell()?.trim()).toBe('500');
    });

    it('cocher "Ville dévastée" verrouille et coche "Ville en chaos", et force la porte ouverte dans le facteur (dès le premier clic)', (): void => {
        const checkboxes: HTMLInputElement[] = fixture.debugElement
            .queryAll(By.css('mat-checkbox input[type=checkbox]')).map((el: DebugElement) => el.nativeElement);
        const [chaos_input, devastated_input]: HTMLInputElement[] = checkboxes;

        devastated_input.click();
        fixture.detectChanges();

        expect(component['chaos']).toBe(true);
        expect(chaos_input.disabled).toBe(true);
        // Porte fermée à l'écran, mais dévastée force +25 (ouverte ≥30 min) : (45+25)*1+20=90, (55+25)*1+20=100
        expect(component['activeZombiesTooltip']()).toContain('90%');
        expect(component['activeZombiesTooltip']()).toContain('100%');
    });

    it('le facteur réaliste est tiré comme un entier 45-55 (mt_rand), jamais une valeur fractionnaire', (): void => {
        vi.spyOn(Math, 'random').mockReturnValue(0.999999);

        expect(component['drawFactorBase']()).toBe(55);

        (<Mock>Math.random).mockReturnValue(0);

        expect(component['drawFactorBase']()).toBe(45);
    });

    it('affiche la fourchette du nombre de zombies actifs sous le facteur', (): void => {
        component['town_defense'] = 0;
        component['compute']();
        fixture.detectChanges();

        const zombie_count_cell: string = fixture.debugElement
            .queryAll(By.css('table.summary'))[1].queryAll(By.css('td'))[0].nativeElement.textContent;

        expect(zombie_count_cell).toContain('225');
        expect(zombie_count_cell).toContain('275');
    });

    it('l\'infobulle des zombies actifs donne le facteur (% de l\'attaque) et le % du débordement réellement servi', (): void => {
        component['attack'].set(1000);
        component['town_defense'] = 300;
        component['watch_defense'] = 0;
        component['door_state'] = 'closed';
        component['compute']();

        const tooltip: string = component['activeZombiesTooltip']();

        expect(tooltip).toContain('45%');
        expect(tooltip).toContain('55%');
        expect(tooltip).toContain('64.3%');
        expect(tooltip).toContain('78.6%');
    });

    it('débordement plafonné : bounds_saturated est vrai et les fourchettes favorable/défavorable sont masquées (réaliste seul, pas de "hors bornes")', (): void => {
        component['attack'].set(100000);
        component['town_defense'] = 99900;
        component['watch_defense'] = 0;
        component['door_state'] = 'closed';
        component['iterations'] = 200;
        component['compute']();
        fixture.detectChanges();

        expect(component['active_zombies_min']()).toBe(component['active_zombies_max']());
        expect(component['bounds_saturated']()).toBe(true);

        const attacking_cell: string = fixture.debugElement
            .queryAll(By.css('table.summary'))[2].queryAll(By.css('td'))[0].nativeElement.textContent;
        expect(attacking_cell).not.toContain('(');
    });

    it('débordement non plafonné : bounds_saturated est faux et la fourchette favorable/défavorable reste affichée', (): void => {
        component['town_defense'] = 0;
        component['iterations'] = 200;
        component['compute']();
        fixture.detectChanges();

        expect(component['active_zombies_min']()).toBeLessThan(component['active_zombies_max']());
        expect(component['bounds_saturated']()).toBe(false);

        const attacking_cell: string = fixture.debugElement
            .queryAll(By.css('table.summary'))[2].queryAll(By.css('td'))[0].nativeElement.textContent;
        expect(attacking_cell).toContain('(');
    });

    it('défense par défaut à 0 : "au moins 1 mort" et "au moins 1 survivant" sont exclusifs (jamais les deux à 100%)', (): void => {
        component['home_defense'] = 0;
        component['iterations'] = 500;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.survivor_at_least_one).toBe(0);
    });

    it('défense par défaut énorme : personne ne meurt jamais (histogramme à 0 mort = 100%)', (): void => {
        component['home_defense'] = 999999;
        component['citizen_defenses'].set(component['citizen_defenses']()
            .map((row: { label: string; named: boolean; defense: number }) => ({ ...row, defense: 999999 })));
        component['iterations'] = 500;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.death_histogram[0].probability).toBe(1);
        expect(scenario.death_histogram[0].at_least_probability).toBe(1);
    });

    it('dévastée force la porte ouverte même porte fermée sélectionnée : défense de ville ignorée', (): void => {
        component['door_state'] = 'closed';
        component['devastated'] = true;
        component['compute']();
        fixture.detectChanges();

        const overflow_cell: string = fixture.debugElement.query(By.css('table.chain .key td')).nativeElement.textContent;
        expect(overflow_cell.trim()).toBe('500');
    });

    it('dévastée ramène le niveau d\'habitation à 0 quel que soit house_counts', (): void => {
        component['house_counts'].set([0, 0, 0, 40, 0, 0, 0, 0, 0]);
        component['devastated'] = false;
        component['compute']();
        expect(component['habitation_level']).toBe(3);

        component['devastated'] = true;
        component['compute']();
        expect(component['habitation_level']).toBe(0);
    });

    it('dévastée NE force PAS la défense personnelle à 0 : seule la part liée au logement l\'est, le reste (métier, objets) compte toujours', (): void => {
        component['nb_alive'].set(2);
        component['day'] = 1;
        component['iterations'] = 500;
        component['compute']();
        component['citizen_defenses']()[0].defense = 999999;
        component['citizen_defenses']()[1].defense = 999999;
        component['home_defense'] = 999999;
        component['devastated'] = true;

        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.citizens[0].death_probability).toBe(0);
        expect(scenario.citizens[1].death_probability).toBe(0);
    });

    it('histogramme des survivants : miroir exact de celui des morts (survivants = ciblés - morts)', (): void => {
        component['iterations'] = 500;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        const n: number = scenario.death_histogram.length - 1;

        for (let k: number = 0; k <= n; k++) {
            const survivors: number = n - k;
            expect(scenario.survivor_histogram[survivors].probability).toBe(scenario.death_histogram[k].probability);
        }
    });

    it('favorable et défavorable sont toujours calculés à côté du réaliste, sans onglet à basculer', (): void => {
        component['iterations'] = 500;
        component['compute']();
        fixture.detectChanges();

        expect(component['favorable']()).not.toBeNull();
        expect(component['defavorable']()).not.toBeNull();
        expect(component['favorable']()?.attacking).toBeLessThanOrEqual(component['defavorable']()?.attacking ?? 0);
        expect(fixture.debugElement.queryAll(By.css('mat-button-toggle')).map((el: DebugElement) => el.nativeElement.textContent.trim()))
            .not.toContain('Favorable / défavorable');

        const attacking_cell: string = fixture.debugElement.queryAll(By.css('table.summary'))[2].nativeElement.textContent;
        expect(attacking_cell).toContain(String(component['favorable']()?.attacking));
        expect(attacking_cell).toContain(String(component['defavorable']()?.attacking));
    });

    it('la colonne "Zombies (moyenne)" du tableau par rang n\'affiche pas favorable/défavorable (redondant avec Min-Max)', (): void => {
        component['iterations'] = 500;
        component['compute']();
        fixture.detectChanges();

        const rank_table: DebugElement = fixture.debugElement.queryAll(By.css('table.ranks:not(.histogram)'))[0];
        const first_row: DebugElement = rank_table.queryAll(By.css('tbody tr'))[0];
        const mean_cell: string = first_row.queryAll(By.css('td'))[0].nativeElement.textContent;

        expect(mean_cell).not.toContain('(');
    });

    it('une valeur constante (min = max) n\'affiche qu\'un seul nombre, sans répéter la fourchette', (): void => {
        // Attaque très supérieure au débordement (100) : le facteur ne change plus rien, l'attaque
        // servie est toujours plafonnée à 100. Avec 1 seul citoyen ciblé, son résultat est déterministe.
        component['attack'].set(100000);
        component['town_defense'] = 99900;
        component['watch_defense'] = 0;
        component['door_state'] = 'closed';
        component['nb_alive'].set(1);
        component['day'] = 1;
        component['iterations'] = 200;
        component['compute']();
        fixture.detectChanges();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.ranks[0].min).toBe(scenario.ranks[0].max);
        expect(scenario.ranks[0].p5).toBe(scenario.ranks[0].p95);

        const rank_table: DebugElement = fixture.debugElement.queryAll(By.css('table.ranks:not(.histogram)'))[0];
        const cells: DebugElement[] = rank_table.queryAll(By.css('tbody tr'))[0].queryAll(By.css('td'));
        // Min-Max (index 1) et Fourchette (index 2) : une seule valeur, pas de tiret.
        expect(cells[1].nativeElement.textContent).not.toContain('–');
        expect(cells[2].nativeElement.textContent).not.toContain('–');
    });

    it('les cellules de données (td) ne sont pas en gras, y compris dans les lignes "key" et "dies"', (): void => {
        component['compute']();
        fixture.detectChanges();

        const key_td: HTMLElement = fixture.debugElement.query(By.css('table.chain tr.key td')).nativeElement;
        expect(getComputedStyle(key_td).fontWeight).not.toBe('700');
    });

    it('le toggle "Répartition finale" bascule l\'affichage entre morts et survivants', (): void => {
        const histogram_group: DebugElement = fixture.debugElement.queryAll(By.css('mat-button-toggle-group'))[1];
        const survivors_button: HTMLButtonElement = histogram_group.queryAll(By.css('mat-button-toggle'))[1]
            .query(By.css('button')).nativeElement;

        expect(fixture.debugElement.query(By.css('table.histogram thead th')).nativeElement.textContent.trim()).toBe('Morts');

        survivors_button.click();
        fixture.detectChanges();

        expect(fixture.debugElement.query(By.css('table.histogram thead th')).nativeElement.textContent.trim()).toBe('Survivants');
    });

    it('défense par citoyen : un citoyen à défense énorme ne meurt jamais, même si tous sont ciblés', (): void => {
        component['nb_alive'].set(2);
        component['day'] = 1;
        component['iterations'] = 500;
        component['compute']();

        component['citizen_defenses']()[0].defense = 0;
        component['citizen_defenses']()[1].defense = 999999;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.citizens[1].death_probability).toBe(0);
        expect(scenario.citizens[0].death_probability).toBeGreaterThan(0.5);
    });

    it('table "Par défense" : deux citoyens à la même défense sont regroupés, proba moyenne des deux', (): void => {
        component['nb_alive'].set(3);
        component['day'] = 1;
        component['iterations'] = 500;
        component['compute']();

        component['citizen_defenses']()[0].defense = 10;
        component['citizen_defenses']()[1].defense = 10;
        component['citizen_defenses']()[2].defense = 999999;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.defense_groups.length).toBe(2);

        const shared: {
            defense: number;
            count: number;
        } | undefined = scenario.defense_groups.find((g: ScenarioResult['defense_groups'][number]) => g.defense === 10);
        expect(shared?.count).toBe(2);
        const solo: {
            defense: number;
            count: number;
        } | undefined = scenario.defense_groups.find((g: ScenarioResult['defense_groups'][number]) => g.defense === 999999);
        expect(solo?.count).toBe(1);
    });

    it('table "Par défense" : sans citoyens nommés (hors ville), le groupe n\'a aucun nom à proposer en infobulle', (): void => {
        component['iterations'] = 200;
        component['compute']();

        const scenario: ScenarioResult = component['scenarios']()[0];
        expect(scenario.defense_groups.every((g: ScenarioResult['defense_groups'][number]) => g.names.length === 0)).toBe(true);
    });

    it('table "Par défense" : en mode "Ma ville", le groupe liste les noms des citoyens qui le composent', (): void => {
        setTown(Object.assign(new TownDetails(), {
            town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
            is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
        }));

        const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
        const town_component: OverflowComponent = town_fixture.componentInstance;
        town_fixture.detectChanges();

        const http_mock: HttpTestingController = TestBed.inject(HttpTestingController);

        const citizens_req: TestRequest = http_mock.expectOne((req: HttpRequest<unknown>) => req.url.includes('/Fetcher/citizens'));
        citizens_req.flush({
            citizens: {
                '1': { id: 1, name: 'Alice', dead: false, jobUid: null, houseDefense: 10, home: { content: {} } }
            },
            lastUpdateInfo: {}
        });
        const attack_req: TestRequest = http_mock.expectOne((req: HttpRequest<unknown>) => req.url.includes('/attaqueEstimation/AttackCalculation'));
        attack_req.flush(null, { status: 500, statusText: 'Server Error' });
        http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/AttaqueEstimation/Refinement/'))
            .flush(null, { status: 500, statusText: 'Server Error' });

        town_fixture.detectChanges();
        town_component['iterations'] = 200;
        town_component['compute']();

        const scenario: ScenarioResult = town_component['scenarios']()[0];
        const group: {
            names: string[];
        } | undefined = scenario.defense_groups.find((g: ScenarioResult['defense_groups'][number]) => g.names.length > 0);
        expect(group?.names).toEqual(['Alice']);
    });

    it('en mode "Ma ville", préremplit la défense d\'un citoyen avec la valeur reconstruite (baseDef + renfort/clôture), pas seulement baseDef', (): void => {
        setTown(Object.assign(new TownDetails(), {
            town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
            is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
        }));

        const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
        const town_component: OverflowComponent = town_fixture.componentInstance;
        town_fixture.detectChanges();

        const http_mock: HttpTestingController = TestBed.inject(HttpTestingController);

        // Citoyen héroïque (jobUid 'shield' = Gardien) avec un renfort de niveau 6 (<=6, donc +6 direct) et pas de clôture.
        const citizens_req: TestRequest = http_mock.expectOne((req: HttpRequest<unknown>) => req.url.includes('/Fetcher/citizens'));
        citizens_req.flush({
            citizens: {
                '1': {
                    id: 1,
                    name: 'Alice',
                    dead: false,
                    jobUid: 'shield',
                    houseDefense: 10,
                    home: { content: { renfortLevel: 6 } }
                }
            },
            lastUpdateInfo: {}
        });

        // Estimation d'attaque non pertinente ici : erreur volontaire, absorbée par le catchError(() => of(null)) du composant.
        const attack_req: TestRequest = http_mock.expectOne((req: HttpRequest<unknown>) => req.url.includes('/attaqueEstimation/AttackCalculation'));
        attack_req.flush(null, { status: 500, statusText: 'Server Error' });
        http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/AttaqueEstimation/Refinement/'))
            .flush(null, { status: 500, statusText: 'Server Error' });

        town_fixture.detectChanges();

        // 10 (houseDefense) + 3 (bonus héroïque Gardien : +2 métier +1) + 6 (renfort <=6, direct).
        expect(town_component['citizen_defenses']()[0].defense).toBe(19);
    });

    describe('attaque préremplie en mode "Ma ville"', (): void => {
        /**
         * Crée le composant en mode « Ma ville » (jour 5) et répond aux trois requêtes de préremplissage.
         * @param estimation_max max de l'attaque estimée
         * @param refinement affinage partagé du jour 5
         */
        const createInTown = (estimation_max: number, refinement: RefinementViewDTO): OverflowComponent => {
            setTown(Object.assign(new TownDetails(), {
                town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
                is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
            }));
            const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            town_fixture.detectChanges();

            const http_mock: HttpTestingController = TestBed.inject(HttpTestingController);
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/Fetcher/citizens')).flush({ citizens: {}, lastUpdateInfo: {} });
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/attaqueEstimation/AttackCalculation'))
                .flush({ result: { min: 3500, max: estimation_max }, minList: [], maxList: [] });
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/AttaqueEstimation/Refinement/5')).flush(refinement);

            return town_fixture.componentInstance;
        };

        it('reprend le max de l\'affinage valide plutôt que celui de l\'estimation', (): void => {
            const town_component: OverflowComponent = createInTown(4000, {
                status: 'Valid', attackMin: 3736, attackMax: 3757, reductionMin: null, reductionMax: null,
                noCompatibleConfiguration: false, lastUpdateInfo: null
            });

            expect(town_component['attack']()).toBe(3757);
        });

        it('garde le max de l\'estimation quand l\'affinage n\'est plus valide', (): void => {
            const town_component: OverflowComponent = createInTown(4000, {
                status: 'Invalid', attackMin: null, attackMax: null, reductionMin: null, reductionMax: null,
                noCompatibleConfiguration: false, lastUpdateInfo: null
            });

            expect(town_component['attack']()).toBe(4000);
        });
    });

    // Régression OnPush (Task 14) : compute() est déclenché par un debounceTime() asynchrone
    // (scheduleCompute) — sans signal, la vue resterait figée sur le résultat précédent.
    it('scheduleCompute debounce un recalcul asynchrone (résultat reflété après le délai)', (): void => {
        vi.useFakeTimers();
        component['attack'].set(700);
        component['scheduleCompute']();
        component['scheduleCompute']();
        vi.advanceTimersByTime(500);

        expect(component['overflow_after_watch']()).toBe(400);
    });

    // Régression OnPush (Task 14) : house_counts est un signal alimenté par un input indexé
    // ([$index]) — setHouseCount doit réassigner le tableau immuablement (pas de .push()/mutation
    // en place) pour que le binding se mette à jour, puis planifier un recalcul.
    it('setHouseCount réassigne house_counts immuablement et planifie un recalcul', (): void => {
        vi.useFakeTimers();
        component['attack'].set(700);
        const original: number[] = component['house_counts']();

        component['setHouseCount'](2, 5);

        expect(component['house_counts']()).not.toBe(original);
        expect(component['house_counts']()[2]).toBe(5);
        expect(component['overflow_after_watch']()).toBe(200);

        vi.advanceTimersByTime(500);
        expect(component['overflow_after_watch']()).toBe(400);
    });

    it('la défense par défaut suit les lignes génériques restées à l\'ancienne valeur, et elles seules', (): void => {
        component['home_defense'] = 0;
        component['citizen_defenses'].set([
            { label: 'Citoyen 1', named: false, defense: 0 },
            { label: 'Citoyen 2', named: false, defense: 12 },
            { label: 'Zerah', named: true, defense: 0 }
        ]);

        component['changeHomeDefense'](5);

        expect(component['home_defense']).toBe(5);
        expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([5, 12, 0]);

        // Champ vidé : rien n'est réécrit
        component['changeHomeDefense'](null);
        expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([5, 12, 0]);
    });

    it('« Appliquer à tous » écrase la défense de chaque citoyen, nommé ou non, par la défense par défaut', (): void => {
        component['nb_alive'].set(2);
        component['home_defense'] = 60;
        component['citizen_defenses'].set([
            { label: 'Citoyen 1', named: false, defense: 3 },
            { label: 'Zerah', named: true, defense: 19 }
        ]);

        component['applyHomeDefenseToAll']();

        expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([60, 60]);
    });

    it('« Appliquer à tous » ignore un champ de défense par défaut vidé', (): void => {
        component['nb_alive'].set(1);
        component['home_defense'] = null as unknown as number;
        component['citizen_defenses'].set([{ label: 'Citoyen 1', named: false, defense: 3 }]);

        component['applyHomeDefenseToAll']();

        expect(component['citizen_defenses']()[0].defense).toBe(3);
    });

    describe('bascule « Ma ville »', (): void => {
        /**
         * Répond aux requêtes de préremplissage « Ma ville » (un citoyen nommé Alice, habitation niveau 1).
         * @param {ComponentFixture<OverflowComponent>} town_fixture Composant.
         * @param {number} house_level Niveau d'habitation d'Alice.
         */
        const flushTown = (town_fixture: ComponentFixture<OverflowComponent>, house_level: number = 1): void => {
            const http_mock: HttpTestingController = TestBed.inject(HttpTestingController);
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/Fetcher/citizens')).flush({
                citizens: { '1': { id: 1, name: 'Alice', dead: false, jobUid: null, houseDefense: 10, home: { content: { [HomeEnum.HOUSE_LEVEL.key]: house_level } } } },
                lastUpdateInfo: {}
            });
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/attaqueEstimation/AttackCalculation'))
                .flush(null, { status: 500, statusText: 'Server Error' });
            http_mock.expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/AttaqueEstimation/Refinement/'))
                .flush(null, { status: 500, statusText: 'Server Error' });
            town_fixture.detectChanges();
        };

        it('décocher repasse sur des citoyens génériques à la défense par défaut', (): void => {
            setTown(Object.assign(new TownDetails(), {
                town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
                is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
            }));
            const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            const town_component: OverflowComponent = town_fixture.componentInstance;
            town_fixture.detectChanges();
            flushTown(town_fixture);
            expect(town_component['citizen_defenses']()[0]).toEqual(expect.objectContaining({ label: 'Alice', named: true }));

            town_component['home_defense'] = 60;
            town_component['in_town'] = false;
            town_component['changeInTownMode']();

            expect(town_component['citizen_defenses']()).toEqual([{ label: 'Citoyen 1', named: false, defense: 60 }]);
        });

        it('Habitations fortifiées construites : +4 sur la défense reconstituée des citoyens nommés', (): void => {
            built_uids = new Set<string>(['small_city_up_#00']);
            setTown(Object.assign(new TownDetails(), {
                town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
                is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
            }));
            const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            town_fixture.detectChanges();
            flushTown(town_fixture);

            expect(town_fixture.componentInstance['citizen_defenses']()[0]).toEqual(expect.objectContaining({ label: 'Alice', defense: 10 + 2 + 4 }));
        });

        /**
         * Défense de ville synchronisée.
         * @param {number} total Total affiché en jeu, veilleurs compris.
         * @param {number} watchmen Défense des veilleurs.
         * @returns {TownDefenseStateDTO} État.
         */
        const defenseState = (total: number, watchmen: number): TownDefenseStateDTO => ({
            total, base: null, buildings: null, upgrades: null, items: null, itemsMul: null, citizenHomes: null, citizenGuardians: null,
            watchmen, souls: null, temp: null, cadavers: null, bonus: null
        });

        /**
         * Crée le composant en mode « Ma ville » au jour 5 et répond au préremplissage.
         * @param {number} house_level Niveau d'habitation d'Alice.
         * @returns {OverflowComponent} Composant.
         */
        const createInTown = (house_level: number = 1): OverflowComponent => {
            setTown(Object.assign(new TownDetails(), {
                town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
                is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
            }));
            const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            town_fixture.detectChanges();
            flushTown(town_fixture, house_level);
            return town_fixture.componentInstance;
        };

        /**
         * Proposition de chantiers.
         * @param {number} id Identifiant.
         * @param {number} day Jour.
         * @param {BuildingPlanContentDTO} content Contenu.
         * @returns {BuildingPlanDTO} Proposition.
         */
        const planOf = (id: number, day: number, content: BuildingPlanContentDTO = emptyPlanContent()): BuildingPlanDTO =>
            ({ id, day, name: `P${id}`, isEffective: true, version: 1, authorId: 1, authorName: 'A', content, lastUpdateInfo: null });

        const HOME_WORK: BuildingPlanContentDTO = { ...emptyPlanContent(), citizens: [{ userId: 1, tasks: [{ kind: 'home', level: 2, pa: 4 }] }] };

        it('pré-remplit la défense de ville avec la défense réelle sans les veilleurs, et la défense de veille avec les veilleurs', (): void => {
            town_state = defenseState(900, 50);
            const town_component: OverflowComponent = createInTown();

            expect(town_component['town_defense']).toBe(850);
            expect(town_component['watch_defense']).toBe(50);
        });

        it('défense réelle indisponible : les défenses saisies restent', (): void => {
            const town_component: OverflowComponent = createInTown();

            expect(town_component['town_defense']).toBe(300);
            expect(town_component['watch_defense']).toBe(0);
        });

        it('le choix de défense ne propose que les plans du jour saisi, à partir du jour courant', (): void => {
            plans = [planOf(1, 4), planOf(2, 5), planOf(3, 6)];
            const town_component: OverflowComponent = createInTown();

            expect(town_component['dayPlans']().map((plan: BuildingPlanDTO): number => plan.id)).toEqual([2]);
            town_component['day'] = 6;
            expect(town_component['dayPlans']().map((plan: BuildingPlanDTO): number => plan.id)).toEqual([3]);
            town_component['day'] = 4;
            expect(town_component['dayPlans']()).toEqual([]);
        });

        it('choisir un plan reprend sa défense projetée sans les veilleurs, et ajoute ses travaux de maison, case décochable', (): void => {
            town_state = defenseState(900, 50);
            plans = [planOf(1, 5, HOME_WORK)];
            projected.set(1, 1200);
            const town_component: OverflowComponent = createInTown();
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2);

            town_component['selectPlan'](1);

            expect(town_component['town_defense']).toBe(1150);
            // Habitation 1 → 2 : +3.
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2 + 3);
            town_component['use_plan_homes'] = false;
            town_component['changePlanHomes']();
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2);
        });

        it('revenir à la défense réelle la restaure et retire les travaux de maison du plan', (): void => {
            town_state = defenseState(900, 50);
            plans = [planOf(1, 5, HOME_WORK)];
            projected.set(1, 1200);
            const town_component: OverflowComponent = createInTown();
            town_component['selectPlan'](1);

            town_component['selectPlan'](null);

            expect(town_component['town_defense']).toBe(850);
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2);
        });

        it('changer de jour quitte le plan d\'un autre jour et revient à la défense réelle', (): void => {
            town_state = defenseState(900, 50);
            plans = [planOf(1, 5, HOME_WORK)];
            projected.set(1, 1200);
            const town_component: OverflowComponent = createInTown();
            town_component['selectPlan'](1);

            town_component['day'] = 6;
            town_component['changeDay']();

            expect(town_component['selected_plan_id']).toBeNull();
            expect(town_component['town_defense']).toBe(850);
        });

        it('plan sans défense projetée : retour à la défense réelle, sans garder celle du plan précédent', (): void => {
            town_state = defenseState(900, 50);
            plans = [planOf(1, 5, HOME_WORK), planOf(2, 5)];
            projected.set(1, 1200);
            const town_component: OverflowComponent = createInTown();
            town_component['selectPlan'](1);

            town_component['selectPlan'](2);

            expect(town_component['selected_plan_id']).toBeNull();
            expect(town_component['town_defense']).toBe(850);
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2);
        });

        it('plan choisi : une habitation de niveau inconnu n\'ajoute rien', (): void => {
            plans = [planOf(1, 5, HOME_WORK)];
            projected.set(1, 1200);
            const town_component: OverflowComponent = createInTown(-1);

            town_component['selectPlan'](1);

            expect(town_component['selected_plan_id']).toBe(1);
            expect(town_component['citizen_defenses']()[0].defense).toBe(10 + 2);
        });

        it('recocher restitue les noms et les défenses reconstituées, pas celles saisies entre-temps', (): void => {
            setTown(Object.assign(new TownDetails(), {
                town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
                is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
            }));
            const town_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            const town_component: OverflowComponent = town_fixture.componentInstance;
            town_fixture.detectChanges();
            flushTown(town_fixture);
            const reconstructed: number = town_component['citizen_defenses']()[0].defense;
            town_component['in_town'] = false;
            town_component['changeInTownMode']();
            town_component['home_defense'] = reconstructed + 40;
            town_component['applyHomeDefenseToAll']();

            town_component['in_town'] = true;
            town_component['changeInTownMode']();
            flushTown(town_fixture);

            expect(town_component['citizen_defenses']()[0]).toEqual({ label: 'Alice', named: true, defense: reconstructed });
        });
    });

    // Un recalcul remplace les objets de ligne ; une frappe traitée avant le rendu suivant (typiquement
    // mise en file pendant le calcul, qui bloque le fil principal) ne doit pas être écrite dans une ligne périmée.
    it('une défense saisie juste après un recalcul, avant le rendu suivant, n\'est pas perdue', (): void => {
        component['nb_alive'].set(3);
        component['compute']();
        fixture.detectChanges();
        const defense_inputs: DebugElement[] = fixture.debugElement
            .queryAll(By.css('mat-expansion-panel.input-panel'))[1].queryAll(By.css('input[type=number]'));

        component['compute']();
        const input: HTMLInputElement = defense_inputs[0].nativeElement;
        input.value = '60';
        input.dispatchEvent(new Event('input'));

        expect(component['citizen_defenses']()[0].defense).toBe(60);
    });

    describe('défense à atteindre pour un risque accepté', (): void => {
        beforeEach((): void => {
            component['attack'].set(500);
            component['door_state'] = 'closed';
            component['watch_defense'] = 0;
            component['iterations'] = 500;
        });

        it('personne ne peut mourir : tout le débordement est autorisé, aucune défense à atteindre', (): void => {
            component['applySnapshot']({ ...component['toSnapshot'](), home_defense: 999999, defenses: [] });
            component['risk_threshold'] = 0;
            component['compute']();

            expect(component['allowed_overflow']()).toBe(500);
            expect(component['required_defense']()).toBe(0);
        });

        it('défense personnelle nulle et risque 0 % : aucun zombie ne doit passer', (): void => {
            component['home_defense'] = 0;
            component['applyHomeDefenseToAll']();
            component['risk_threshold'] = 0;
            component['compute']();

            expect(component['allowed_overflow']()).toBe(0);
            expect(component['required_defense']()).toBe(500);
        });

        it('la défense de veille est déduite de la défense de ville à atteindre', (): void => {
            component['home_defense'] = 0;
            component['applyHomeDefenseToAll']();
            component['risk_threshold'] = 0;
            component['watch_defense'] = 100;
            component['compute']();

            expect(component['required_defense']()).toBe(400);
        });

        it('porte ouverte : la défense de ville ne compte pas, c\'est la défense de veille qui doit couvrir', (): void => {
            component['home_defense'] = 0;
            component['applyHomeDefenseToAll']();
            component['risk_threshold'] = 0;
            component['door_state'] = 'open';
            component['watch_defense'] = 100;
            component['town_defense'] = 9999;
            component['compute']();

            expect(component['required_defense']()).toBe(500);
        });

        it('le débordement autorisé est le plus grand dont le risque d\'au moins un mort reste sous le seuil', (): void => {
            component['applySnapshot']({ ...component['toSnapshot'](), home_defense: 10, defenses: [] });
            component['risk_threshold'] = 5;
            component['compute']();

            const allowed: number = component['allowed_overflow']() ?? -1;
            const risk_at = (overflow: number): number => component['deathRiskAt'](overflow, 500, false, false);
            expect(allowed).toBeGreaterThan(0);
            expect(allowed).toBeLessThan(275);
            expect(risk_at(allowed)).toBeLessThanOrEqual(0.05);
            expect(risk_at(allowed + 1)).toBeGreaterThan(0.05);
            expect(risk_at(allowed - 20)).toBeLessThanOrEqual(0.05);
        });

        it('champ de risque vidé : calcul inverse désactivé, aucune défense à atteindre affichée', (): void => {
            component['risk_threshold'] = null;
            const risk_spy: MockInstance = vi.spyOn(<never>component, 'deathRiskAt');
            component['compute']();
            fixture.detectChanges();

            expect(risk_spy).not.toHaveBeenCalled();
            expect(component['required_defense']()).toBeNull();
            const labels: string[] = fixture.debugElement.queryAll(By.css('.kpi .mho-kpi-label'))
                .map((el: DebugElement): string => el.nativeElement.textContent.trim());
            expect(labels).not.toContain('Défense à atteindre');
        });

        it('un snapshot au champ de risque vide le restitue vide', (): void => {
            component['applySnapshot']({ ...component['toSnapshot'](), risk_threshold: null });

            expect(component['risk_threshold']).toBeNull();
        });

        it('le risque estimé est reproductible d\'un calcul à l\'autre (même tirage)', (): void => {
            component['home_defense'] = 10;
            component['applyHomeDefenseToAll']();

            expect(component['deathRiskAt'](150, 500, false, false)).toBe(component['deathRiskAt'](150, 500, false, false));
        });
    });

    describe('snapshot', (): void => {
        const house_counts: number[] = [0, 1, 2, 0, 0, 0, 0, 0, 0];
        const valid_snapshot: Record<string, unknown> = {
            v: 1, attack: 900, town_defense: 250, door_state: 'open', watch_defense: 40, day: 12, nb_alive: 3, population: 30,
            house_counts, chaos: true, devastated: false, home_defense: 7, iterations: 500, risk_threshold: 2, defenses: [1, 2, 3]
        };

        it('toSnapshot décrit la configuration saisie, avec les défenses seules (jamais les noms)', (): void => {
            component['attack'].set(900);
            component['town_defense'] = 250;
            component['door_state'] = 'open';
            component['watch_defense'] = 40;
            component['day'] = 12;
            component['nb_alive'].set(2);
            component['population'] = 30;
            component['house_counts'].set(house_counts);
            component['chaos'] = true;
            component['home_defense'] = 7;
            component['iterations'] = 500;
            component['risk_threshold'] = 2;
            component['citizen_defenses'].set([
                { label: 'Alice', named: true, defense: 5 },
                { label: 'Citoyen 2', named: false, defense: 9 }
            ]);

            expect(component['toSnapshot']()).toEqual({ ...valid_snapshot, nb_alive: 2, defenses: [5, 9] });
        });

        it('applySnapshot restitue ce que toSnapshot a produit', (): void => {
            expect(component['applySnapshot'](valid_snapshot)).toBe(true);
            const snapshot: Record<string, unknown> = component['toSnapshot']();

            const other_fixture: ComponentFixture<OverflowComponent> = createLightFixture();
            other_fixture.detectChanges();
            other_fixture.componentInstance['applySnapshot'](snapshot);

            expect(other_fixture.componentInstance['toSnapshot']()).toEqual(valid_snapshot);
        });

        it('applySnapshot relance la simulation avec les valeurs chargées', (): void => {
            component['applySnapshot']({ ...valid_snapshot, door_state: 'closed', chaos: false });

            // 900 - 250 de défense de ville - 40 de veille
            expect(component['overflow_after_watch']()).toBe(610);
        });

        it('applySnapshot quitte le mode "Ma ville" et oublie les citoyens connus', (): void => {
            component['in_town'] = true;
            component['known_citizens'] = <Citizen[]><unknown>[{ name: 'Alice' }];

            component['applySnapshot']({ ...valid_snapshot, nb_alive: 1, defenses: [5] });

            expect(component['in_town']).toBe(false);
            expect(component['citizen_defenses']()).toEqual([{ label: 'Citoyen 1', named: false, defense: 5 }]);
        });

        it('applySnapshot ramène les valeurs hors bornes aux bornes et ignore ce qui n\'est pas un nombre', (): void => {
            component['applySnapshot']({
                ...valid_snapshot, attack: -5, town_defense: 'x', door_state: 'bogus', watch_defense: 1e12, day: 0,
                nb_alive: 2, population: 0, iterations: 1e9, house_counts: [1, 2], defenses: [1e12, -3]
            });

            expect(component['attack']()).toBe(0);
            expect(component['town_defense']).toBe(300);
            expect(component['door_state']).toBe('closed');
            expect(component['watch_defense']).toBe(1_000_000);
            expect(component['day']).toBe(1);
            expect(component['population']).toBe(1);
            expect(component['iterations']).toBe(100_000);
            expect(component['house_counts']()).toEqual(new Array(9).fill(0));
            expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([1_000_000, 0]);
        });

        it('applySnapshot borne le nombre de citoyens, même si defenses en contient davantage', (): void => {
            component['applySnapshot']({ ...valid_snapshot, nb_alive: 1e6, iterations: 100, defenses: new Array(500).fill(3) });

            expect(component['nb_alive']()).toBe(100);
            expect(component['citizen_defenses']().length).toBe(100);
        });

        it('applySnapshot complète avec la défense par défaut quand defenses manque', (): void => {
            component['applySnapshot']({ ...valid_snapshot, nb_alive: 3, home_defense: 4, defenses: undefined });

            expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([4, 4, 4]);
        });

        it('applySnapshot coche aussi le chaos quand la ville est dévastée', (): void => {
            component['applySnapshot']({ ...valid_snapshot, chaos: false, devastated: true });

            expect(component['devastated']).toBe(true);
            expect(component['chaos']).toBe(true);
        });

        it('applySnapshot refuse une version inconnue sans toucher à l\'état', (): void => {
            expect(component['applySnapshot']({ ...valid_snapshot, v: 99 })).toBe(false);

            expect(component['attack']()).toBe(500);
        });

        it('le menu de presets de l\'en-tête fournit la configuration courante et applique le preset choisi', (): void => {
            const presets: ToolPresetsComponent = fixture.debugElement.query(By.directive(ToolPresetsComponent)).componentInstance;

            expect(presets.snapshot()()).toEqual(component['toSnapshot']());

            presets.apply.emit({ ...valid_snapshot, attack: 321 });

            expect(component['attack']()).toBe(321);
        });

        it('loadSnapshot avertit l\'utilisateur quand le snapshot est refusé', (): void => {
            const warning: MockInstance = vi.spyOn(TestBed.inject(SnackbarService), 'warningSnackbar').mockImplementation((): void => undefined);

            component['loadSnapshot']({ v: 99 });

            expect(warning).toHaveBeenCalledTimes(1);
        });
    });
});

describe('OverflowComponent — lien partagé', (): void => {
    const town: TownDetails = Object.assign(new TownDetails(), {
        town_id: 1, town_x: 0, town_y: 0, town_max_x: 40, town_max_y: 40,
        is_chaos: false, is_devaste: false, day: 5, town_type: 'primary', has_external_api: null
    });
    let warning: MockInstance;

    beforeEach((): void => {
        setTown(town);
        TestBed.configureTestingModule({
            imports: [OverflowComponent],
            providers: [
                provideRouter([{ path: '', component: OverflowComponent }]),
                provideHttpClient(withXhr()), provideHttpClientTesting()
            ]
        });
        warning = vi.spyOn(TestBed.inject(SnackbarService), 'warningSnackbar').mockImplementation((): void => undefined);
    });

    afterEach((): void => {
        setTown(null);
    });

    it('applique le snapshot du lien sans interroger la ville, même pour un joueur qui en a une', async (): Promise<void> => {
        const harness: RouterTestingHarness = await RouterTestingHarness.create();

        const component: OverflowComponent = await harness.navigateByUrl(
            `/?${TOOL_SNAPSHOT_PARAM}=${encodeSnapshot({ v: 1, attack: 900, nb_alive: 2, defenses: [4, 5] })}`, OverflowComponent);

        expect(component['in_town']).toBe(false);
        expect(component['attack']()).toBe(900);
        expect(component['citizen_defenses']().map((row: { defense: number }): number => row.defense)).toEqual([4, 5]);
        TestBed.inject(HttpTestingController).expectNone((req: HttpRequest<unknown>): boolean => req.url.includes('/Fetcher/citizens'));
        expect(warning).not.toHaveBeenCalled();
    });

    it('un lien dont le snapshot est illisible avertit, puis reprend le comportement normal', async (): Promise<void> => {
        const harness: RouterTestingHarness = await RouterTestingHarness.create();

        const component: OverflowComponent = await harness.navigateByUrl(`/?${TOOL_SNAPSHOT_PARAM}=%25%25%25`, OverflowComponent);

        expect(warning).toHaveBeenCalledTimes(1);
        expect(component['in_town']).toBe(true);
        TestBed.inject(HttpTestingController).expectOne((req: HttpRequest<unknown>): boolean => req.url.includes('/Fetcher/citizens'));
    });
});
