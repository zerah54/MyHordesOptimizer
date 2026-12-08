import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DayAttack } from '../../_abstract_model/services/planning-data.service';
import { PastAttackComponent } from './past-attack.component';

describe('PastAttackComponent', (): void => {
    let fixture: ComponentFixture<PastAttackComponent>;

    async function render(real: number | null, prediction: DayAttack | null): Promise<void> {
        await TestBed.configureTestingModule({ imports: [PastAttackComponent] }).compileComponents();
        fixture = TestBed.createComponent(PastAttackComponent);
        fixture.componentRef.setInput('real', real);
        fixture.componentRef.setInput('prediction', prediction);
        fixture.detectChanges();
    }

    function field(name: string): string | null {
        const element: Element | null = (fixture.nativeElement as HTMLElement).querySelector(`[data-field="${name}"]`);
        return element === null ? null : (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    }

    it('affiche réel et prévision affinée avec écart positif', async (): Promise<void> => {
        await render(412, { attack: 398, kind: 'refined' });

        expect(field('real-attack')).toBe('412');
        expect(field('prediction')).toBe('affinée 398 (+14)');
    });

    it('affiche un écart négatif', async (): Promise<void> => {
        await render(300, { attack: 320, kind: 'theoretical' });

        expect(field('prediction')).toBe('théorique 320 (-20)');
    });

    it('sans réel : tiret et pas d\'écart', async (): Promise<void> => {
        await render(null, { attack: 350, kind: 'estimated' });

        expect(field('real-attack')).toBe('—');
        expect(field('prediction')).toBe('estimée 350');
    });

    it('sans prévision exploitable : pas de prévision', async (): Promise<void> => {
        await render(100, null);
        expect(field('prediction')).toBeNull();
    });

    it('attaque nulle : pas de prévision', async (): Promise<void> => {
        await render(100, { attack: null, kind: null });
        expect(field('prediction')).toBeNull();
    });
});
