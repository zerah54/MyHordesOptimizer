import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideRouter } from '@angular/router';
import { EMPTY, Observable, of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { JobEnum } from '../../_abstract_model/enum/job.enum';
import { RealtimeCampingPlansService } from '../../_abstract_model/realtime-services/realtime-camping-plans.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { CampingService } from '../../_abstract_model/services/camping.service';
import { CampingPlanService } from '../../_abstract_model/services/camping-plan.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown } from '../../_core/utilities/localstorage.util';
import { CampingsComponent } from './campings.component';
import {
    fakeBonus,
    fakeCamper,
    fakeCamperNight,
    fakeCell,
    fakeCitizen,
    fakeContent,
    fakeDay,
    fakeRuin,
    fakeSimulation,
    fakeSpot,
    fakeSpotNight
} from './campings.fake';
import { CampingDayDTO, CampingPlansDTO, CampingSpotDTO } from './campings.types';
import { CampingSuggestionDialogComponent } from './suggestion-dialog/camping-suggestion-dialog.component';

const TODAY: number = 5;

describe('CampingsComponent', (): void => {
    let fixture: ComponentFixture<CampingsComponent>;
    let service: Record<'getPlans' | 'getNight' | 'createPlan' | 'saveSettings' | 'saveSpot' | 'deleteSpot' | 'saveOrder' | 'saveCamper' | 'deleteCamper', Mock>;
    let open_dialog: Mock;

    async function render(days: readonly CampingDayDTO[], can_edit: boolean = true): Promise<void> {
        // Les envois restent sans réponse : seule la demande est vérifiée ici, la suite l'est dans le test du store.
        const pending: () => Mock = (): Mock => vi.fn((): Observable<never> => EMPTY);
        service = {
            getPlans: vi.fn((): Observable<CampingPlansDTO> => of({
                access: { isCitizen: can_edit, canEdit: can_edit }, townDay: TODAY, simulations: [fakeSimulation(1, 'Scénario 1', true)],
                plans: days.map((day: CampingDayDTO): CampingDayDTO['plan'] => day.plan)
            })),
            getNight: vi.fn((_map_id: number, _simulation_id: number, day: number): Observable<unknown> => of(days.find((candidate: CampingDayDTO): boolean => candidate.plan.day === day)?.night)),
            createPlan: pending(), saveSettings: pending(), saveSpot: pending(), deleteSpot: pending(), saveOrder: pending(), saveCamper: pending(), deleteCamper: pending()
        };
        open_dialog = vi.fn((): object => ({ afterClosed: (): Observable<unknown> => of(true) }));
        await TestBed.configureTestingModule({
            imports: [CampingsComponent],
            providers: [
                provideRouter([]),
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: CampingPlanService, useValue: service },
                {
                    provide: RealtimeCampingPlansService, useValue: {
                        day_saved$: EMPTY, day_deleted$: EMPTY, simulations_changed$: EMPTY, reconnected$: EMPTY, connectionId: (): null => null, ensureTown: (): Promise<void> => Promise.resolve()
                    }
                },
                {
                    provide: TownService, useValue: {
                        getMap: (): Observable<object> => of({ cells: [fakeCell(1, 7), fakeCell(2, undefined)] }),
                        getCitizens: (): Observable<object> => of({
                            citizens: [fakeCitizen(10, 'Ana', JobEnum.SCOUT), fakeCitizen(11, 'Bob', JobEnum.CITIZEN), fakeCitizen(12, 'Cid'), fakeCitizen(13, 'Dan', JobEnum.TAMER, true)]
                        })
                    }
                },
                { provide: ApiService, useValue: { getRuins: (): Observable<object> => of([fakeRuin(7, 'Hôtel')]) } },
                { provide: CampingService, useValue: { getBonus: (): Observable<object> => of(fakeBonus()) } },
                { provide: TownContextService, useValue: { isReadonly: (): boolean => false } },
                { provide: MatDialog, useValue: { open: open_dialog } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(CampingsComponent);
        await settle();
    }

    async function settle(): Promise<void> {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    function find<T extends HTMLElement = HTMLElement>(selector: string): T | null {
        return (<HTMLElement>fixture.nativeElement).querySelector<T>(selector);
    }

    function text(selector: string): string {
        return find(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    }

    function click(selector: string, root: ParentNode = <HTMLElement>fixture.nativeElement): void {
        const target: HTMLElement | null = root.querySelector<HTMLElement>(selector);
        expect(target, selector).not.toBeNull();
        target?.click();
    }

    /** Affiche la nuit et déplie son lieu. */
    async function renderExpanded(day: CampingDayDTO, can_edit: boolean = true): Promise<void> {
        await render([day], can_edit);
        click('[data-action="expand"]');
        await settle();
    }

    /** Nuit à un lieu : Ana (éclaireuse) au-dessous de son plafond, Bob (habitant), Dan mort. */
    function plannedDay(): CampingDayDTO {
        const spot: CampingSpotDTO = fakeSpot(1, [], {
            label: 'Groupe nord', improvements: 2, defenseObjects: 3, instructions: 'Partir à 14 h',
            campers: [fakeCamper(10, { instructions: 'Ramène la corde' }), fakeCamper(11, { tomb: true }), fakeCamper(13)]
        });
        return fakeDay(TODAY, fakeContent([spot]), 1, [fakeSpotNight(spot, {
            capacity: 1, zombies: 2, previousImprovement: 39, previousImprovementSource: 'Plan', improvement: 54, nextImprovement: 39, refusedImprovements: 2,
            expectedSurvivors: 1.62, bestExpectedSurvivors: 1.7, bestOrder: [11, 10, 13], hints: ['DefenseObjectsFirst'],
            campers: [fakeCamperNight(10, { campings: 4, plannedNights: 1, objects: 2 }),
                      fakeCamperNight(11, { odds: { probability: 95, boundedProbability: 90, maxProbability: 90, label: { fr: 'Optimal' } } }),
                      fakeCamperNight(13, { isDead: true, odds: null })]
        })]);
    }

    beforeEach((): void => {
        setTown(Object.assign(new TownDetails(), { town_id: 42, day: TODAY }));
    });

    afterEach((): void => {
        TestBed.resetTestingModule();
        setTown(null);
    });

    it('affiche le titre « Campings » et, sans plan, propose une nuit vide ou la reprise de la précédente', async (): Promise<void> => {
        await render([fakeDay(4, fakeContent())]);
        expect(text('mat-card-title')).toBe('Campings');
        expect(text('.no-night')).toBe('Aucune nuit prévue ce jour.');

        click('[data-action="copy-night"]');
        expect(service.createPlan).toHaveBeenCalledWith(42, 1, TODAY, 4, null);
    });

    it('signale un chargement raté et permet de réessayer', async (): Promise<void> => {
        await render([]);
        service.getPlans.mockReturnValueOnce(throwError((): Error => new Error()));
        fixture.componentInstance.ngOnInit();
        await settle();
        expect(find('mho-campings-header')).toBeNull();
        click('[data-action="retry"]');
        await settle();
        expect(find('mho-campings-header')).not.toBeNull();
    });

    it('récapitule chaque lieu sur une ligne : case, places dépassées, aménagement, équipement, campeurs dans l’ordre et survivants', async (): Promise<void> => {
        await render([plannedDay()]);
        expect(text('mho-camping-spot .title')).toBe('Groupe nord');
        expect(text('mho-camping-spot .place')).toBe('Hôtel [1 ; -3] · 1 km');
        expect(text('[data-field="places"]')).toContain('2 / 1');
        expect(find('[data-field="places"]')?.classList).toContain('over');
        expect(text('[data-field="improvement"]')).toContain('7,8 → 10,8');
        expect(['zombies', 'improvements', 'defense-objects', 'tombs', 'objects'].map((key: string): string => text(`[data-figure="${key}"]`))).toEqual(['2', '2', '3', '1', '2']);
        expect(Array.from((<HTMLElement>fixture.nativeElement).querySelectorAll<HTMLElement>('mho-camping-spot .chip'))
            .map((chip: HTMLElement): string => chip.textContent?.replace(/\s+/g, ' ').trim() ?? '')).toEqual(['1Ana72 %', '2Bob90 %', '3Dan']);
        expect(text('mho-camping-spot [data-field="expected"]')).toContain('1,62 / 2');
        expect(find('mho-camping-spot .note')?.getAttribute('aria-label')).toBe('Partir à 14 h');
        expect(find('mho-camping-camper')).toBeNull();
    });

    it('additionne les lieux sur la dernière ligne', async (): Promise<void> => {
        const other: CampingSpotDTO = fakeSpot(2, [12], { improvements: 4, isDone: true });
        const { plan }: CampingDayDTO = plannedDay();
        await render([fakeDay(TODAY, fakeContent([...plan.content.spots, other]))]);
        expect(text('[data-field="totals"] .spot-head')).toBe('2 lieux');
        expect(['improvements', 'defense-objects', 'tombs', 'done'].map((key: string): string => text(`[data-total="${key}"]`))).toEqual(['6', '3', '1', '1']);
    });

    it('déplie un lieu, ou tous', async (): Promise<void> => {
        const { plan }: CampingDayDTO = plannedDay();
        await render([fakeDay(TODAY, fakeContent([...plan.content.spots, fakeSpot(2, [12])]))]);
        const details: () => number = (): number => (<HTMLElement>fixture.nativeElement).querySelectorAll('.detail').length;
        click('[data-action="expand"]');
        await settle();
        expect(details()).toBe(1);
        click('[data-action="expand-all"]');
        await settle();
        expect(details()).toBe(2);
        click('[data-action="expand"]');
        await settle();
        expect(details()).toBe(1);
    });

    it('affiche les campeurs dans l’ordre : chance, points manquants, consignes, mort hors du calcul', async (): Promise<void> => {
        await renderExpanded(plannedDay());
        const campers: HTMLElement[] = Array.from((<HTMLElement>fixture.nativeElement).querySelectorAll<HTMLElement>('mho-camping-camper'));
        expect(campers.map((camper: HTMLElement): string => camper.querySelector('.name')?.textContent?.trim() ?? '')).toEqual(['Ana', 'Bob', 'Dan']);
        expect(campers[0].querySelector('.chance')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('−18 72 %');
        expect(campers[0].querySelector('.instructions')?.textContent).toBe('Ramène la corde');
        expect(campers[0].querySelector('.vest')).not.toBeNull();
        expect(campers[1].querySelector('.missing')).toBeNull();
        expect(campers[1].querySelector('.rank')?.classList).toContain('outside');
        expect(campers[1].querySelector('.vest')).toBeNull();
        expect(campers[1].querySelector('.recluse')).toBeNull();
        expect(campers[2].querySelector('.death')).not.toBeNull();
        expect(campers[2].querySelector('.settings')).toBeNull();
    });

    it('enregistre l’ordre conseillé', async (): Promise<void> => {
        await renderExpanded(plannedDay());
        expect(text('[data-field="best-order"]')).toContain('Ordre conseillé (1,7 attendus) : Bob → Ana → Dan');
        expect(text('[data-alert="refused"]')).toContain('2 aménagements en trop');
        click('[data-action="apply-order"]');
        expect(service.saveOrder).toHaveBeenCalledWith(42, 1, TODAY, 1, [11, 10, 13], null);
    });

    it('un objet de plus part du nombre du sac', async (): Promise<void> => {
        await renderExpanded(plannedDay());
        click('mho-camping-camper .objects button:last-of-type');
        expect(service.saveCamper.mock.calls[0][4]).toMatchObject({ objects: 3, spotId: 1 });
    });

    it('l’aménagement de départ se saisit en améliorations', async (): Promise<void> => {
        await renderExpanded(plannedDay());
        click('[data-action="edit-improvement"]');
        await settle();
        const field: HTMLInputElement | null = find<HTMLInputElement>('[data-field="previous-improvement"]');
        expect(field?.placeholder).toBe('7.8');
        if (field !== null) {
            field.value = '4.8';
        }
        click('[data-action="save-improvement"]');
        expect(service.saveSpot.mock.calls[0][3]).toMatchObject({ id: 1, previousImprovement: 24 });
    });

    it('supprime un lieu occupé après confirmation', async (): Promise<void> => {
        await render([plannedDay()]);
        click('[data-action="spot-menu"]');
        await settle();
        click('[data-action="delete-spot"]', document);
        expect(open_dialog).toHaveBeenCalledTimes(1);
        expect(service.deleteSpot).toHaveBeenCalledWith(42, 1, TODAY, 1, null);
    });

    it('propose l’équipement de la nuit, ou celui d’un seul lieu', async (): Promise<void> => {
        await render([plannedDay()]);
        click('[data-action="suggest"]');
        expect(open_dialog).toHaveBeenLastCalledWith(CampingSuggestionDialogComponent, expect.objectContaining({ data: { spot_id: null } }));

        click('[data-action="spot-menu"]');
        await settle();
        click('[data-action="suggest-spot"]', document);
        expect(open_dialog).toHaveBeenLastCalledWith(CampingSuggestionDialogComponent, expect.objectContaining({ data: { spot_id: 1 } }));
    });

    it('ajoute aux consignes du lieu celle déduite du plan', async (): Promise<void> => {
        await renderExpanded(plannedDay());
        expect(text('[data-action="add-instructions"]')).toContain('Installation d\'OD en premier');
        click('[data-action="add-instructions"]');
        expect(service.saveSpot.mock.calls[0][3]).toMatchObject({ id: 1, instructions: 'Partir à 14 h\nInstallation d\'OD en premier' });
        await settle();
        expect(find('[data-action="add-instructions"]')).toBeNull();
    });

    it('propose les citoyens vivants non placés et les cases libres', async (): Promise<void> => {
        await render([plannedDay()]);
        expect(text('.unplaced .citizens')).toBe('Cid');
        expect(find('.add-spot')).not.toBeNull();
    });

    it('en lecture seule, ne montre aucune commande', async (): Promise<void> => {
        await renderExpanded(plannedDay(), false);
        expect(find('[data-field="readonly-town"]')).not.toBeNull();
        for (const selector of ['.drag-handle', '[data-action="camper-menu"]', '[data-action="spot-menu"]', '[data-action="night-menu"]', '[data-field="add-camper"]', '.add-spot',
                                '[data-action="apply-order"]', '[data-action="edit-improvement"]', '[data-action="suggest"]', '[data-action="add-instructions"]']) {
            expect(find(selector), selector).toBeNull();
        }
        expect(Array.from((<HTMLElement>fixture.nativeElement).querySelectorAll<HTMLButtonElement>('mho-compact-stepper button'))
            .every((button: HTMLButtonElement): boolean => button.disabled)).toBe(true);
    });
});
