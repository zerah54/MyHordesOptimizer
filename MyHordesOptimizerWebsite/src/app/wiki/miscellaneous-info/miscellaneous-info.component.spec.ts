import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import type { MockedObject } from 'vitest';

import { Property } from '../../_abstract_model/enum/property.enum';
import { ApiService } from '../../_abstract_model/services/api.service';
import { Item } from '../../_abstract_model/types/item.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { setTown } from '../../_core/utilities/localstorage.util';
import { DespairDeathsCalculatorComponent } from './despair-deaths-calculator/despair-deaths-calculator.component';
import { MiscellaneousInfoComponent } from './miscellaneous-info.component';

/**
 * Objet du référentiel.
 * @param {string} uid Uid du jeu.
 * @param {string} label Libellé français.
 * @param {Property[]} properties Propriétés.
 * @returns {Item} Objet.
 */
function item(uid: string, label: string, properties: Property[] = []): Item {
    return Object.assign(new Item(), { uid, label: { fr: label }, properties });
}

const ITEMS: Item[] = [
    item('pet_pig_#00', 'Cochon malodorant', [Property.PET]),
    item('undef_#00', 'Viande douteuse', [Property.FOOD]),
    item('pilegun_empty_#00', 'Pistolet vide'),
    item('pilegun_#00', 'Pistolet', [Property.WEAPON])
];

describe('MiscellaneousInfoComponent', (): void => {
    let fixture: ComponentFixture<MiscellaneousInfoComponent>;
    let component: MiscellaneousInfoComponent;
    let dialog: MockedObject<MatDialog>;
    let router: MockedObject<Router>;

    /** Crée le composant après que le localStorage ait été positionné (my_town est lu à la construction). */
    function createComponent(): void {
        TestBed.resetTestingModule();
        dialog = {
            open: vi.fn().mockName('MatDialog.open')
        } as unknown as MockedObject<MatDialog>;
        router = {
            navigate: vi.fn().mockName('Router.navigate')
        } as unknown as MockedObject<Router>;
        TestBed.configureTestingModule({
            imports: [MiscellaneousInfoComponent],
            providers: [
                { provide: MatDialog, useValue: dialog },
                { provide: Router, useValue: router },
                { provide: ApiService, useValue: { getItems: (): unknown => of(ITEMS) } }
            ]
        });
        fixture = TestBed.createComponent(MiscellaneousInfoComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    function cards(): DebugElement[] {
        return fixture.debugElement.queryAll(By.css('mat-card.card'));
    }

    function cellText(card: DebugElement, rowIndex: number, columnId: string): string {
        const rows: DebugElement[] = card.queryAll(By.css('tr.mat-mdc-row'));
        return rows[rowIndex].query(By.css(`td.mat-column-${columnId}`)).nativeElement.textContent.trim();
    }

    beforeEach((): void => {
        setTown(null);
    });

    afterEach((): void => {
        setTown(null);
    });

    it('renders the six wiki cards, in order', (): void => {
        createComponent();

        const titles: string[] = cards().map((card: DebugElement) => card.query(By.css('mat-card-title')).nativeElement.textContent.trim());

        expect(titles).toEqual([
            'Morts par désespoir',
            'Attaque théorique',
            'Débordement',
            'Manuel des ermites',
            'Points d\'âme',
            'Points clean',
            'Décharge'
        ]);
    });

    it('keeps column headers short, the context going under the title', (): void => {
        createComponent();

        const headers: string[][] = cards().map((card: DebugElement) =>
            card.queryAll(By.css('th.mat-mdc-header-cell')).map((th: DebugElement) => th.nativeElement.textContent.trim()));
        const subtitles: (string | null)[] = cards().map((card: DebugElement) =>
            card.query(By.css('mat-card-subtitle'))?.nativeElement.textContent.trim() ?? null);

        expect(headers).toEqual([
            ['Zombies tués', 'Morts de désespoir'],
            ['Jour', 'Minimum', 'Maximum', 'Moyenne'],
            ['Jour', 'Citoyens ciblés'],
            ['Jour', 'Normale', 'Dévastée'],
            ['Jours validés', 'Points gagnés'],
            ['Jours validés', 'Points gagnés'],
            ['Objet', 'Action', 'Avant', 'Après']
        ]);
        expect(subtitles).toEqual([
            'Selon les zombies tués sur la case depuis la dernière attaque.',
            null,
            null,
            'Chances de réussite, selon l\'état de la ville.',
            null,
            null,
            'Défense par objet, Décharge au niveau 2 sans humidification.'
        ]);
    });

    it('shows a calculate button only on the cards that declare a header action (despair deaths, overflow)', (): void => {
        createComponent();

        const hasButton: boolean[] = cards().map((card: DebugElement) => card.query(By.css('.card-header button')) !== null);

        expect(hasButton).toEqual([true, false, true, false, false, false, false]);
    });

    it('opens the despair-deaths calculator dialog when its calculate button is clicked', (): void => {
        createComponent();

        cards()[0].query(By.css('.card-header button')).nativeElement.click();

        expect(dialog.open).toHaveBeenCalledTimes(1);

        expect(dialog.open).toHaveBeenCalledWith(DespairDeathsCalculatorComponent);
    });

    it('navigates to the overflow tool when the overflow calculate button is clicked', (): void => {
        createComponent();

        cards()[2].query(By.css('.card-header button')).nativeElement.click();

        expect(router.navigate).toHaveBeenCalledTimes(1);

        expect(router.navigate).toHaveBeenCalledWith(['tools', 'overflow']);
    });

    it('lists the dump transformations whose items are known, with the defense before and after', (): void => {
        createComponent();
        const table: DebugElement = cards()[6];

        expect(table.queryAll(By.css('tr.mat-mdc-row')).length).toBe(2);
        expect(cellText(table, 0, 'item')).toBe('Cochon malodorant');
        expect(cellText(table, 0, 'action')).toBe('Découper (4 × Viande douteuse)');
        expect(cellText(table, 0, 'before')).toBe('7');
        expect(cellText(table, 0, 'after')).toBe('16');
        expect(cellText(table, 1, 'item')).toBe('Pistolet vide');
        expect(cellText(table, 1, 'action')).toBe('Assembler');
        expect(cellText(table, 1, 'before')).toBe('0');
        expect(cellText(table, 1, 'after')).toBe('6');
    });

    it('computes will_dead_zombies as floor(max(0, (nb_killed_zombies - 1) / 2)) in the despair-deaths table', (): void => {
        createComponent();
        const table: DebugElement = cards()[0];

        expect(cellText(table, 0, 'nb_killed_zombies')).toBe('0');
        expect(cellText(table, 0, 'will_dead_zombies')).toBe('0');
        expect(cellText(table, 5, 'nb_killed_zombies')).toBe('5');
        expect(cellText(table, 5, 'will_dead_zombies')).toBe('2');
    });

    it('caps the overflow targeted-citizen count at 40', (): void => {
        createComponent();
        const table: DebugElement = cards()[2];

        expect(cellText(table, 0, 'day')).toBe('1');
        expect(cellText(table, 0, 'citizen')).toBe('10');
        expect(cellText(table, 49, 'day')).toBe('50');
        expect(cellText(table, 49, 'citizen')).toBe('40');
    });

    it('computes survivalist manual odds thresholds, with a 20-point penalty in a devastated town (floored at 10%)', (): void => {
        createComponent();
        const table: DebugElement = cards()[3];

        expect(cellText(table, 0, 'success')).toBe('100%');
        expect(cellText(table, 0, 'success_devastated')).toBe('80%');
        expect(cellText(table, 19, 'day')).toBe('20');
        expect(cellText(table, 19, 'success')).toBe('50%');
        expect(cellText(table, 19, 'success_devastated')).toBe('30%');
    });

    it('reads the active town from localStorage at construction, and defaults to null when there is none', (): void => {
        createComponent();
        expect(component['my_town']).toBeNull();

        setTown(Object.assign(new TownDetails(), { day: 7, town_type: 'RE' }));
        createComponent();

        expect((component['my_town'] as TownDetails).day).toBe(7);
    });

    it('highlights the row matching the active town\'s day, only in tables that opted into highlight_day', (): void => {
        setTown(Object.assign(new TownDetails(), { day: 7, town_type: 'RE' }));
        createComponent();

        const attack_table: DebugElement = cards()[1];
        const attack_rows: DebugElement[] = attack_table.queryAll(By.css('tr.mat-mdc-row'));
        expect(attack_rows[6].nativeElement.classList.contains('today')).toBe(true);
        expect(attack_rows[0].nativeElement.classList.contains('today')).toBe(false);

        const despair_table: DebugElement = cards()[0];
        const despair_rows: DebugElement[] = despair_table.queryAll(By.css('tr.mat-mdc-row'));
        expect(despair_rows.some((row: DebugElement) => row.nativeElement.classList.contains('today'))).toBe(false);
    });

    it('highlights no row in any table when there is no active town', (): void => {
        createComponent();

        const attack_table: DebugElement = cards()[1];
        const attack_rows: DebugElement[] = attack_table.queryAll(By.css('tr.mat-mdc-row'));

        expect(attack_rows.some((row: DebugElement) => row.nativeElement.classList.contains('today'))).toBe(false);
    });
});
