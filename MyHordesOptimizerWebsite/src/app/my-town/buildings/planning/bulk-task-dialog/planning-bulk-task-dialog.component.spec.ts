import { ANIMATION_MODULE_TYPE, Signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';

import { NightwatchPlanService } from '../../../../_abstract_model/services/nightwatch-plan.service';
import { NightwatchPlanDTO } from '../../../nightwatch/nightwatch.types';
import { emptyPlanContent, PlanCitizenDTO, PlanTaskDTO, PlanTaskKind } from '../plan.types';
import { CitizenRef } from '../plan-evaluation.util';
import { PlanningStore } from '../planning.store';
import { createFakeStore, FAKE_CITIZENS, FakePlanningStore } from '../planning.store.fake';
import { PlanningBulkTaskDialogComponent, PlanningBulkTaskDialogData } from './planning-bulk-task-dialog.component';

/** Signaux du formulaire, pilotés par les tests. */
interface DialogInternals {
    kind: WritableSignal<PlanTaskKind>;
    action_key: WritableSignal<string | null>;
    upgrade_key: WritableSignal<string | null>;
    level: WritableSignal<number | null>;
    label: WritableSignal<string>;
    pa: WritableSignal<number | null>;
    uses: WritableSignal<number | null>;
}

describe('PlanningBulkTaskDialogComponent', (): void => {
    let fake: FakePlanningStore;
    let fixture: ComponentFixture<PlanningBulkTaskDialogComponent>;
    let close: ReturnType<typeof vi.fn>;
    const watch_plan: NightwatchPlanDTO = { day: 9, isEffective: true, content: { watchers: [{ userId: 1, statuses: [], items: { 10: 2, 11: 1 }, hasDiscourse: false }], manualStock: {} } } as unknown as NightwatchPlanDTO;
    const nightwatch: Pick<NightwatchPlanService, 'getPlans' | 'getReferential'> = {
        getPlans: vi.fn(() => of({ access: { isCitizen: true, canEdit: true }, plans: [watch_plan] })) as unknown as NightwatchPlanService['getPlans'],
        getReferential: vi.fn(() => of({ items: { 10: { usage: 'repair' }, 11: { usage: 'single' } } })) as unknown as NightwatchPlanService['getReferential']
    };

    /**
     * Ouvre la fenêtre pour des citoyens donnés.
     * @param {number[]} user_ids Citoyens visés.
     */
    async function render(user_ids: number[] = [1, 2], data: PlanningBulkTaskDialogData = { user_ids }): Promise<void> {
        fake = createFakeStore(emptyPlanContent());
        close = vi.fn();
        await TestBed.configureTestingModule({
            imports: [PlanningBulkTaskDialogComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: PlanningStore, useValue: fake.store },
                { provide: MatDialogRef, useValue: { close } },
                { provide: MAT_DIALOG_DATA, useValue: data },
                { provide: NightwatchPlanService, useValue: nightwatch }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(PlanningBulkTaskDialogComponent);
        fixture.detectChanges();
    }

    /**
     * Accès aux signaux du formulaire.
     * @returns {DialogInternals} Signaux.
     */
    function form(): DialogInternals {
        return fixture.componentInstance as unknown as DialogInternals;
    }

    /** Valide la fenêtre. */
    function confirm(): void {
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[data-action="bulk-confirm"]')?.click();
    }

    /**
     * Consignes d'un citoyen dans la copie de travail.
     * @param {number} user_id Citoyen.
     * @returns {PlanTaskDTO[]} Consignes.
     */
    function tasksOf(user_id: number): PlanTaskDTO[] {
        return fake.draft()?.citizens.find((entry: PlanCitizenDTO): boolean => entry.userId === user_id)?.tasks ?? [];
    }

    /**
     * Ouvre la liste des niveaux visés.
     * @param {string} field Liste : niveaux d'amélioration ou de maison.
     * @returns {string[]} Libellés des niveaux, espaces normalisées.
     */
    function levelOptions(field: string = 'task-upgrade-level'): string[] {
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`mat-select[data-field="${field}"] .mat-mdc-select-trigger`)?.click();
        fixture.detectChanges();
        return Array.from(document.querySelectorAll<HTMLElement>('mat-option'))
            .map((option: HTMLElement): string => (option.textContent ?? '').replace(/\s+/g, ' ').trim());
    }

    it('amélioration : PA de chaque niveau collés à leurs parenthèses', async (): Promise<void> => {
        await render();
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('kitchenLevel');

        const [next, ...options]: string[] = levelOptions();
        expect(next).toBe('Niveau suivant de chacun');
        expect(options.length).toBeGreaterThan(0);
        options.forEach((option: string): void => expect(option).toMatch(/^niv\. \d+ \(\d+\)$/));
    });

    it('maison en chaos : PA de chaque niveau collés à leurs parenthèses', async (): Promise<void> => {
        await render();
        fake.unlimited_home_levels.set(true);
        form().kind.set('home');

        const [next, ...options]: string[] = levelOptions('task-home-level');
        expect(next).toBe('Niveau suivant de chacun');
        expect(options.length).toBeGreaterThan(0);
        options.forEach((option: string): void => expect(option).toMatch(/\S \(\d+\)$/));
    });

    it('annonce le nombre de citoyens visés', async (): Promise<void> => {
        await render();

        expect((fixture.nativeElement as HTMLElement).textContent).toContain('2');
    });

    it('action de chantier : PA selon le métier de chaque citoyen', async (): Promise<void> => {
        await render();
        form().kind.set('action');
        form().action_key.set('home_scavenge');
        confirm();

        expect(tasksOf(1).map((task: PlanTaskDTO): string => `${task.ref}:${task.pa}`)).toEqual(['home_scavenge:3']);
        expect(tasksOf(2).map((task: PlanTaskDTO): string => `${task.ref}:${task.pa}`)).toEqual(['home_scavenge:2']);
        expect(close).toHaveBeenCalledWith(2);
    });

    it('amélioration : niveau visé et PA du référentiel', async (): Promise<void> => {
        await render([3]);
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('kitchenLevel');
        form().level.set(2);
        confirm();

        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'homeUpgrade', ref: 'kitchenLevel', level: 2, pa: 9 }));
    });

    it('amélioration sans niveau choisi : niveau suivant de chacun, comme en ligne', async (): Promise<void> => {
        await render([3]);
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('kitchenLevel');
        confirm();

        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'homeUpgrade', ref: 'kitchenLevel', level: 1, pa: 6 }));
    });

    it('amélioration à un seul niveau : pas de choix du niveau', async (): Promise<void> => {
        await render([3]);
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('hasLock');
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-field="task-upgrade-level"]')).toBeNull();
        confirm();
        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'homeUpgrade', ref: 'hasLock', level: 1, pa: 6 }));
    });

    it('amélioration : seuls les citoyens qui ont une habitation la reçoivent, comme en ligne', async (): Promise<void> => {
        await render([1, 3]);
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('hasLock');
        confirm();

        expect(tasksOf(1)).toEqual([]);
        expect(tasksOf(3).length).toBe(1);
    });

    it('action : nombre d\'utilisations choisi, borné aux possibilités de chacun', async (): Promise<void> => {
        await render();
        form().kind.set('action');
        form().action_key.set('home_scavenge');
        form().uses.set(2);
        confirm();

        expect(tasksOf(1)[0]).toEqual(expect.objectContaining({ ref: 'home_scavenge', count: 2, pa: 2 }));
        expect(tasksOf(2)[0]).toEqual(expect.objectContaining({ ref: 'home_scavenge', pa: 2 }));
        expect(tasksOf(2)[0].count).toBeUndefined();
    });

    it('Fouiller les déchets : seuls les bannis le reçoivent hors chaos', async (): Promise<void> => {
        await render([1, 2]);
        form().kind.set('action');
        form().action_key.set('trash');
        confirm();

        expect(tasksOf(1)).toEqual([]);
        expect(tasksOf(2)[0]).toEqual(expect.objectContaining({ ref: 'trash' }));
        expect(close).toHaveBeenCalledWith(1);
    });

    it('Fouiller les déchets : proposé seulement si un citoyen visé est banni, ou en chaos', async (): Promise<void> => {
        await render([1]);
        const keys = (): string[] => (fixture.componentInstance as unknown as { action_options: () => { key: string }[] }).action_options()
            .map((action: { key: string }): string => action.key);
        expect(keys()).not.toContain('trash');

        fake.chaos_forced.set(true);
        expect(keys()).toContain('trash');
    });

    it('PA saisis : imposés à tous, quel que soit le type', async (): Promise<void> => {
        await render();
        form().kind.set('action');
        form().action_key.set('home_scavenge');
        form().pa.set(5);
        confirm();

        expect(tasksOf(1)[0].pa).toBe(5);
        expect(tasksOf(2)[0].pa).toBe(5);
    });

    it('amélioration déjà atteinte par un citoyen : il ne la reçoit pas', async (): Promise<void> => {
        await render([1, 3]);
        fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef =>
            (citizen.userId === 1 ? { ...citizen, homeLevel: 1, upgradeLevels: new Map<string, number>([['kitchenLevel', 2]]) } : citizen)));
        form().kind.set('homeUpgrade');
        form().upgrade_key.set('kitchenLevel');
        form().level.set(2);
        confirm();

        expect(tasksOf(1)).toEqual([]);
        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'homeUpgrade', ref: 'kitchenLevel', level: 2, pa: 9 }));
    });

    it('maison hors chaos : niveau suivant de chacun, rien sans niveau connu', async (): Promise<void> => {
        await render([1, 3]);
        form().kind.set('home');
        confirm();

        expect(tasksOf(1)).toEqual([]);
        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'home', level: 2, pa: 4 }));
        expect(close).toHaveBeenCalledWith(1);
    });

    it('maison hors chaos : seul le niveau suivant de chacun est proposé', async (): Promise<void> => {
        await render();
        form().kind.set('home');

        expect(levelOptions('task-home-level')).toEqual(['Niveau suivant de chacun']);
    });

    it('maison en chaos sans niveau choisi : niveau suivant de chacun', async (): Promise<void> => {
        await render([3]);
        fake.unlimited_home_levels.set(true);
        form().kind.set('home');
        confirm();

        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'home', level: 2, pa: 4 }));
    });

    it('« Travaux personnels » grisé si aucun citoyen visé n’a d’habitation', async (): Promise<void> => {
        await render([1]);
        fixture.detectChanges();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('mat-select[data-field="task-kind"] .mat-mdc-select-trigger')?.click();
        fixture.detectChanges();

        const disabled: string[] = Array.from(document.querySelectorAll<HTMLElement>('mat-option[aria-disabled="true"]'))
            .map((option: HTMLElement): string => (option.textContent ?? '').trim());
        expect(disabled).toContain('Travaux personnels');
    });

    it('maison en chaos : niveau visé, PA de chaque niveau manquant', async (): Promise<void> => {
        await render([1, 3]);
        fake.unlimited_home_levels.set(true);
        fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef => (citizen.userId === 3 ? { ...citizen, homeLevel: 0 } : citizen)));
        form().kind.set('home');
        form().level.set(2);
        confirm();

        expect(tasksOf(1)[0]).toEqual(expect.objectContaining({ kind: 'home', level: 2, pa: 4 }));
        expect(tasksOf(3)[0]).toEqual(expect.objectContaining({ kind: 'home', level: 2, pa: 6 }));
    });

    it('consigne libre : libellé et PA saisis ; libellé vide = validation impossible', async (): Promise<void> => {
        await render();
        form().kind.set('free');
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[data-action="bulk-confirm"]')?.disabled).toBe(true);

        form().label.set('Puits');
        form().pa.set(2);
        confirm();

        expect(tasksOf(1)[0]).toEqual(expect.objectContaining({ kind: 'free', label: 'Puits', pa: 2 }));
    });

    it('sans droit d\'écriture : validation impossible', async (): Promise<void> => {
        await render();
        fake.can_edit.set(false);
        form().kind.set('free');
        form().label.set('Puits');
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[data-action="bulk-confirm"]')?.disabled).toBe(true);
    });

    describe('mode poche', (): void => {
        it('action : se ferme sur la tâche décrite, sans écrire dans le contenu', async (): Promise<void> => {
            await render([], { pool: 'regular' });
            const before: string = JSON.stringify(fake.draft());
            const key: string | null = form().action_key();
            confirm();

            expect(close).toHaveBeenCalledWith(expect.objectContaining({ kind: 'action', ref: key, count: null }));
            expect(JSON.stringify(fake.draft())).toBe(before);
        });

        it('modification : titre et bouton « Modifier »', async (): Promise<void> => {
            await render([], { pool: 'regular', task: { kind: 'free', label: 'Puits', pa: 3 } });
            const root: HTMLElement = fixture.nativeElement as HTMLElement;

            expect(root.querySelector('h2')?.textContent).toContain('Modifier');
            expect(root.querySelector('button[data-action="bulk-confirm"]')?.textContent).toContain('Modifier');
        });

        it('citoyens visés : ceux de la poche', async (): Promise<void> => {
            await render([], { pool: 'banned' });

            expect((fixture.nativeElement as HTMLElement).querySelector('.target strong')?.textContent?.trim()).toBe('1');
        });

        it('préremplit le formulaire depuis la tâche', async (): Promise<void> => {
            await render([], { pool: 'regular', task: { kind: 'free', label: 'Puits', pa: 3 } });

            expect(form().kind()).toBe('free');
            expect(form().label()).toBe('Puits');
            expect(form().pa()).toBe(3);
        });

        it('travaux personnels : interdits si aucun citoyen de la poche n\'est héros (métier inconnu = permis)', async (): Promise<void> => {
            await render([], { pool: 'regular' });
            const internals: { upgrade_allowed: Signal<boolean> } = fixture.componentInstance as unknown as { upgrade_allowed: Signal<boolean> };
            fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef => ({ ...citizen, homeLevel: 1, heroic: false })));
            expect(internals.upgrade_allowed()).toBe(false);

            fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef => ({ ...citizen, homeLevel: 1, heroic: citizen.userId === 3 ? undefined : false })));
            expect(internals.upgrade_allowed()).toBe(true);
        });

        it('travaux personnels : débloqués par une habitation globale de la poche', async (): Promise<void> => {
            await render([], { pool: 'regular' });
            const internals: { upgrade_allowed: Signal<boolean> } = fixture.componentInstance as unknown as { upgrade_allowed: Signal<boolean> };
            fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef => ({ ...citizen, homeLevel: 0 })));
            expect(internals.upgrade_allowed()).toBe(false);

            fake.draft.set({ ...emptyPlanContent(), programs: { banned: [], regular: [{ kind: 'task', task: { id: 'h', kind: 'home', level: null, pa: 0 } }] } });
            expect(internals.upgrade_allowed()).toBe(true);
        });

        it('travaux personnels en modification : seule une habitation globale placée avant la consigne les débloque, comme pour le gel', async (): Promise<void> => {
            const rest: PlanTaskDTO = { id: 'r', kind: 'homeUpgrade', ref: 'restLevel', level: null, pa: 0 };
            const house: PlanTaskDTO = { id: 'h', kind: 'home', level: null, pa: 0 };
            await render([], { pool: 'regular', task: rest });
            const internals: { upgrade_allowed: Signal<boolean> } = fixture.componentInstance as unknown as { upgrade_allowed: Signal<boolean> };
            fake.citizens.set(FAKE_CITIZENS.map((citizen: CitizenRef): CitizenRef => ({ ...citizen, homeLevel: 0 })));

            fake.draft.set({ ...emptyPlanContent(), programs: { banned: [], regular: [{ kind: 'task', task: rest }, { kind: 'task', task: house }] } });
            expect(internals.upgrade_allowed()).toBe(false);

            fake.draft.set({ ...emptyPlanContent(), programs: { banned: [], regular: [{ kind: 'task', task: house }, { kind: 'task', task: rest }] } });
            expect(internals.upgrade_allowed()).toBe(true);
        });

        it('habitation : niveau nul = chacun', async (): Promise<void> => {
            await render([], { pool: 'regular' });
            form().kind.set('home');
            confirm();

            expect(close).toHaveBeenCalledWith(expect.objectContaining({ kind: 'home', level: null }));
        });

        it('consigne libre : PA imposés repris ; pas de champ PA pour les autres types', async (): Promise<void> => {
            await render([], { pool: 'regular' });
            expect((fixture.nativeElement as HTMLElement).querySelector('[data-field="task-pa"]')).toBeNull();
            form().kind.set('free');
            form().label.set('Puits');
            form().pa.set(4);
            confirm();

            expect(close).toHaveBeenCalledWith(expect.objectContaining({ kind: 'free', label: 'Puits', pa: 4 }));
        });

        describe('réparer des objets', (): void => {
            /** Signaux propres à la réparation. */
            interface RepairInternals {
                repair_count: WritableSignal<number | null>;
                repair_kit: WritableSignal<'red' | 'green'>;
                repair_saw: WritableSignal<boolean>;
                fillRepair: (source: 'bank' | 'bags' | 'nightwatch') => void;
            }

            /**
             * Accès aux signaux de réparation.
             * @returns {RepairInternals} Signaux.
             */
            function repair(): RepairInternals {
                return fixture.componentInstance as unknown as RepairInternals;
            }

            it('se ferme sur la consigne décrite (nombre, kit, scie)', async (): Promise<void> => {
                await render([], { pool: 'regular' });
                form().kind.set('repair');
                repair().repair_count.set(5);
                repair().repair_kit.set('green');
                confirm();

                expect(close).toHaveBeenCalledWith({ kind: 'repair', count: 5, kit: 'green', saw: true, pa: 0 });
            });

            it('nombre nul : validation impossible', async (): Promise<void> => {
                await render([], { pool: 'regular' });
                form().kind.set('repair');
                fixture.detectChanges();

                expect((fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button[data-action="bulk-confirm"]')?.disabled).toBe(true);
            });

            it('modification : préremplit nombre, kit et scie', async (): Promise<void> => {
                await render([], { pool: 'regular', task: { kind: 'repair', count: 3, kit: 'green', saw: false, pa: 0 } });

                expect(form().kind()).toBe('repair');
                expect(repair().repair_count()).toBe(3);
                expect(repair().repair_kit()).toBe('green');
                expect(repair().repair_saw()).toBe(false);
            });

            it('pré-remplissage : banque, banque + sacs, veille d hier', async (): Promise<void> => {
                await render([], { pool: 'regular' });
                fake.broken_items.set({ bank: 4, bags: 2 });
                form().kind.set('repair');
                fixture.detectChanges();

                repair().fillRepair('bank');
                expect(repair().repair_count()).toBe(4);
                repair().fillRepair('bags');
                expect(repair().repair_count()).toBe(6);
                repair().fillRepair('nightwatch');
                expect(repair().repair_count()).toBe(2);
            });

            it('hors mode poche : non proposée', async (): Promise<void> => {
                await render();

                expect(levelOptions('task-kind').some((label: string): boolean => label.includes('Réparer'))).toBe(false);
            });
        });
    });
});
