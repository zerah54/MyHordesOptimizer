import { ANIMATION_MODULE_TYPE, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable, Subject } from 'rxjs';
import type { Mock } from 'vitest';

import { fakeCamper, fakeCamperNight, fakeNight, fakeSpot, fakeSpotNight } from '../campings.fake';
import { CampingsStore, SpotRow } from '../campings.store';
import { CampingNightDTO, CampingSpotCamperDTO, CampingSpotDTO, CampingSuggestionDTO, CampingSuggestionRequestDTO } from '../campings.types';
import { CampingSuggestionDialogComponent, SUGGESTION_DELAY_MS } from './camping-suggestion-dialog.component';

describe('CampingSuggestionDialogComponent', (): void => {
    let fixture: ComponentFixture<CampingSuggestionDialogComponent>;
    let close: Mock;
    let suggest: Mock<(request: CampingSuggestionRequestDTO) => Observable<CampingSuggestionDTO>>;
    let applyEquipment: Mock;
    /** Réponses de l'API, dans l'ordre des demandes. */
    let answers: Subject<CampingSuggestionDTO>[];
    let plan_version: WritableSignal<number | null>;
    let saving: WritableSignal<boolean>;

    const north: CampingSpotDTO = fakeSpot(1, [], { label: 'Nord', improvements: 2, defenseObjects: 1, instructions: 'Partir à 14 h', campers: [fakeCamper(10), fakeCamper(11)] });
    const ready: CampingSpotDTO = fakeSpot(2, [12], { label: 'Prêt', isDone: true, defenseObjects: 3 });

    function row(spot: CampingSpotDTO): SpotRow {
        return {
            spot, cell: undefined, title: spot.label ?? '?', living_count: spot.campers.length, night: fakeSpotNight(spot), best_order: [], tombs: 0, objects: 0,
            campers: spot.campers.map((camper: CampingSpotCamperDTO): SpotRow['campers'][number] => ({
                camper, citizen: undefined, name: `J${camper.userId}`, is_dead: false, night: null, campings: 0, recluse_level: null, objects: 0, chance: null, outside: false
            }))
        };
    }

    /** Nord : 5 améliorations, 2 objets de défense, une tombe et 2 objets pour J11, J10 encore sous son plafond. */
    function suggestion(version: number = 7): CampingSuggestionDTO {
        const night: CampingNightDTO = fakeNight(5, [fakeSpotNight(north, {
            improvement: 43, hints: ['DefenseObjectsFirst'],
            campers: [fakeCamperNight(10), fakeCamperNight(11, { objects: 2, odds: { probability: 91, boundedProbability: 90, maxProbability: 90, label: {} } })]
        }), fakeSpotNight(ready)], { campersCount: 3, expectedSurvivors: 2.52, campersBelowCap: 1, actionPoints: 8 });
        return {
            version, night,
            spots: [{ spotId: 1, improvements: 5, defenseObjects: 2, campers: [{ userId: 10, tomb: false, objects: null }, { userId: 11, tomb: true, objects: 2 }] }]
        };
    }

    async function render(spot_id: number | null = null): Promise<void> {
        close = vi.fn();
        applyEquipment = vi.fn();
        answers = [];
        suggest = vi.fn((): Observable<CampingSuggestionDTO> => {
            const answer: Subject<CampingSuggestionDTO> = new Subject<CampingSuggestionDTO>();
            answers.push(answer);
            return answer;
        });
        plan_version = signal<number | null>(7);
        saving = signal(false);
        const night: CampingNightDTO = fakeNight(5, [fakeSpotNight(north), fakeSpotNight(ready)], {
            campersCount: 3, expectedSurvivors: 2.1, campersBelowCap: 2, actionPoints: 3,
            defenseObjects: { planned: 4, bags: 0, chests: 2, bank: 7, map: 1 }, campItems: { planned: 0, bags: 1, chests: 0, bank: 2, map: 0 }
        });
        await TestBed.configureTestingModule({
            imports: [CampingSuggestionDialogComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: CampingsStore, useValue: { spots: signal([row(north), row(ready)]), night: signal(night), plan_version, saving, suggest, applyEquipment } },
                { provide: MAT_DIALOG_DATA, useValue: { spot_id } },
                { provide: MatDialogRef, useValue: { close } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(CampingSuggestionDialogComponent);
        settle();
    }

    /** Laisse passer le délai de saisie. */
    function settle(): void {
        fixture.detectChanges();
        vi.advanceTimersByTime(SUGGESTION_DELAY_MS);
        fixture.detectChanges();
    }

    function answer(result: CampingSuggestionDTO = suggestion()): void {
        answers.at(-1)?.next(result);
        fixture.detectChanges();
    }

    function find<T extends HTMLElement = HTMLElement>(selector: string): T | null {
        return (<HTMLElement>fixture.nativeElement).querySelector<T>(selector);
    }

    function text(selector: string): string {
        return find(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    }

    function type(field: string, value: string): void {
        const input: HTMLInputElement = find<HTMLInputElement>(`[data-field="${field}"]`) as HTMLInputElement;
        input.value = value;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    function applyButton(): HTMLButtonElement {
        return find<HTMLButtonElement>('[data-action="apply-suggestion"]') as HTMLButtonElement;
    }

    beforeEach((): void => {
        vi.useFakeTimers();
    });

    afterEach((): void => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
    });

    it('demande d’abord d’assurer la nuit, avec tous les objets de la ville', async (): Promise<void> => {
        await render();
        expect(suggest).toHaveBeenCalledExactlyOnceWith({ goal: 'Night', spotId: null, defenseObjects: 10, campItems: 3, campItemsPerCamper: 3, actionPoints: null });
        expect(applyButton().disabled).toBe(true);
        answer();
        expect(text('[data-field="ready"]')).toBe('1 lieu prêt reste tel quel.');
    });

    it('montre ce qui change dans chaque lieu et qui reste sous son plafond', async (): Promise<void> => {
        await render();
        answer();
        expect(text('[data-kpi="expected"] .value')).toBe('2,1 → 2,5 / 3');
        expect(text('[data-kpi="action-points"] .value')).toBe('3 → 8');
        expect(text('[data-suggestion="1"] h3')).toBe('Nord');
        expect(text('[data-field="improvements"]')).toBe('2 → 5');
        expect(text('[data-field="defense-objects"]')).toBe('1 → 2');
        expect(text('[data-field="camp-items"]')).toContain('0 → 2');
        expect(text('[data-field="camp-items"] small')).toBe('J11 2');
        expect(text('[data-field="tombs"]')).toBe('J11');
        expect(text('[data-field="level"]')).toBe('Aménagement 0 → 8,6');
        expect(text('[data-field="row-below-cap"] span')).toBe('J10 72 %');
        expect(text('[data-field="instruction"]')).toContain('Installation d\'OD en premier');
    });

    it('applique la proposition, consignes déduites comprises', async (): Promise<void> => {
        await render();
        answer();
        applyButton().click();
        expect(applyEquipment).toHaveBeenCalledExactlyOnceWith(7, [{
            spotId: 1, improvements: 5, defenseObjects: 2, instructions: 'Partir à 14 h\nInstallation d\'OD en premier',
            campers: [{ userId: 10, tomb: false, objects: null }, { userId: 11, tomb: true, objects: 2 }]
        }]);
        expect(close).toHaveBeenCalledTimes(1);
    });

    it('recalcule une fois la saisie finie, sans appliquer l’ancienne proposition entre-temps', async (): Promise<void> => {
        await render();
        answer();
        type('limit-action-points', '1');
        type('limit-action-points', '12');
        expect(applyButton().disabled).toBe(true);
        settle();
        expect(suggest).toHaveBeenCalledTimes(2);
        expect(suggest).toHaveBeenLastCalledWith(expect.objectContaining({ actionPoints: 12 }));
        expect(applyButton().disabled).toBe(true);
        answer();
        expect(applyButton().disabled).toBe(false);
    });

    it('limite vide ou hors bornes : rien n’est demandé', async (): Promise<void> => {
        await render();
        answer();
        for (const [field, value] of [['limit-defense-objects', ''], ['limit-per-camper', '11'], ['limit-camp-items', '1.5']]) {
            type(field, value);
            settle();
            expect(find('[data-field="invalid"]'), field).not.toBeNull();
            expect(applyButton().disabled).toBe(true);
            type(field, '2');
        }
        expect(suggest).toHaveBeenCalledTimes(1);
        settle();
        expect(suggest).toHaveBeenCalledTimes(2);
    });

    it('plan modifié entre-temps : attend l’enregistrement, puis redemande', async (): Promise<void> => {
        await render();
        answer();
        saving.set(true);
        settle();
        expect(applyButton().disabled).toBe(true);
        plan_version.set(8);
        saving.set(false);
        settle();
        expect(suggest).toHaveBeenCalledTimes(2);
        answer(suggestion(8));
        applyButton().click();
        expect(applyEquipment.mock.calls[0][0]).toBe(8);
    });

    it('un seul lieu, même prêt : son nom, et la demande pour lui seul', async (): Promise<void> => {
        await render(2);
        expect(text('h2')).toBe('Proposition pour « Prêt »');
        expect(suggest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ spotId: 2, defenseObjects: 10 }));
    });

    it('rien à changer : le dit, sans rien enregistrer', async (): Promise<void> => {
        await render();
        answer({ ...suggestion(), spots: [{ spotId: 1, improvements: 2, defenseObjects: 1, campers: [{ userId: 10, tomb: false, objects: null }, { userId: 11, tomb: false, objects: null }] }] });
        expect(find('[data-field="unchanged"]')).not.toBeNull();
        expect(find('[data-field="instruction"]')).toBeNull();
        expect(applyButton().disabled).toBe(true);
    });

    it('échec : le signale, puis repart au réglage suivant', async (): Promise<void> => {
        await render();
        answers[0].error(new Error());
        fixture.detectChanges();
        expect(find('[data-field="failed"]')).not.toBeNull();
        type('limit-action-points', '5');
        settle();
        answer();
        expect(find('[data-field="failed"]')).toBeNull();
        expect(applyButton().disabled).toBe(false);
    });

    it('nuit supprimée entre-temps : se ferme', async (): Promise<void> => {
        await render();
        plan_version.set(null);
        settle();
        expect(close).toHaveBeenCalledTimes(1);
    });
});
