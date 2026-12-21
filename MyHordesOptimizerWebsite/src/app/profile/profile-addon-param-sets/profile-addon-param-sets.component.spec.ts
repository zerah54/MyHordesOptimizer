import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { Observable, of, Subject } from 'rxjs';
import type { Mock } from 'vitest';

import { AddonParamSetDTO, ForumStyleSetDTO } from '../../_abstract_model/dto/addon-param-set.dto';
import { AddonParamSetService } from '../../_abstract_model/services/addon-param-set.service';
import { ProfileAddonParamSetsComponent } from './profile-addon-param-sets.component';

describe('ProfileAddonParamSetsComponent', (): void => {
    const town: AddonParamSetDTO = { id: 1, name: 'Ville', parameters: { a: true, b: false, c: true }, forumStyleSetId: 7, updatedAt: '2026-12-19T06:00:00Z' };
    const desert: AddonParamSetDTO = { id: 2, name: 'Désert', parameters: { a: false }, forumStyleSetId: null, updatedAt: '2026-12-19T06:00:00Z' };
    const red: ForumStyleSetDTO = { id: 7, name: 'Rouge', rules: [{ id: 'r1' }, { id: 'r2' }], updatedAt: '2026-12-19T06:00:00Z' };
    let confirm_answer: Subject<boolean | undefined>;
    let dialog: { open: Mock };
    let service: { getMine: Mock; update: Mock; remove: Mock; getMyForumStyleSets: Mock; updateForumStyleSet: Mock; removeForumStyleSet: Mock };
    let fixture: ComponentFixture<ProfileAddonParamSetsComponent>;

    function el(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }
    function rows(section: string = '.options'): HTMLElement[] {
        return Array.from(el().querySelectorAll<HTMLElement>(`${section} .set-row`));
    }
    function names(section: string = '.options'): string[] {
        return rows(section).map((row: HTMLElement): string => row.querySelector('.set-name')?.textContent?.trim() ?? '');
    }
    function click(selector: string, root: ParentNode = el()): void {
        root.querySelector<HTMLElement>(selector)?.click();
        fixture.detectChanges();
    }

    beforeEach(async (): Promise<void> => {
        confirm_answer = new Subject<boolean | undefined>();
        dialog = { open: vi.fn((): { afterClosed: () => Observable<boolean | undefined> } => ({ afterClosed: (): Observable<boolean | undefined> => confirm_answer })) };
        service = {
            getMine: vi.fn((): Observable<AddonParamSetDTO[]> => of([desert, town])),
            update: vi.fn((set: AddonParamSetDTO): Observable<AddonParamSetDTO> => of({ ...set, updatedAt: '2026-12-19T07:00:00Z' })),
            remove: vi.fn((): Observable<void> => of(undefined)),
            getMyForumStyleSets: vi.fn((): Observable<ForumStyleSetDTO[]> => of([red])),
            updateForumStyleSet: vi.fn((set: ForumStyleSetDTO): Observable<ForumStyleSetDTO> => of(set)),
            removeForumStyleSet: vi.fn((): Observable<void> => of(undefined))
        };
        await TestBed.configureTestingModule({
            imports: [ProfileAddonParamSetsComponent],
            providers: [
                { provide: AddonParamSetService, useValue: service },
                { provide: MatDialog, useValue: dialog }
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(ProfileAddonParamSetsComponent);
        fixture.detectChanges();
    });

    it('liste les sets avec leur nombre d\'options activées', (): void => {
        expect(names()).toEqual(['Désert', 'Ville']);
        expect(rows()[1].querySelector('.set-meta')?.textContent).toContain('2');
        expect(names('.styles')).toEqual(['Rouge']);
    });

    it('renomme un set en gardant ses options', (): void => {
        click('.rename', rows()[1]);
        const input: HTMLInputElement = el().querySelector<HTMLInputElement>('.name-input')!;
        input.value = '  Chantiers  ';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        click('.validate');

        expect(service.update).toHaveBeenCalledWith({ ...town, name: 'Chantiers' });
        expect(names()).toEqual(['Chantiers', 'Désert']);
    });

    it('n\'appelle pas l\'API quand le nom ne change pas', (): void => {
        click('.rename', rows()[0]);
        click('.validate');

        expect(service.update).not.toHaveBeenCalled();
        expect(el().querySelector('.name-input')).toBeNull();
    });

    it('supprime un set seulement après confirmation', (): void => {
        click('.delete', rows()[0]);
        expect(service.remove).not.toHaveBeenCalled();

        confirm_answer.next(true);
        fixture.detectChanges();

        expect(service.remove).toHaveBeenCalledWith(2);
        expect(rows()).toHaveLength(1);
    });

    it('supprimer un set de styles retire le lien des sets d\'options', (): void => {
        click('.delete', rows('.styles')[0]);
        confirm_answer.next(true);
        fixture.detectChanges();

        expect(service.removeForumStyleSet).toHaveBeenCalledWith(7);
        expect(names('.styles')).toEqual([]);
        expect(el().querySelector('.link-select')).toBeNull();
    });

    it('renomme un set de styles en gardant ses règles', (): void => {
        click('.rename', rows('.styles')[0]);
        const input: HTMLInputElement = el().querySelector<HTMLInputElement>('.name-input')!;
        input.value = 'Bleu';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        click('.validate');

        expect(service.updateForumStyleSet).toHaveBeenCalledWith({ ...red, name: 'Bleu' });
    });

    it('lie un set d\'options à un set de styles', (): void => {
        fixture.debugElement.query(By.css('.link-select')).triggerEventHandler('selectionChange', { value: 7 });

        expect(service.update).toHaveBeenCalledWith({ ...desert, forumStyleSetId: 7 });
    });

    it('affiche un message quand aucun set n\'existe', async (): Promise<void> => {
        service.getMine.mockReturnValue(of([]));
        service.getMyForumStyleSets.mockReturnValue(of([]));
        fixture = TestBed.createComponent(ProfileAddonParamSetsComponent);
        fixture.detectChanges();

        expect(el().querySelectorAll('.empty')).toHaveLength(2);
    });
});
