import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import moment from 'moment';
import { filter, Observable, switchMap } from 'rxjs';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { UserWishlistGroupDTO } from '../../_abstract_model/dto/user-wishlist-group.dto';
import { Action } from '../../_abstract_model/enum/action.enum';
import { Property } from '../../_abstract_model/enum/property.enum';
import { I18nLabels, Imports } from '../../_abstract_model/types/_types';
import { Item } from '../../_abstract_model/types/item.class';
import { ItemsGroupByCategoryPipe } from '../../_core/pipes/items-group-by-category.pipe';
import { LocalizedLabelPipe } from '../../_core/pipes/localized-label.pipe';
import { MyGroupsStore } from '../../_core/services/my-groups-store.service';
import { localizedLabel } from '../../_core/utilities/string.utils';
import { selectGroupItems, WishlistCriterion } from '../../my-town/wishlist/wishlist-criteria.util';
import { ConfirmDialogComponent, ConfirmDialogData } from '../confirm-dialog/confirm-dialog.component';

const angular_common: Imports = [FormsModule, NgOptimizedImage];
const pipes: Imports = [ItemsGroupByCategoryPipe, LocalizedLabelPipe];
const material_modules: Imports = [MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, MatTooltipModule];

export interface MyGroupsDialogData {
    /** Catalogue des objets. */
    items: Item[];
}

export type GroupCriterionKind = WishlistCriterion['kind'];

/** Option d'un critère à choix multiple. */
interface CriterionOption<T> {
    value: T;
    label: string;
}

/** Groupe en cours d'édition : `id` nul pour une création. */
interface EditedGroup {
    id: number | null;
}

const ALL_KINDS: readonly GroupCriterionKind[] = ['action', 'property', 'category', 'heavy'];
/** Actions hors du périmètre des critères. */
const EXCLUDED_ACTION_KEYS: readonly string[] = ['special_guitar'];

/** Mes groupes d'objets : liste, création, modification et suppression, sans quitter la page qui l'ouvre. */
@Component({
    selector: 'mho-my-groups-dialog',
    templateUrl: './my-groups-dialog.component.html',
    styleUrls: ['./my-groups-dialog.component.scss'],
    imports: [...angular_common, ...material_modules, ...pipes],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class MyGroupsDialogComponent {

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly data: MyGroupsDialogData = inject<MyGroupsDialogData>(MAT_DIALOG_DATA);
    protected readonly store: MyGroupsStore = inject(MyGroupsStore);
    protected readonly add_title: string = $localize`Ajouter un objet précis`;

    /** Groupe ouvert dans l'éditeur ; `null` affiche la liste. */
    protected readonly edited: WritableSignal<EditedGroup | null> = signal(null);
    protected readonly saving: WritableSignal<boolean> = signal(false);
    protected readonly name: WritableSignal<string> = signal('');
    /** Panneau de recherche d'un objet à ajouter à la main. */
    protected readonly picking: WritableSignal<boolean> = signal(false);
    protected readonly search: WritableSignal<string> = signal('');
    /** Types de critères utilisés, dans l'ordre d'ajout. */
    protected readonly kinds: WritableSignal<GroupCriterionKind[]> = signal([]);
    protected readonly action_keys: WritableSignal<string[]> = signal([]);
    protected readonly property_keys: WritableSignal<string[]> = signal([]);
    protected readonly category_ids: WritableSignal<number[]> = signal([]);
    protected readonly heavy: WritableSignal<boolean | null> = signal(null);
    protected readonly added_ids: WritableSignal<ReadonlySet<number>> = signal(new Set());
    protected readonly excluded_ids: WritableSignal<ReadonlySet<number>> = signal(new Set());

    protected readonly action_options: readonly CriterionOption<string>[] = Action.getAllValues<Action>()
        .filter((action: Action): boolean => !EXCLUDED_ACTION_KEYS.includes(action.key))
        .map((action: Action): CriterionOption<string> => ({ value: action.key, label: `${action.value.label} (${action.key})` }));
    protected readonly property_options: readonly CriterionOption<string>[] = Property.getAllValues<Property>()
        .map((property: Property): CriterionOption<string> => ({ value: property.key, label: property.toValue<{ label: string }>().label }));
    protected readonly category_options: readonly { id: number; label: I18nLabels }[] = this.buildCategoryOptions();

    protected readonly available_kinds: Signal<GroupCriterionKind[]> = computed((): GroupCriterionKind[] =>
        ALL_KINDS.filter((kind: GroupCriterionKind): boolean => !this.kinds().includes(kind)));
    /** Critères renseignés ; un type utilisé mais vide est ignoré. */
    protected readonly criteria: Signal<WishlistCriterion[]> = computed((): WishlistCriterion[] => {
        const criteria: WishlistCriterion[] = [];
        if (this.kinds().includes('action') && this.action_keys().length > 0) criteria.push({ kind: 'action', keys: this.action_keys() });
        if (this.kinds().includes('property') && this.property_keys().length > 0) criteria.push({ kind: 'property', keys: this.property_keys() });
        if (this.kinds().includes('category') && this.category_ids().length > 0) criteria.push({ kind: 'category', ids: this.category_ids() });
        const heavy: boolean | null = this.heavy();
        if (this.kinds().includes('heavy') && heavy !== null) criteria.push({ kind: 'heavy', value: heavy });
        return criteria;
    });
    /** Tuiles de l'aperçu : correspondants et ajoutés, exclus compris pour pouvoir les remettre. */
    protected readonly preview: Signal<Item[]> = computed((): Item[] =>
        selectGroupItems(this.data.items, this.criteria(), this.added_ids(), new Set()));
    protected readonly selected: Signal<Item[]> = computed((): Item[] =>
        this.preview().filter((item: Item): boolean => !this.excluded_ids().has(item.id)));
    protected readonly can_save: Signal<boolean> = computed((): boolean =>
        !this.saving() && this.name().trim() !== '' && this.selected().length > 0);
    /** Objets proposables à la main : ceux qui ne sont pas déjà dans l'aperçu, filtrés par la recherche. */
    protected readonly pickable: Signal<Item[]> = computed((): Item[] => {
        const in_preview: Set<number> = new Set(this.preview().map((item: Item): number => item.id));
        const needle: string = this.search().trim().toLowerCase();
        return this.data.items.filter((item: Item): boolean => !in_preview.has(item.id) && (needle === '' || this.labelOf(item).toLowerCase().includes(needle)));
    });

    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly locale: string = moment.locale();

    public constructor() {
        this.store.load();
    }

    /** Libellé d'un objet dans la langue du site. */
    protected labelOf(item: Item): string {
        return localizedLabel(item.label, this.locale);
    }

    /** Objets d'un de mes groupes, dans l'ordre de la banque. */
    protected itemsOf(group: UserWishlistGroupDTO): Item[] {
        return this.data.items.filter((item: Item): boolean => group.itemUids.includes(item.uid));
    }

    /** Ouvre l'éditeur sur un nouveau groupe, ou sur le groupe donné (nom et objets préremplis). */
    protected openEditor(group: UserWishlistGroupDTO | null): void {
        this.name.set(group?.name ?? '');
        this.kinds.set([]);
        this.action_keys.set([]);
        this.property_keys.set([]);
        this.category_ids.set([]);
        this.heavy.set(null);
        this.excluded_ids.set(new Set());
        this.added_ids.set(new Set(group ? this.itemsOf(group).map((item: Item): number => item.id) : []));
        this.picking.set(false);
        this.search.set('');
        this.edited.set({ id: group?.id ?? null });
    }

    /** Revient à la liste sans enregistrer. */
    protected closeEditor(): void {
        this.edited.set(null);
    }

    /** Enregistre le groupe édité puis revient à la liste. */
    protected save(): void {
        const edited: EditedGroup | null = this.edited();
        if (!edited || !this.can_save()) return;
        const uids: string[] = this.selected().map((item: Item): string => item.uid);
        const save$: Observable<UserWishlistGroupDTO> = edited.id === null
            ? this.store.create(this.name().trim(), uids)
            : this.store.update(edited.id, this.name().trim(), uids);
        this.saving.set(true);
        save$.pipe(takeUntilDestroyed(this.destroy_ref)).subscribe({
            next: (): void => {
                this.saving.set(false);
                this.edited.set(null);
            },
            error: (): void => this.saving.set(false)
        });
    }

    /** Supprime le groupe, après confirmation. */
    protected remove(group: UserWishlistGroupDTO): void {
        this.dialog
            .open<ConfirmDialogComponent, ConfirmDialogData>(ConfirmDialogComponent, {
                data: { title: $localize`Confirmer`, text: $localize`Supprimer ce groupe ?` }
            })
            .afterClosed()
            .pipe(
                filter((confirm: boolean): boolean => confirm),
                switchMap((): Observable<void> => this.store.remove(group.id)),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe();
    }

    /** Ajoute une ligne de critère du type donné, s'il n'est pas déjà utilisé. */
    protected addCriterion(kind: GroupCriterionKind): void {
        this.kinds.update((kinds: GroupCriterionKind[]): GroupCriterionKind[] => kinds.includes(kind) ? kinds : [...kinds, kind]);
    }

    /** Retire la ligne de critère et vide ses seules valeurs. */
    protected removeCriterion(kind: GroupCriterionKind): void {
        this.kinds.update((kinds: GroupCriterionKind[]): GroupCriterionKind[] => kinds.filter((used: GroupCriterionKind): boolean => used !== kind));
        switch (kind) {
            case 'action': this.action_keys.set([]); break;
            case 'property': this.property_keys.set([]); break;
            case 'category': this.category_ids.set([]); break;
            case 'heavy': this.heavy.set(null); break;
        }
    }

    /** Fixe les actions du critère Action. */
    protected setActionKeys(keys: string[]): void {
        this.action_keys.set(keys);
    }

    /** Fixe les propriétés du critère Propriété. */
    protected setPropertyKeys(keys: string[]): void {
        this.property_keys.set(keys);
    }

    /** Fixe les catégories du critère Catégorie. */
    protected setCategoryIds(ids: number[]): void {
        this.category_ids.set(ids);
    }

    /** Fixe le critère Encombrant (null : non renseigné). */
    protected setHeavy(value: boolean | null): void {
        this.heavy.set(value);
    }

    /** Exclut l'objet de l'aperçu, ou le remet s'il l'était. */
    protected toggleExcluded(item: Item): void {
        this.excluded_ids.update((excluded: ReadonlySet<number>): ReadonlySet<number> => {
            const next: Set<number> = new Set(excluded);
            if (!next.delete(item.id)) next.add(item.id);
            return next;
        });
    }

    /** Ajoute à l'aperçu un objet choisi à la main. */
    protected pick(item: Item): void {
        this.added_ids.update((added: ReadonlySet<number>): ReadonlySet<number> => new Set(added).add(item.id));
    }

    /** Catégories des objets, sans doublon, dans l'ordre de la banque. */
    private buildCategoryOptions(): { id: number; label: I18nLabels }[] {
        const by_id: Map<number, { id: number; label: I18nLabels; ordering: number }> = new Map();
        for (const item of this.data.items) {
            if (item.category && !by_id.has(item.category.id_category)) {
                by_id.set(item.category.id_category, { id: item.category.id_category, label: item.category.label, ordering: item.category.ordering });
            }
        }
        return [...by_id.values()].sort((a: { ordering: number }, b: { ordering: number }): number => a.ordering - b.ordering);
    }
}
