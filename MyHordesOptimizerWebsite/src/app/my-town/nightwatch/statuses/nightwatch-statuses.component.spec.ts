import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NightwatchStore } from '../nightwatch.store';
import { createFakeNightwatchStore, FakeNightwatchStore } from '../nightwatch.store.fake';
import { emptyNightwatchContent, NightwatchCitizenStateDTO, NightwatchStateDTO } from '../nightwatch.types';
import { NightwatchStatusesComponent } from './nightwatch-statuses.component';

describe('NightwatchStatusesComponent', (): void => {
    let fake: FakeNightwatchStore;
    let fixture: ComponentFixture<NightwatchStatusesComponent>;

    /**
     * Rend les statuts du veilleur 1.
     * @param {string[]} statuses Statuts prévus.
     * @param {string | null} job_uid Métier du veilleur (Apprivoiseur par défaut, nul = inconnu).
     */
    async function render(statuses: string[], job_uid: string | null = 'tamer'): Promise<void> {
        fake = createFakeNightwatchStore({ ...emptyNightwatchContent(), watchers: [{ userId: 1, statuses, items: {} }] });
        fake.state.update((state: NightwatchStateDTO | null): NightwatchStateDTO | null => state === null ? null : {
            ...state, citizens: state.citizens.map((citizen: NightwatchCitizenStateDTO): NightwatchCitizenStateDTO => (citizen.userId === 1 ? { ...citizen, jobUid: job_uid } : citizen))
        });
        await TestBed.configureTestingModule({
            imports: [NightwatchStatusesComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: NightwatchStore, useValue: fake.store }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(NightwatchStatusesComponent);
        fixture.componentRef.setInput('userId', 1);
        fixture.detectChanges();
        await fixture.whenStable();
    }

    /** Racine du composant. */
    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    /**
     * Bouton d'un choix du chien.
     * @param {string} value Valeur du choix (`none`, `dog`, `dogSteak`).
     * @returns {HTMLButtonElement | null} Bouton.
     */
    function dogButton(value: string): HTMLButtonElement | null {
        return root().querySelector<HTMLButtonElement>(`mat-button-toggle[data-dog="${value}"] button`);
    }

    afterEach((): void => {
        TestBed.resetTestingModule();
    });

    it('chien et chien avec steak : un choix exclusif hors des statuts', async (): Promise<void> => {
        await render(['dog']);

        const chips: string[] = Array.from(root().querySelectorAll('mho-compact-toggle[data-status]')).map((toggle: Element): string => toggle.getAttribute('data-status') ?? '');
        expect(chips).toEqual(['immune', 'terrorised', 'thirsty', 'dehydrated', 'drugged', 'addict', 'infected', 'drunk', 'hungover', 'wounded', 'healed', 'ghoul']);
        expect(dogButton('dog')?.getAttribute('aria-checked')).toBe('true');
        expect(dogButton('none')?.getAttribute('aria-checked')).toBe('false');
    });

    it('pas de choix du chien hors Apprivoiseur ; métier inconnu : choix affiché', async (): Promise<void> => {
        await render([], 'shield');
        expect(root().querySelector('.dog')).toBeNull();
        TestBed.resetTestingModule();

        await render([], null);
        expect(root().querySelector('.dog')).not.toBeNull();
    });

    it('Gardien seulement : bouclier en main par défaut, « Sanglé » → toggleStatus(strappedShield)', async (): Promise<void> => {
        await render([], 'shield');
        const held: HTMLButtonElement | null = root().querySelector<HTMLButtonElement>('mat-button-toggle[data-shield="held"] button');
        expect(held?.getAttribute('aria-checked')).toBe('true');

        root().querySelector<HTMLButtonElement>('mat-button-toggle[data-shield="strappedShield"] button')?.click();
        expect(fake.actions.toggleStatus).toHaveBeenCalledWith(1, 'strappedShield');
        TestBed.resetTestingModule();

        await render([], 'tamer');
        expect(root().querySelector('.shield')).toBeNull();
    });

    it('choisir « Chien avec steak » → toggleStatus(dogSteak) ; « Sans chien » retire le chien prévu', async (): Promise<void> => {
        await render(['dog']);

        dogButton('dogSteak')?.click();
        expect(fake.actions.toggleStatus).toHaveBeenCalledWith(1, 'dogSteak');
        dogButton('none')?.click();
        expect(fake.actions.toggleStatus).toHaveBeenLastCalledWith(1, 'dog');
    });

    it('statut reporté coché sans clé dans le plan ; marque de retrait décochée', async (): Promise<void> => {
        await render(['notDrunk']);
        fake.base_statuses.set(['drunk', 'wounded']);
        fixture.detectChanges();

        const selected: string[] = Array.from(root().querySelectorAll('mho-compact-toggle[data-status]'))
            .filter((toggle: Element): boolean => toggle.querySelector('button')?.getAttribute('aria-pressed') === 'true')
            .map((toggle: Element): string => toggle.getAttribute('data-status') ?? '');
        expect(selected).toEqual(['wounded']);
    });

    it('statuts en icônes, libellé au survol ; clic → toggleStatus', async (): Promise<void> => {
        await render([]);
        const drunk: HTMLButtonElement | null = root().querySelector<HTMLButtonElement>('mho-compact-toggle[data-status="drunk"] button');
        expect(drunk?.getAttribute('aria-label')).toBeTruthy();
        expect(drunk?.textContent?.trim()).toBe('');

        drunk?.click();

        expect(fake.actions.toggleStatus).toHaveBeenCalledWith(1, 'drunk');
    });
});
