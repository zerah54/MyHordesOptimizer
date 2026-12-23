import { ANIMATION_MODULE_TYPE, CUSTOM_ELEMENTS_SCHEMA, signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatTooltip } from '@angular/material/tooltip';
import { By } from '@angular/platform-browser';
import type { Mock } from 'vitest';

import { DaySelectorComponent } from '../../../_shared/day-selector/day-selector.component';
import { fakeContent, fakeNight } from '../campings.fake';
import { CampingsStore } from '../campings.store';
import { CampingNightDTO, CampingPlanContentDTO } from '../campings.types';
import { CampingsScenariosComponent } from '../scenarios/campings-scenarios.component';
import { CampingsHeaderComponent } from './campings-header.component';

describe('CampingsHeaderComponent', (): void => {
    let fixture: ComponentFixture<CampingsHeaderComponent>;
    let content: WritableSignal<CampingPlanContentDTO>;
    let night: WritableSignal<CampingNightDTO | null>;
    let can_edit: WritableSignal<boolean>;
    let updateSettings: Mock;

    beforeEach(async (): Promise<void> => {
        content = signal<CampingPlanContentDTO>(fakeContent());
        night = signal<CampingNightDTO | null>(fakeNight(10, []));
        can_edit = signal(true);
        updateSettings = vi.fn();
        await TestBed.configureTestingModule({
            imports: [CampingsHeaderComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: MatDialog, useValue: {} },
                {
                    provide: CampingsStore, useValue: {
                        content, night, can_edit, updateSettings, days: signal([10]), selected_day: signal(10), town_day: signal(10), night_number: signal(1),
                        saving: signal(false), busy: signal(false), unplaced_citizens: signal([]), free_places: signal(0)
                    }
                }
            ]
        }).overrideComponent(CampingsHeaderComponent, {
            remove: { imports: [CampingsScenariosComponent, DaySelectorComponent] },
            add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] }
        }).compileComponents();
        fixture = TestBed.createComponent(CampingsHeaderComponent);
        fixture.detectChanges();
    });

    function find<T extends HTMLElement = HTMLElement>(selector: string): T | null {
        return (<HTMLElement>fixture.nativeElement).querySelector<T>(selector);
    }

    function devastated(): { checked: boolean; disabled: boolean } {
        fixture.detectChanges();
        const input: HTMLInputElement | null = find<HTMLInputElement>('[data-field="devastated"] input');
        return { checked: input?.checked === true, disabled: input?.disabled === true };
    }

    it('une dévastation à venir se prévoit', (): void => {
        expect(devastated()).toEqual({ checked: false, disabled: false });
        find('[data-field="devastated"] input')?.click();
        expect(updateSettings).toHaveBeenCalledWith({ devastated: true });

        content.set({ ...fakeContent(), devastated: true });
        expect(devastated()).toEqual({ checked: true, disabled: false });
    });

    it('la dévastation réelle prime sur le plan et ne se modifie pas', (): void => {
        content.set({ ...fakeContent(), devastated: false });
        night.set(fakeNight(10, [], { devastated: true, isTownDevastated: true }));
        expect(devastated()).toEqual({ checked: true, disabled: true });

        night.set(null);
        expect(devastated()).toEqual({ checked: false, disabled: true });
    });

    it('une nuit passée affiche la dévastation retenue par le calcul', (): void => {
        can_edit.set(false);
        content.set({ ...fakeContent(), devastated: true });
        expect(devastated()).toEqual({ checked: false, disabled: true });
    });

    it('les objets posés sur la carte comptent dans ceux de la ville', (): void => {
        night.set(fakeNight(10, [], { defenseObjects: { planned: 4, bags: 1, chests: 0, bank: 1, map: 2 } }));
        fixture.detectChanges();
        expect(find('[data-field="defense-objects"] small')?.textContent).toBe('/ 4');
        expect(fixture.debugElement.query(By.css('[data-field="defense-objects"]')).injector.get(MatTooltip).message)
            .toBe('Prévus / disponibles : sacs 1, coffres 0, banque 1, carte 2');
        expect(find('[data-field="defense-objects"]')?.classList.contains('negative')).toBe(false);

        night.set(fakeNight(10, [], { defenseObjects: { planned: 5, bags: 1, chests: 0, bank: 1, map: 2 } }));
        fixture.detectChanges();
        expect(find('[data-field="defense-objects"]')?.classList.contains('negative')).toBe(true);
    });
});
