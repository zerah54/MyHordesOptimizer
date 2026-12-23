import { ANIMATION_MODULE_TYPE, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Observable, of } from 'rxjs';
import type { Mock } from 'vitest';

import { fakeSimulation } from '../campings.fake';
import { CampingsStore } from '../campings.store';
import { CampingSimulationDTO } from '../campings.types';
import { CampingsScenariosComponent } from './campings-scenarios.component';

describe('CampingsScenariosComponent', (): void => {
    let fixture: ComponentFixture<CampingsScenariosComponent>;
    let selected_simulation_id: WritableSignal<number | null>;
    let can_edit_simulations: WritableSignal<boolean>;
    let saving: WritableSignal<boolean>;
    let actions: Record<'selectSimulation' | 'createSimulation' | 'renameSimulation' | 'duplicateSimulation' | 'retainSimulation' | 'deleteSimulation', Mock>;
    let open_dialog: Mock;
    let dialog_result: unknown;

    beforeEach(async (): Promise<void> => {
        selected_simulation_id = signal<number | null>(2);
        can_edit_simulations = signal(true);
        saving = signal(false);
        actions = {
            selectSimulation: vi.fn(), createSimulation: vi.fn(), renameSimulation: vi.fn(), duplicateSimulation: vi.fn(), retainSimulation: vi.fn(), deleteSimulation: vi.fn()
        };
        dialog_result = undefined;
        open_dialog = vi.fn((): object => ({ afterClosed: (): Observable<unknown> => of(dialog_result) }));
        await TestBed.configureTestingModule({
            imports: [CampingsScenariosComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                {
                    provide: CampingsStore, useValue: {
                        ...actions, selected_simulation_id, can_edit_simulations, saving, busy: signal(false), nextSimulationName: (): string => 'Scénario 3',
                        simulations: signal<readonly CampingSimulationDTO[]>([fakeSimulation(1, 'Nord', true), fakeSimulation(2, 'Sud')])
                    }
                },
                { provide: MatDialog, useValue: { open: open_dialog } }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(CampingsScenariosComponent);
        fixture.detectChanges();
    });

    function find<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = <HTMLElement>fixture.nativeElement): T | null {
        return root.querySelector<T>(selector);
    }

    async function choose(action: string): Promise<void> {
        find('[data-action="simulation-menu"]')?.click();
        fixture.detectChanges();
        await fixture.whenStable();
        find(`[data-action="${action}"]`, document)?.click();
        await fixture.whenStable();
    }

    it('une puce par scénario, étoile sur celui retenu, menu sur celui affiché', (): void => {
        const chips: HTMLElement[] = Array.from((<HTMLElement>fixture.nativeElement).querySelectorAll<HTMLElement>('.chip'));
        expect(chips.map((chip: HTMLElement): boolean => chip.classList.contains('selected'))).toEqual([false, true]);
        expect(chips.map((chip: HTMLElement): boolean => find('.retained', chip) !== null)).toEqual([true, false]);
        expect(chips.map((chip: HTMLElement): boolean => find('[data-action="simulation-menu"]', chip) !== null)).toEqual([false, true]);
        find('[data-action="select-simulation"]', chips[0])?.click();
        expect(actions.selectSimulation).toHaveBeenCalledWith(1);
    });

    it('crée, renomme et copie sous le nom saisi ; une boîte annulée ne fait rien', async (): Promise<void> => {
        find('[data-action="new-simulation"]')?.click();
        expect(open_dialog.mock.lastCall?.[1]).toMatchObject({ data: { name: 'Scénario 3', last_day: null } });
        expect(actions.createSimulation).not.toHaveBeenCalled();

        dialog_result = { name: 'Est', last_day: null };
        find('[data-action="new-simulation"]')?.click();
        expect(actions.createSimulation).toHaveBeenCalledWith('Est');
        await choose('rename-simulation');
        expect(open_dialog.mock.lastCall?.[1]).toMatchObject({ data: { name: 'Sud' } });
        expect(actions.renameSimulation).toHaveBeenCalledWith('Est');
        await choose('duplicate-simulation');
        expect(open_dialog.mock.lastCall?.[1]).toMatchObject({ data: { name: 'Sud (copie)' } });
        expect(actions.duplicateSimulation).toHaveBeenCalledWith('Est');
    });

    it('retient, et supprime après confirmation', async (): Promise<void> => {
        await choose('retain-simulation');
        expect(actions.retainSimulation).toHaveBeenCalledTimes(1);
        dialog_result = true;
        await choose('delete-simulation');
        expect(actions.deleteSimulation).toHaveBeenCalledTimes(1);
    });

    it('celui retenu ne se supprime pas ; rien ne se modifie pendant un enregistrement', async (): Promise<void> => {
        selected_simulation_id.set(1);
        fixture.detectChanges();
        dialog_result = true;
        await choose('delete-simulation');
        expect(find<HTMLButtonElement>('[data-action="delete-simulation"]', document)?.disabled).toBe(true);
        expect(find<HTMLButtonElement>('[data-action="retain-simulation"]', document)?.disabled).toBe(true);
        expect(actions.deleteSimulation).not.toHaveBeenCalled();
        saving.set(true);
        fixture.detectChanges();
        expect(find<HTMLButtonElement>('[data-action="new-simulation"]')?.disabled).toBe(true);
    });

    it('sans droit d’écriture, ne montre que le choix du scénario', (): void => {
        can_edit_simulations.set(false);
        fixture.detectChanges();
        expect((<HTMLElement>fixture.nativeElement).querySelectorAll('.chip')).toHaveLength(2);
        expect(find('[data-action="simulation-menu"]')).toBeNull();
        expect(find('[data-action="new-simulation"]')).toBeNull();
    });
});
