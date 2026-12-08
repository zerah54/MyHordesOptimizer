import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { of } from 'rxjs';
import type { Mock } from 'vitest';

import { UserWishlistGroupDTO } from '../../_abstract_model/dto/user-wishlist-group.dto';
import { Action } from '../../_abstract_model/enum/action.enum';
import { Item } from '../../_abstract_model/types/item.class';
import { MyGroupsStore } from '../../_core/services/my-groups-store.service';
import { MyGroupsDialogComponent } from './my-groups-dialog.component';

interface TestableComponent {
    name: WritableSignal<string>;
    can_save(): boolean;
    addCriterion(kind: 'action' | 'property' | 'category' | 'heavy'): void;
    setActionKeys(keys: string[]): void;
    setHeavy(value: boolean | null): void;
    pick(item: Item): void;
}

function buildItem(id: number, actions: Action[], is_heaver: boolean): Item {
    return Object.assign(new Item(), { id, uid: `item_${id}_#00`, img: `item_${id}.gif`, label: {}, actions, properties: [], is_heaver, category: { id_category: 1 } });
}

describe('MyGroupsDialogComponent', (): void => {
    const items: Item[] = [
        buildItem(1, [Action.EAT_6AP], false),
        buildItem(2, [Action.EAT_7AP], false),
        buildItem(3, [Action.EAT_6AP], true),
        buildItem(4, [], false)
    ];
    const kit: UserWishlistGroupDTO = { id: 7, name: 'Kit', itemUids: ['item_2_#00', 'item_4_#00'], updatedAt: '' };
    let fixture: ComponentFixture<MyGroupsDialogComponent>;
    let testable: TestableComponent;
    let groups: WritableSignal<UserWishlistGroupDTO[]>;
    let create_group: Mock;
    let update_group: Mock;
    let remove_group: Mock;

    async function create(initial: UserWishlistGroupDTO[] = [kit]): Promise<void> {
        groups = signal(initial);
        create_group = vi.fn().mockReturnValue(of(kit));
        update_group = vi.fn().mockReturnValue(of(kit));
        remove_group = vi.fn().mockReturnValue(of(undefined));
        await TestBed.configureTestingModule({
            imports: [MyGroupsDialogComponent],
            providers: [
                { provide: MAT_DIALOG_DATA, useValue: { items } },
                { provide: MatDialogRef, useValue: { close: vi.fn() } },
                { provide: MyGroupsStore, useValue: { groups, load: vi.fn(), create: create_group, update: update_group, remove: remove_group } }
            ]
        }).overrideProvider(MatDialog, { useValue: { open: (): unknown => ({ afterClosed: (): unknown => of(true) }) } }).compileComponents();
        fixture = TestBed.createComponent(MyGroupsDialogComponent);
        testable = fixture.componentInstance as unknown as TestableComponent;
        fixture.detectChanges();
    }

    function element(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    function click(selector: string): void {
        element().querySelector<HTMLElement>(selector)!.click();
        fixture.detectChanges();
    }

    function previewTiles(): HTMLElement[] {
        return Array.from(element().querySelectorAll<HTMLElement>('.preview > .item-grid > .tile:not(.add-tile)'));
    }

    it('liste mes groupes avec leurs objets', async (): Promise<void> => {
        await create();

        expect(element().querySelector('.group-name')?.textContent).toBe('Kit');
        expect(element().querySelectorAll('.group-row img').length).toBe(2);
    });

    it('signale l\'absence de groupe', async (): Promise<void> => {
        await create([]);

        expect(element().querySelector('.empty')).not.toBeNull();
    });

    it('crée un groupe à partir des critères, puis revient à la liste', async (): Promise<void> => {
        await create();
        click('button.create');
        testable.addCriterion('action');
        testable.setActionKeys(['eat_6ap']);
        testable.addCriterion('heavy');
        testable.setHeavy(false);
        testable.name.set(' Bouffe ');
        fixture.detectChanges();

        expect(previewTiles().length).toBe(1);
        click('button.submit');

        expect(create_group).toHaveBeenCalledWith('Bouffe', ['item_1_#00']);
        expect(element().querySelector('.group-list')).not.toBeNull();
    });

    it('préremplit l\'éditeur et enregistre la modification', async (): Promise<void> => {
        await create();
        click('.group-head button');

        expect(testable.name()).toBe('Kit');
        expect(previewTiles().length).toBe(2);

        previewTiles()[0].click();
        testable.pick(items[0]);
        fixture.detectChanges();
        click('button.submit');

        expect(update_group).toHaveBeenCalledWith(7, 'Kit', ['item_1_#00', 'item_4_#00']);
    });

    it('n\'enregistre pas sans nom ni objet', async (): Promise<void> => {
        await create();
        click('button.create');

        testable.name.set('Vide');
        expect(testable.can_save()).toBe(false);

        testable.pick(items[3]);
        testable.name.set('  ');
        expect(testable.can_save()).toBe(false);
    });

    it('supprime un groupe après confirmation', async (): Promise<void> => {
        await create();
        element().querySelectorAll<HTMLElement>('.group-head button')[1].click();

        expect(remove_group).toHaveBeenCalledWith(7);
    });
});
