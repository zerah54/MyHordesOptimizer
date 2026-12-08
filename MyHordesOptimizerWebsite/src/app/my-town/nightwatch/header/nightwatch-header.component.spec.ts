import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';
import type { Mock } from 'vitest';

import { ConfirmDialogComponent } from '../../../_shared/confirm-dialog/confirm-dialog.component';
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

    async function render(dialog_result: NightwatchSimulationDialogResult | boolean | undefined = undefined): Promise<void> {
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

    it('plus de puces de propositions ni de bouton « Proposition »', async (): Promise<void> => {
        await render();
        const base: NightwatchPlanDTO = fake.selected_plan() as NightwatchPlanDTO;
        fake.plans_of_day.set([{ ...base, id: 7, name: 'Plan A' }, { ...base, id: 8, name: 'Plan B', isRetained: false }]);
        fixture.detectChanges();

        expect(root().querySelector('button[data-action="select-plan"]')).toBeNull();
        expect(root().querySelector('button[data-action="new-plan"]')).toBeNull();
        expect(root().querySelector('button[data-action="plan-menu"]')).toBeNull();
        expect(root().textContent).not.toContain('Plan A');
    });

    it('menu du jour : seulement « Copier depuis le jour… »', async (): Promise<void> => {
        await render();
        await openMenu('day-menu');

        const actions: string[] = Array.from(document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[data-action]'))
            .map((button: HTMLButtonElement): string => button.getAttribute('data-action') ?? '');
        expect(actions).toEqual(['copy-from-day']);
    });

    it('menu du jour : absent sans droit d’écriture, copie désactivée sous la main d’un autre', async (): Promise<void> => {
        await render();
        fake.can_write.set(false);
        fixture.detectChanges();
        expect(root().querySelector('button[data-action="day-menu"]')).toBeNull();

        fake.can_write.set(true);
        fake.can_edit.set(false);
        fixture.detectChanges();
        await openMenu('day-menu');
        expect(menuItem('copy-from-day')?.disabled).toBe(true);
    });

    it('menu du jour : absent sans proposition sélectionnée', async (): Promise<void> => {
        await render();
        fake.selected_plan.set(null);
        fixture.detectChanges();

        expect(root().querySelector('button[data-action="day-menu"]')).toBeNull();
    });

    async function openMenu(kind: string = 'day-menu'): Promise<void> {
        root().querySelector<HTMLButtonElement>(`button[data-action="${kind}"]`)?.click();
        fixture.detectChanges();
        await fixture.whenStable();
    }

    function menuItem(action: string): HTMLButtonElement | null {
        return document.querySelector<HTMLButtonElement>(`.mat-mdc-menu-panel button[data-action="${action}"]`);
    }

    it('copie depuis le jour choisi (seulement le jour demandé)', async (): Promise<void> => {
        await render({ day: 9, name: '', parts: { budget: true, programs: true } } as unknown as boolean);
        await openMenu();

        menuItem('copy-from-day')?.click();

        expect(open.mock.calls[0][1].data).toEqual(expect.objectContaining({ askName: false, askParts: false }));
        expect(fake.actions.copyPlanFromDay).toHaveBeenCalledWith(9);
    });

    it('change de jour', async (): Promise<void> => {
        await render();

        root().querySelector<HTMLButtonElement>('button[data-action="next-day"]')?.click();

        expect(fake.actions.selectDay).toHaveBeenCalledWith(11);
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

    it('sans scénario : bouton de création, pas de jour ni de proposition', async (): Promise<void> => {
        await render();
        fake.simulations.set([]);
        fake.selected_simulation_id.set(null);
        fake.plans_of_day.set([]);
        fake.selected_plan.set(null);
        fixture.detectChanges();

        expect(root().querySelector('button[data-action="new-simulation"]')).not.toBeNull();
        expect(root().querySelector('mho-day-selector')).toBeNull();
        expect(root().querySelector('button[data-action="day-menu"]')).toBeNull();
    });

    it('aucun libellé « effective » rendu', async (): Promise<void> => {
        await render();
        await openMenu();

        expect(root().textContent?.toLowerCase()).not.toContain('effective');
        expect(document.querySelector('.mat-mdc-menu-panel')?.textContent?.toLowerCase()).not.toContain('effective');
    });
});
