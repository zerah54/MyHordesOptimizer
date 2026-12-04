import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BuildingPlanContentDTO, BuildingPlanDTO, emptyPlanContent } from '../plan.types';
import { PlanningStore } from '../planning.store';
import { createFakeStore, FakePlanningStore } from '../planning.store.fake';
import { PlanningBasePlansComponent } from './planning-base-plans.component';

/**
 * Proposition de test.
 * @param {number} id Identifiant.
 * @param {number} day Jour.
 * @param {string} name Nom.
 * @param {boolean} effective Retenue.
 * @returns {BuildingPlanDTO} Proposition.
 */
function plan(id: number, day: number, name: string, effective: boolean): BuildingPlanDTO {
    return { id, day, name, isEffective: effective, version: 1, authorId: 9, authorName: null, content: emptyPlanContent(), lastUpdateInfo: null };
}

describe('PlanningBasePlansComponent', (): void => {
    let fake: FakePlanningStore;
    let fixture: ComponentFixture<PlanningBasePlansComponent>;

    /**
     * Affiche le bloc pour le jour 12 (jours précédents 10 et 11).
     * @param {BuildingPlanContentDTO} content Copie de travail.
     */
    async function render(content: BuildingPlanContentDTO = emptyPlanContent()): Promise<void> {
        fake = createFakeStore(content);
        fake.selected_day.set(12);
        fake.previous_days.set([
            { day: 10, plans: [plan(7, 10, 'Plan A', true), plan(8, 10, 'Plan B', false)] },
            { day: 11, plans: [] }
        ]);
        await TestBed.configureTestingModule({
            imports: [PlanningBasePlansComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: PlanningStore, useValue: fake.store }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(PlanningBasePlansComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    /**
     * Racine du composant.
     * @returns {HTMLElement} Élément racine.
     */
    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    /**
     * Textes des lignes, espaces normalisés.
     * @returns {string[]} Une entrée par jour.
     */
    function rows(): string[] {
        return Array.from(root().querySelectorAll<HTMLElement>('[data-field="base-plan"]'))
            .map((row: HTMLElement): string => Array.from(row.children).map((child: Element): string => child.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim());
    }

    /**
     * Ouvre la liste d'un jour et choisit une option par son texte.
     * @param {number} index Ligne.
     * @param {string} text Début du texte de l'option.
     */
    function choose(index: number, text: string): void {
        root().querySelectorAll<HTMLElement>('mat-select .mat-mdc-select-trigger')[index].click();
        fixture.detectChanges();
        Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
            .find((option: HTMLElement): boolean => (option.textContent ?? '').replace(/\s+/g, ' ').trim().startsWith(text))?.click();
        fixture.detectChanges();
    }

    it('une ligne par jour précédent, proposition retenue par défaut', async (): Promise<void> => {
        await render();

        expect(rows()).toEqual(['J10 Proposition retenue (Plan A)', 'J11 Proposition retenue']);
    });

    it('liste : proposition retenue, autres propositions du jour, aucun programme', async (): Promise<void> => {
        await render();
        root().querySelector<HTMLElement>('mat-select .mat-mdc-select-trigger')?.click();
        fixture.detectChanges();

        expect(Array.from(document.querySelectorAll<HTMLElement>('mat-option')).map((option: HTMLElement): string => (option.textContent ?? '').replace(/\s+/g, ' ').trim()))
            .toEqual(['Proposition retenue (Plan A)', 'Plan B', 'Aucun programme']);
    });

    it('choix enregistré dans la proposition ; « retenue » retire le jour', async (): Promise<void> => {
        await render();

        choose(0, 'Plan B');
        expect(fake.draft()?.basePlans).toEqual({ '10': 8 });
        choose(1, 'Aucun programme');
        expect(fake.draft()?.basePlans).toEqual({ '10': 8, '11': null });
        choose(0, 'Proposition retenue');
        expect(fake.draft()?.basePlans).toEqual({ '11': null });
        choose(1, 'Proposition retenue');
        expect(fake.draft()?.basePlans).toBeUndefined();
    });

    it('id épinglé devenu la proposition retenue : affiché comme proposition, « retenue » retire l\'épingle', async (): Promise<void> => {
        await render({ ...emptyPlanContent(), basePlans: { '10': 7 } });

        expect(rows()).toEqual(['J10 Plan A', 'J11 Proposition retenue']);
        choose(0, 'Proposition retenue');
        expect(fake.draft()?.basePlans).toBeUndefined();
    });

    it('raccourci : aucun programme pour tous les jours précédents, jours hors période retirés', async (): Promise<void> => {
        await render({ ...emptyPlanContent(), basePlans: { '5': 3 } });

        root().querySelector<HTMLButtonElement>('button[data-action="base-plans-none"]')?.click();
        fixture.detectChanges();

        expect(fake.draft()?.basePlans).toEqual({ '10': null, '11': null });
    });

    it('lecture seule : choix affichés sans contrôles, id introuvable = retenue', async (): Promise<void> => {
        await render({ ...emptyPlanContent(), basePlans: { '10': 8, '11': 99 } });
        fake.can_edit.set(false);
        fixture.detectChanges();

        expect(root().querySelector('mat-select')).toBeNull();
        expect(root().querySelector('button')).toBeNull();
        expect(rows()).toEqual(['J10 Plan B', 'J11 Proposition retenue']);

        fake.draft.set({ ...emptyPlanContent(), basePlans: { '10': null } });
        fixture.detectChanges();
        expect(rows()).toEqual(['J10 Aucun programme', 'J11 Proposition retenue']);
    });
});
