import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { PageTitleComponent } from './page-title.component';

describe('PageTitleComponent', (): void => {
    let fixture: ComponentFixture<PageTitleComponent>;

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({ imports: [PageTitleComponent] }).compileComponents();
        fixture = TestBed.createComponent(PageTitleComponent);
    });

    it('affiche le libellé de la page, sans image quand elle n\'a pas d\'icône', (): void => {
        fixture.componentRef.setInput('page', 'townGroupCity');
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('Ville');
        expect(fixture.debugElement.query(By.css('img'))).toBeNull();
    });

    it('affiche l\'icône du jeu de la page, à sa taille native', (): void => {
        fixture.componentRef.setInput('page', 'townBank');
        fixture.detectChanges();
        const image: HTMLImageElement = fixture.debugElement.query(By.css('img')).nativeElement as HTMLImageElement;

        expect(image.getAttribute('src')).toBe(`${HORDES_IMG_REPO}item/item_safe.gif`);
        expect(image.hasAttribute('width')).toBe(false);
        expect(image.hasAttribute('height')).toBe(false);
    });
});
