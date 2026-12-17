import { CommonModule } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, Injector, OnInit, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { ActivatedRouteSnapshot, Event, NavigationEnd, Router } from '@angular/router';
import moment from 'moment';
import { filter, map, startWith } from 'rxjs';

import { Action } from '../../_abstract_model/enum/action.enum';
import { Property } from '../../_abstract_model/enum/property.enum';
import { ApiService } from '../../_abstract_model/services/api.service';
import { Imports } from '../../_abstract_model/types/_types';
import { Item } from '../../_abstract_model/types/item.class';
import { ItemsGroupByCategoryPipe } from '../../_core/pipes/items-group-by-category.pipe';
import { LocalizedLabelPipe } from '../../_core/pipes/localized-label.pipe';
import { normalizeString } from '../../_core/utilities/string.utils';
import { FilterFieldComponent } from '../../_shared/filter-field/filter-field.component';
import { ItemComponent } from '../../_shared/item/item.component';
import { SelectComponent } from '../../_shared/select/select.component';
import { CATALOGUE_PATH, ITEM_ROUTE_PARAM, itemPageCommands, itemSlug } from './item-route';

const angular_common: Imports = [CommonModule, FormsModule];
const components: Imports = [FilterFieldComponent, ItemComponent, SelectComponent];
const pipes: Imports = [ItemsGroupByCategoryPipe, LocalizedLabelPipe];
const material_modules: Imports = [MatFormFieldModule];

@Component({
    selector: 'mho-items',
    templateUrl: './items.component.html',
    styleUrls: ['./items.component.scss'],
    imports: [...angular_common, ...components, ...material_modules, ...pipes],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ItemsComponent implements OnInit {

    /** La liste des objets du jeu */
    private items!: Item[];

    protected readonly displayed_items: WritableSignal<Item[] | undefined> = signal(undefined);

    protected readonly locale: string = moment.locale();

    /** Le champ de filtre sur les objets */
    protected filter_value: string = '';
    /** Le champ de filtres sur les propriétés */
    protected select_value: (Property | Action)[] = [];
    /**
     * Objet montré dans le panneau de droite. Le catalogue est une grille : déplier une fiche
     * sur place pousserait tous les objets suivants vers le bas, et la place manquerait pour
     * tout ce que la fiche contient (recettes, ouverture, catapulte, propriétés).
     * Signal : l'URL (`wiki/items/:item`) l'ouvre depuis un abonnement, hors de tout événement du gabarit.
     */
    protected readonly detailed_item: WritableSignal<Item | undefined> = signal(undefined);

    /** La liste des filtres */
    protected options: (Property | Action)[] = [...<Property[]>Property.getAllValues(), ...<Action[]>Action.getAllValues()];

    private readonly api: ApiService = inject(ApiService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly router: Router = inject(Router);
    private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
    private readonly injector: Injector = inject(Injector);
    /** Slug de l'objet demandé par l'URL, en attente du catalogue : `null` = aucune fiche, `undefined` = rien en attente. */
    private requested_slug: string | null | undefined = undefined;
    /** La prochaine fiche ouverte vient d'un clic sur sa tuile, déjà à l'écran. */
    private opened_by_click: boolean = false;

    public ngOnInit(): void {
        // Relu à chaque fin de navigation : rechercher deux fois le même objet doit le remontrer.
        this.router.events
            .pipe(
                filter((event: Event): event is NavigationEnd => event instanceof NavigationEnd),
                startWith(null),
                map((): string | null => {
                    let route: ActivatedRouteSnapshot = this.router.routerState.snapshot.root;
                    while (route.firstChild !== null) {
                        route = route.firstChild;
                    }
                    return route.paramMap.get(ITEM_ROUTE_PARAM);
                }),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe((slug: string | null): void => {
                this.requested_slug = slug;
                this.openRequestedItem();
            });

        this.api.getItems(true)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((items: Item[]) => {
                this.items = items;
                if (this.items) {
                    this.items = this.items.sort((item_a: Item, item_b: Item) => {
                        if (item_a.category.ordering < item_b.category.ordering) return -1;
                        if (item_a.category.ordering > item_b.category.ordering) return 1;
                        return 0;
                    });
                    this.displayed_items.set([...this.items]);
                    this.openRequestedItem();
                }
            });
    }

    protected applyFilters(): void {
        let filtered: Item[];
        if (this.filter_value !== null && this.filter_value !== undefined && this.filter_value !== '') {
            filtered = this.items.filter((item: Item) => normalizeString(item.label[this.locale]).indexOf(normalizeString(this.filter_value)) > -1);
        } else {
            filtered = [...this.items];
        }

        if (this.select_value && this.select_value.length > 0) {
            filtered = filtered.filter((item: Item) => {
                const item_actions_and_properties: (Action | Property)[] = [
                    ...item.actions.filter((action: Action) => action),
                    ...(item.properties ?? []).filter((property: Property) => property)
                ];
                const item_has_action_or_property: boolean = item_actions_and_properties.some((action_or_property: Action | Property) => {
                    return this.select_value.some((selected: Action | Property) => selected?.key === action_or_property?.key);
                });
                const item_has_key: boolean = this.select_value.some((filter: Property | Action) => (<{ [key: string]: unknown }><unknown>item)[filter?.key]);
                return item_has_action_or_property || item_has_key;
            });
        }
        this.displayed_items.set(filtered);
        // La fiche ouverte ne doit pas survivre à un filtre qui l'exclut.
        const detailed_item: Item | undefined = this.detailed_item();
        if (detailed_item && !filtered.includes(detailed_item)) {
            this.detailed_item.set(undefined);
            void this.router.navigate([CATALOGUE_PATH], { replaceUrl: true });
        }
    }

    /**
     * Ouvre la fiche d'un objet choisi dans le catalogue et passe à son URL.
     * @param {Item} item Objet choisi.
     */
    protected selectItem(item: Item): void {
        this.detailed_item.set(item);
        // Sans uid, pas de page : la fiche s'ouvre sur place.
        if (itemSlug(item.uid) === '') {
            return;
        }
        this.opened_by_click = true;
        this.router.navigate(itemPageCommands(item), { replaceUrl: true })
            .then((navigated: boolean): void => {
                if (!navigated) {
                    this.opened_by_click = false;
                }
            })
            .catch((): void => {
                this.opened_by_click = false;
            });
    }

    /**
     * Ouvre la fiche demandée par l'URL (`/wiki/items/water`) et amène sa tuile à
     * l'écran. Un filtre en cours n'est pas levé : la fiche s'affiche de toute façon dans le
     * panneau, et vider le champ de filtre sous les yeux de l'utilisateur serait plus surprenant.
     */
    private openRequestedItem(): void {
        if (this.requested_slug === undefined || !this.items) {
            return;
        }
        const slug: string | null = this.requested_slug;
        this.requested_slug = undefined;
        const opened_by_click: boolean = this.opened_by_click;
        this.opened_by_click = false;
        const item: Item | undefined = slug === null ? undefined : this.items.find((candidate: Item): boolean => itemSlug(candidate.uid) === slug);
        this.detailed_item.set(item);
        if (!item || opened_by_click) {
            return;
        }
        afterNextRender({
            read: (): void => {
                this.host.nativeElement.querySelector<HTMLElement>('.catalog .mho-item.selected')?.scrollIntoView?.({ block: 'center' });
            }
        }, { injector: this.injector });
    }
}
