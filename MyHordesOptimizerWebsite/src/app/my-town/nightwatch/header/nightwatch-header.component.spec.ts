import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import type { Mock } from 'vitest';

import { ConfirmDialogComponent } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import { PlanningNameDialogResult } from '../../buildings/planning/name-dialog/planning-name-dialog.component';
import { NightwatchStore } from '../nightwatch.store';
import { createFakeNightwatchStore, FakeNightwatchStore } from '../nightwatch.store.fake';
import { NightwatchPlanDTO, NightwatchSimulationDTO } from '../nightwatch.types';
import { NightwatchSimulationDialogResult } from '../simulations-tab/nightwatch-simulation-dialog.component';
import { NightwatchHeaderComponent } from './nightwatch-header.component';

/** Scénario de test. */
function simulation(id: number, name: string, isRetained: boolean): NightwatchSimulationDTO {
    return { id, name, lastDay: 12, stock: {}, isRetained, version: 1, lastUpdateInfo: null };
}

describe('NightwatchHeaderComponent', (): void => {
    let fake: FakeNightwatchStore;
    let fixture: ComponentFixture<NightwatchHeaderComponent>;
    let open: Mock;

    async function render(dialog_result: PlanningNameDialogResult | NightwatchSimulationDialogResult | boolean | undefined = undefined): Promise<void> {
        fake = createFakeNightwatchStore();
        fake.simulations.set([simulation(1, 'J36', true)]);
        fake.retained_simulation.set(fake.simulations()[0]);
        fake.selected_simulation_id.set(1);
        open = vi.fn().mockReturnValue({ afterClosed: (): unknown => of(dialog_result) });
        await TestBed.configureTestingModule({
            imports: [NightwatchHeaderComponent],
            providers: [{ provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' }, { provide: NightwatchStore, useValue: fake.store }]
        }).overrideProvider(MatDialog, { useValue: { open } }).compileComponents();
        fixture = TestBed.createComponent(NightwatchHeaderComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    afterEach((): void => {
        TestBed.resetTestingModule();
    });

    it('liste les propositions du jour et sélectionne une autre', async (): Promise<void> => {
        await render();
        const base: NightwatchPlanDTO = fake.selected_plan() as NightwatchPlanDTO;
        fake.plans_of_day.set([{ ...base, id: 7, name: 'Plan A' }, { ...base, id: 8, name: 'Plan B', isRetained: false }]);
        fixture.detectChanges();

        root().querySelectorAll<HTMLButtonElement>('button[data-action="select-plan"]')[1].click();

        expect(root().textContent).toContain('Plan A');
        expect(fake.actions.selectPlan).toHaveBeenCalledWith(8);
    });

    it('accessibilité : proposition sélectionnée annoncée, pas de liste contenant le bouton, étoile nommée', async (): Promise<void> => {
        await render();
        const base: NightwatchPlanDTO = fake.selected_plan() as NightwatchPlanDTO;
        fake.plans_of_day.set([{ ...base, id: 7, name: 'Plan A' }, { ...base, id: 8, name: 'Plan B', isRetained: false }]);
        fake.selected_plan.set({ ...base, id: 7, name: 'Plan A' });
        fixture.detectChanges();

        const buttons: HTMLButtonElement[] = Array.from(root().querySelectorAll<HTMLButtonElement>('button[data-action="select-plan"]'));
        expect(buttons.map((button: HTMLButtonElement): string | null => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
        expect(root().querySelector('[role="list"]')).toBeNull();
        expect(root().querySelector('mat-icon.retained')?.getAttribute('aria-label')).toBeTruthy();
    });

    it('créer / dupliquer / retenir restent possibles quand un autre tient la proposition affichée (can_write sans can_edit)', async (): Promise<void> => {
        await render();
        fake.can_write.set(true);
        fake.can_edit.set(false);
        fake.selected_plan.set({ ...(fake.selected_plan() as NightwatchPlanDTO), isRetained: false });
        fixture.detectChanges();

        expect(root().querySelector<HTMLButtonElement>('button[data-action="new-plan"]')?.disabled).toBe(false);
        await openMenu();
        expect(menuItem('duplicate')).not.toBeNull();
        expect(menuItem('retain')?.disabled).toBe(false);
    });

    it('jour passé : ni nouvelle proposition, ni duplication, ni retenue ; copie depuis un jour possible', async (): Promise<void> => {
        await render();
        fake.is_past_day.set(true);
        fake.selected_plan.set({ ...(fake.selected_plan() as NightwatchPlanDTO), isRetained: false });
        fixture.detectChanges();

        expect(root().querySelector<HTMLButtonElement>('button[data-action="new-plan"]')?.disabled).toBe(true);
        await openMenu();
        expect(menuItem('duplicate')?.disabled).toBe(true);
        expect(menuItem('retain')?.disabled).toBe(true);
        expect(menuItem('copy-from-day')?.disabled).toBe(false);
    });

    async function openMenu(kind: string = 'plan-menu'): Promise<void> {
        root().querySelector<HTMLButtonElement>(`button[data-action="${kind}"]`)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
    }

    function menuItem(action: string): HTMLButtonElement | null {
        return document.querySelector<HTMLButtonElement>(`.mat-mdc-menu-panel button[data-action="${action}"]`);
    }

    it('renomme la proposition affichée', async (): Promise<void> => {
        await render({ name: 'Nouveau', copy: false });
        await openMenu();

        menuItem('rename')?.click();

        expect(fake.actions.renamePlan).toHaveBeenCalledWith('Nouveau');
    });

    it('duplique la proposition affichée sous le nom saisi', async (): Promise<void> => {
        await render({ name: 'Copie', copy: false });
        await openMenu();

        menuItem('duplicate')?.click();

        expect(fake.actions.duplicatePlan).toHaveBeenCalledWith('Copie');
    });

    it('copie depuis le jour choisi (seulement le jour demandé)', async (): Promise<void> => {
        await render({ day: 9, name: '', parts: { budget: true, programs: true } } as unknown as boolean);
        await openMenu();

        menuItem('copy-from-day')?.click();

        expect(open.mock.calls[0][1].data).toEqual(expect.objectContaining({ askName: false, askParts: false }));
        expect(fake.actions.copyPlanFromDay).toHaveBeenCalledWith(9);
    });

    it('copie vers le jour choisi sous le nom saisi, jours futurs seulement', async (): Promise<void> => {
        await render({ day: 12, name: 'Copie', parts: { budget: true, programs: true } } as unknown as boolean);
        await openMenu();

        menuItem('copy-to-day')?.click();

        expect(open.mock.calls[0][1].data.days.every((day: number): boolean => day >= 10)).toBe(true);
        expect(fake.actions.copyPlanBetweenDays).toHaveBeenCalledWith(10, 12, 'Copie');
    });

    it('supprime après confirmation seulement', async (): Promise<void> => {
        await render(true);
        await openMenu();

        menuItem('delete')?.click();

        expect(open).toHaveBeenCalledTimes(1);
        expect(fake.actions.deletePlan).toHaveBeenCalledTimes(1);
    });

    it('ne supprime pas si la confirmation est refusée', async (): Promise<void> => {
        await render(false);
        await openMenu();

        menuItem('delete')?.click();

        expect(fake.actions.deletePlan).not.toHaveBeenCalled();
    });

    it('change de jour', async (): Promise<void> => {
        await render();

        root().querySelector<HTMLButtonElement>('button[data-action="next-day"]')?.click();

        expect(fake.actions.selectDay).toHaveBeenCalledWith(11);
    });

    it('crée une proposition sous le nom saisi', async (): Promise<void> => {
        await render({ name: 'Plan B', copy: false });

        root().querySelector<HTMLButtonElement>('button[data-action="new-plan"]')?.click();

        expect(fake.actions.createPlan).toHaveBeenCalledWith('Plan B');
    });

    it('désactive la création sans droit de modification', async (): Promise<void> => {
        await render();
        fake.can_write.set(false);
        fixture.detectChanges();

        expect(root().querySelector<HTMLButtonElement>('button[data-action="new-plan"]')?.disabled).toBe(true);
    });

    it('affiche l\'état d\'enregistrement', async (): Promise<void> => {
        await render();
        fake.save_state.set('saved');
        fixture.detectChanges();

        expect(root().querySelector('[data-field="save-state"]')?.textContent).toContain('Enregistré');
    });

    function text(element: Element | null | undefined): string {
        return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
    }

    it('scénarios en puces, étoile sur le retenu ; clic → selectSimulation', async (): Promise<void> => {
        await render();
        fake.simulations.set([simulation(1, 'J36', true), simulation(2, 'Plan B', false)]);
        fixture.detectChanges();

        const chips: HTMLButtonElement[] = Array.from(root().querySelectorAll<HTMLButtonElement>('button[data-action="select-simulation"]'));
        expect(chips.map((chip: HTMLButtonElement): string => text(chip).replace('star', '').trim())).toEqual(['J36', 'Plan B']);
        expect(chips[0].querySelector('mat-icon.retained')).not.toBeNull();
        expect(chips[1].querySelector('mat-icon.retained')).toBeNull();
        chips[1].click();
        chips[0].click();

        expect(fake.actions.selectSimulation).toHaveBeenCalledTimes(1);
        expect(fake.actions.selectSimulation).toHaveBeenCalledWith(2);
    });

    it('menu du scénario : « Retenir pour la ville » → retainSimulation ; désactivé s\'il l\'est déjà', async (): Promise<void> => {
        await render();
        fake.simulations.set([simulation(1, 'J36', false)]);
        fixture.detectChanges();
        await openMenu('simulation-menu');
        expect(menuItem('retain-simulation')?.disabled).toBe(false);
        menuItem('retain-simulation')?.click();
        expect(fake.actions.retainSimulation).toHaveBeenCalled();

        TestBed.resetTestingModule();
        await render();
        await openMenu('simulation-menu');
        expect(menuItem('retain-simulation')?.disabled).toBe(true);
    });

    it('supprimer le scénario retenu : entrée désactivée', async (): Promise<void> => {
        await render();
        await openMenu('simulation-menu');

        expect(menuItem('delete-simulation')?.disabled).toBe(true);
    });

    it('menu du scénario : renommer, changer le dernier jour, dupliquer', async (): Promise<void> => {
        await render({ name: 'Autre', last_day: 20 });

        await openMenu('simulation-menu');
        menuItem('rename-simulation')?.click();
        await openMenu('simulation-menu');
        menuItem('last-day')?.click();
        await openMenu('simulation-menu');
        menuItem('duplicate-simulation')?.click();

        expect(fake.actions.renameSimulation).toHaveBeenCalledWith('Autre');
        expect(fake.actions.setSimulationLastDay).toHaveBeenCalledWith(20);
        expect(fake.actions.duplicateSimulation).toHaveBeenCalledWith('Autre');
    });

    it('menu du scénario : supprimer après confirmation', async (): Promise<void> => {
        await render(true);
        fake.simulations.set([simulation(1, 'J36', false)]);
        fixture.detectChanges();

        await openMenu('simulation-menu');
        menuItem('delete-simulation')?.click();

        expect(fake.actions.deleteSimulation).toHaveBeenCalled();
    });

    it('« + Scénario » demande nom et dernier jour puis crée ; désactivé sans droit', async (): Promise<void> => {
        await render({ name: 'J36', last_day: 36 });

        root().querySelector<HTMLButtonElement>('button[data-action="new-simulation"]')?.click();
        expect(fake.actions.createSimulation).toHaveBeenCalledWith('J36', 36);

        fake.can_edit_simulations.set(false);
        fixture.detectChanges();
        expect(root().querySelector<HTMLButtonElement>('button[data-action="new-simulation"]')?.disabled).toBe(true);
    });

    it('raccourcir le dernier jour demande confirmation ; annuler ne change rien', async (): Promise<void> => {
        await render();
        open.mockReset();
        open.mockReturnValueOnce({ afterClosed: (): unknown => of({ name: null, last_day: 10 }) });
        open.mockReturnValueOnce({ afterClosed: (): unknown => of(false) });

        await openMenu('simulation-menu');
        menuItem('last-day')?.click();

        expect(open.mock.calls[1][0]).toBe(ConfirmDialogComponent);
        expect(fake.actions.setSimulationLastDay).not.toHaveBeenCalled();
    });

    it('raccourcir le dernier jour après confirmation → setSimulationLastDay', async (): Promise<void> => {
        await render();
        open.mockReset();
        open.mockReturnValueOnce({ afterClosed: (): unknown => of({ name: null, last_day: 10 }) });
        open.mockReturnValueOnce({ afterClosed: (): unknown => of(true) });

        await openMenu('simulation-menu');
        menuItem('last-day')?.click();

        expect(fake.actions.setSimulationLastDay).toHaveBeenCalledWith(10);
    });

    it('allonger le dernier jour : sans confirmation', async (): Promise<void> => {
        await render({ name: null, last_day: 15 });

        await openMenu('simulation-menu');
        menuItem('last-day')?.click();

        expect(open).toHaveBeenCalledTimes(1);
        expect(fake.actions.setSimulationLastDay).toHaveBeenCalledWith(15);
    });

    it('propositions du jour : étoile sur la retenue, menu « Retenir » → retainPlan', async (): Promise<void> => {
        await render();
        const base: NightwatchPlanDTO = fake.selected_plan() as NightwatchPlanDTO;
        fake.plans_of_day.set([{ ...base, id: 7, isRetained: false, isEffective: true }, { ...base, id: 8, isRetained: true, isEffective: false }]);
        fake.selected_plan.set({ ...base, id: 7, isRetained: false, isEffective: true });
        fixture.detectChanges();

        const chips: HTMLButtonElement[] = Array.from(root().querySelectorAll<HTMLButtonElement>('button[data-action="select-plan"]'));
        expect(chips[0].querySelector('mat-icon.retained')).toBeNull();
        expect(chips[1].querySelector('mat-icon.retained')).not.toBeNull();
        await openMenu();
        expect(menuItem('retain')?.disabled).toBe(false);
        menuItem('retain')?.click();
        expect(fake.actions.retainPlan).toHaveBeenCalled();
    });

    it('« Retenir » désactivé si la proposition affichée est déjà retenue', async (): Promise<void> => {
        await render();
        await openMenu();

        expect(menuItem('retain')?.disabled).toBe(true);
    });

    it('supprimer la proposition : désactivé quand c\'est la seule du jour', async (): Promise<void> => {
        await render();
        fake.can_delete_plan.set(false);
        fixture.detectChanges();
        await openMenu();

        expect(menuItem('delete')?.disabled).toBe(true);
    });

    it('sans scénario : bouton de création, pas de jour ni de proposition', async (): Promise<void> => {
        await render();
        fake.simulations.set([]);
        fake.selected_simulation_id.set(null);
        fake.plans_of_day.set([]);
        fake.selected_plan.set(null);
        fixture.detectChanges();

        expect(root().querySelector('button[data-action="new-simulation"]')).not.toBeNull();
        expect(root().querySelector('mho-day-selector')).toBeNull();
        expect(root().querySelector('button[data-action="new-plan"]')).toBeNull();
        expect(root().querySelector('button[data-action="select-plan"]')).toBeNull();
    });

    it('aucun libellé « effective » rendu', async (): Promise<void> => {
        await render();
        await openMenu();

        expect(root().textContent?.toLowerCase()).not.toContain('effective');
        expect(document.querySelector('.mat-mdc-menu-panel')?.textContent?.toLowerCase()).not.toContain('effective');
    });
});
