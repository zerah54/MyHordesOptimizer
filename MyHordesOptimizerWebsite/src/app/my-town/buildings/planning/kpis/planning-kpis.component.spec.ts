import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BuildingPlanContentDTO, emptyPlanContent } from '../plan.types';
import { DayEvaluation } from '../plan-evaluation.util';
import { PlanningStore } from '../planning.store';
import { createFakeStore, FAKE_REGULAR_CITIZENS, FakePlanningStore } from '../planning.store.fake';
import { PlanningKpisComponent } from './planning-kpis.component';

function finishingWall(): BuildingPlanContentDTO {
    return {
        ...emptyPlanContent(),
        programs: { banned: [{ buildingId: 1, kind: 'build', mode: 'finish', targetRemaining: 0 }], regular: [{ buildingId: 1, kind: 'build', mode: 'finish', targetRemaining: 0 }] }
    };
}

describe('PlanningKpisComponent', (): void => {
    let fake: FakePlanningStore;
    let fixture: ComponentFixture<PlanningKpisComponent>;

    async function render(content: BuildingPlanContentDTO = emptyPlanContent()): Promise<void> {
        fake = createFakeStore(content);
        await TestBed.configureTestingModule({
            imports: [PlanningKpisComponent],
            providers: [
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: PlanningStore, useValue: fake.store }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(PlanningKpisComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    function root(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    afterEach((): void => {
        vi.useRealTimers();
        document.querySelectorAll('[id^="plan-item-"]').forEach((element: Element): void => element.remove());
    });

    describe('jour passé', (): void => {
        it('montre l’attaque réelle et la défense de la nuit', async (): Promise<void> => {
            await render();
            fake.evaluation.set(null);
            fake.past_night.set({ attack: 412, defense: 455 });
            fixture.detectChanges();

            expect(root().querySelector('mho-past-attack')).not.toBeNull();
            expect(root().querySelector('[data-field="night-defense"]')?.textContent?.trim()).toBe('455');
        });

        it('montre un tiret sans gazette', async (): Promise<void> => {
            await render();
            fake.evaluation.set(null);
            fake.past_night.set({ attack: null, defense: null });
            fixture.detectChanges();

            expect(root().querySelector('[data-field="night-defense"]')?.textContent?.trim()).toBe('—');
        });

        it('montre la prévision lue à côté de l’attaque réelle', async (): Promise<void> => {
            await render();
            fake.evaluation.set(null);
            fake.past_night.set({ attack: 412, defense: 455 });
            fake.past_prediction.set({ attack: 398, kind: 'refined' });
            fixture.detectChanges();

            expect(root().querySelector('[data-field="prediction"]')?.textContent).toContain('398');
        });

        it('est absent un jour courant', async (): Promise<void> => {
            await render();
            fake.evaluation.set(null);
            fake.past_night.set(null);
            fixture.detectChanges();

            expect(root().querySelector('mho-past-attack')).toBeNull();
            expect(root().querySelector('.past-night')).toBeNull();
        });
    });

    it('affiche la défense projetée, la cible et le reste à couvrir', async (): Promise<void> => {
        await render();

        const defense: HTMLElement = root().querySelector<HTMLElement>('.kpi.defense') as HTMLElement;
        expect(defense.getAttribute('data-state')).toBe('gap');
        expect(defense.textContent).toContain('1000');
        expect(defense.textContent).toContain('1100');
        expect(defense.querySelector('.gap')?.textContent).toContain('100');
    });

    it('affiche l\'attaque du lendemain et l\'écart avec la défense de demain', async (): Promise<void> => {
        await render();
        const tomorrow: () => HTMLElement | null = (): HTMLElement | null => root().querySelector<HTMLElement>('.kpi.defense .tomorrow');
        expect(tomorrow()).toBeNull();

        fake.tomorrow.set({ refined: false, min: 900, max: 1300, gap: 150 });
        fixture.detectChanges();
        expect(tomorrow()?.getAttribute('data-state')).toBe('gap');
        expect(tomorrow()?.textContent).toContain('900');
        expect(tomorrow()?.textContent).toContain('1300');
        expect(tomorrow()?.textContent).toContain('150');

        fake.tomorrow.set({ refined: true, min: 1000, max: 1000, gap: -20 });
        fixture.detectChanges();
        expect(tomorrow()?.getAttribute('data-state')).toBe('surplus');
        expect(tomorrow()?.textContent).not.toContain('–');
        expect(tomorrow()?.textContent).toContain('20');
    });

    it('attaque théorique : signalée à côté de la valeur', async (): Promise<void> => {
        await render();
        const attack: () => string | undefined = (): string | undefined => root().querySelector('.kpi.defense [data-field="attack"]')?.textContent?.replace(/\s+/g, ' ').trim();
        expect(attack()).not.toContain('(théorique)');

        fake.evaluation.set({ ...fake.evaluation() as DayEvaluation, attack: 1464, attackTheoretical: true });
        fixture.detectChanges();

        expect(attack()).toContain('1464');
        expect(attack()).toContain('(théorique)');
    });

    it('récapitule les gains de défense du jour : chantiers, maisons, total, et le reste seulement s\'il compte', async (): Promise<void> => {
        await render();
        fake.evaluation.set({
            ...fake.evaluation() as DayEvaluation,
            defenseGains: { buildings: 330, repairs: 0, homes: 12, votes: 13, sources: 0, guardTower: 0, losses: 5, total: 350 }
        });
        fixture.detectChanges();

        const gain: (field: string) => string | undefined = (field: string): string | undefined => root().querySelector(`.kpi.defense [data-field="gain-${field}"]`)?.textContent?.replace(/\s+/g, ' ').trim();
        expect(gain('buildings')).toContain('+330');
        expect(gain('homes')).toContain('+12');
        expect(gain('votes')).toContain('+13');
        expect(gain('losses')).toContain('-5');
        expect(gain('total')).toContain('+350');
        expect(gain('repairs')).toBeUndefined();
        expect(gain('sources')).toBeUndefined();
        expect(gain('guard-tower')).toBeUndefined();
        expect(root().querySelector('[data-field="guard-tower"]')).toBeNull();
    });

    it('Tour des gardiens : gain prévu et compteur passages faits + prévus / plafond', async (): Promise<void> => {
        await render();
        fake.evaluation.set({
            ...fake.evaluation() as DayEvaluation,
            defenseGains: { buildings: 0, repairs: 0, homes: 0, votes: 0, sources: 0, guardTower: 25, losses: 0, total: 25 },
            guardTower: { done: 20, planned: 25, max: 150 }
        });
        fixture.detectChanges();

        expect(root().querySelector('.kpi.defense [data-field="gain-guard-tower"]')?.textContent).toContain('+25');
        expect(root().querySelector('.kpi.defense [data-field="guard-tower"]')?.textContent?.replace(/\s+/g, ' ')).toContain('45 / 150');
    });

    it('affiche les PA restants de chaque poche, négatifs en évidence', async (): Promise<void> => {
        await render({ ...emptyPlanContent(), basePa: 0, programs: { banned: [], regular: [{ buildingId: 1, kind: 'build', mode: 'finish', targetRemaining: 0 }] } });

        const regular: HTMLElement = root().querySelector<HTMLElement>('.kpi[data-pool="regular"]') as HTMLElement;
        expect(regular.querySelector('.negative')).not.toBeNull();
        expect(root().querySelector('.kpi[data-pool="banned"] .negative')).toBeNull();
    });

    it('affiche les bannis avant les non-bannis', async (): Promise<void> => {
        await render();

        const order: (string | null)[] = Array.from(root().querySelectorAll<HTMLElement>('.kpi.pool'))
            .map((kpi: HTMLElement): string | null => kpi.getAttribute('data-pool'));
        expect(order).toEqual(['banned', 'regular']);
    });

    it('sans poche des bannis affichée, un seul indicateur de budget, sans mention de poche', async (): Promise<void> => {
        await render();
        fake.citizens.set(FAKE_REGULAR_CITIZENS);
        fixture.detectChanges();

        expect(root().querySelector('.kpi[data-pool="banned"]')).toBeNull();
        const regular: HTMLElement = root().querySelector<HTMLElement>('.kpi[data-pool="regular"]') as HTMLElement;
        expect(regular.textContent).not.toMatch(/bannis/i);
        expect(regular.querySelector('.title')?.textContent).toContain('Budget');
    });

    it('rappelle le budget total de chaque poche à côté du reste', async (): Promise<void> => {
        await render();

        expect(root().querySelector('.kpi[data-pool="regular"] .sub')?.textContent).toMatch(/44/);
    });

    it('affiche les manques, sans lien vers un détail absent du tiroir', async (): Promise<void> => {
        await render(finishingWall());

        const missing: HTMLElement = root().querySelector<HTMLElement>('[data-action="missing"]') as HTMLElement;
        expect(missing.tagName).toBe('DIV');
        expect(missing.classList.contains('ko')).toBe(true);
        expect(missing.querySelector('.value.list')?.textContent).toMatch(/^1 /);
    });

    it('en mode réduit : la défense et ses gains seuls, et rien de cliquable hors sa modification', async (): Promise<void> => {
        await render(finishingWall());
        fixture.componentRef.setInput('flat', true);
        fixture.detectChanges();

        expect(root().querySelector('.kpis.flat .kpi.defense')).not.toBeNull();
        expect(root().querySelector('.kpis.flat [data-field="gain-total"]')).not.toBeNull();
        expect(root().querySelector('.kpi.pool')).toBeNull();
        expect(root().querySelector('[data-action="missing"]')).toBeNull();
        expect(root().querySelector('[data-action="alerts"]')).toBeNull();
        expect(Array.from(root().querySelectorAll('button')).map((button: HTMLButtonElement): string | null => button.getAttribute('data-action'))).toEqual(['edit-defense']);
    });

    it('les alertes listent les problèmes et amènent à la ligne concernée', async (): Promise<void> => {
        await render(finishingWall());
        const target: HTMLElement = document.createElement('div');
        target.id = 'plan-item-banned-0';
        target.scrollIntoView = vi.fn();
        document.body.appendChild(target);

        root().querySelector<HTMLButtonElement>('button[data-action="alerts"]')?.click();
        fixture.detectChanges();
        const items: HTMLButtonElement[] = Array.from(document.querySelectorAll<HTMLButtonElement>('.mat-mdc-menu-panel button[data-action="alert"]'));
        expect(items.length).toBeGreaterThan(0);
        items[0].click();

        expect(target.scrollIntoView).toHaveBeenCalled();
    });

    it('sans alerte, le bouton des alertes est désactivé', async (): Promise<void> => {
        await render();

        expect(root().querySelector<HTMLButtonElement>('button[data-action="alerts"]')?.disabled).toBe(true);
    });

    it('le mode réduit se porte sur le composant, pour garder le formulaire sur la même ligne que la défense', async (): Promise<void> => {
        await render();
        expect(root().classList.contains('flat')).toBe(false);

        fixture.componentRef.setInput('flat', true);
        root().querySelector<HTMLButtonElement>('button[data-action="edit-defense"]')?.click();
        fixture.detectChanges();

        expect(root().classList.contains('flat')).toBe(true);
        expect(root().querySelector(':scope > .defense-fields input[data-field="attack-override"]')).not.toBeNull();
    });

    it('l\'attaque et le débordement se modifient en ligne, après un court délai', async (): Promise<void> => {
        await render();
        root().querySelector<HTMLButtonElement>('button[data-action="edit-defense"]')?.click();
        fixture.detectChanges();
        await fixture.whenStable();
        vi.useFakeTimers();

        const attack: HTMLInputElement = root().querySelector<HTMLInputElement>('input[data-field="attack-override"]') as HTMLInputElement;
        attack.value = '1500';
        attack.dispatchEvent(new Event('input'));
        const overflow: HTMLInputElement = root().querySelector<HTMLInputElement>('input[data-field="overflow"]') as HTMLInputElement;
        overflow.value = '30';
        overflow.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(400);

        expect(fake.draft()?.attackOverride).toBe(1500);
        expect(fake.draft()?.allowedOverflow).toBe(30);

        attack.value = '';
        attack.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(400);
        expect(fake.draft()?.attackOverride).toBeNull();
    });

    it('lecture seule : pas de modification de l\'attaque', async (): Promise<void> => {
        await render();
        fake.can_edit.set(false);
        fixture.detectChanges();

        expect(root().querySelector('button[data-action="edit-defense"]')).toBeNull();
    });

    it('sans évaluation (jour passé), le bandeau est vide', async (): Promise<void> => {
        await render();
        fake.evaluation.set(null);
        fixture.detectChanges();

        expect(root().querySelector('.kpi')).toBeNull();
    });
});
