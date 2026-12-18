import { BreakpointObserver } from '@angular/cdk/layout';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';
import { CommonModule } from '@angular/common';
import {
    afterNextRender,
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    linkedSignal,
    NgZone,
    OnInit,
    Signal,
    signal,
    untracked,
    viewChild,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatOptionModule } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatSidenav, MatSidenavContainer, MatSidenavModule } from '@angular/material/sidenav';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import moment from 'moment';
import { catchError, EMPTY, first, map as rxMap, Observable, of, Subject, switchMap, tap } from 'rxjs';

import { BREAKPOINTS, HORDES_IMG_REPO } from '../../_abstract_model/const';
import { MapThemeDTO } from '../../_abstract_model/dto/map-theme.dto';
import { Direction } from '../../_abstract_model/enum/direction.enum';
import { isHubConflictError } from '../../_abstract_model/realtime-services/realtime-expeditions.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { BuiltBuildingsService } from '../../_abstract_model/services/built-buildings.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { AddMenuGroup, Dictionary, Imports, ListForAddRemove } from '../../_abstract_model/types/_types';
import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../_abstract_model/types/citizen-info.class';
import { Item } from '../../_abstract_model/types/item.class';
import { MapRoute, MapRoutePoint } from '../../_abstract_model/types/map-route.class';
import { MapRouteGame } from '../../_abstract_model/types/map-route-game.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { Town } from '../../_abstract_model/types/town.class';
import { ScrollAuraDirective } from '../../_core/directives/scroll-aura.directive';
import { LocalizedLabelPipe } from '../../_core/pipes/localized-label.pipe';
import { MapThemeStateService } from '../../_core/services/map-theme-state.service';
import { MyGroupsStore } from '../../_core/services/my-groups-store.service';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { TownContextService } from '../../_core/services/town-context.service';
import { DEEP_LINK_PARAMS, linkedDay, replaceDeepLinkParams } from '../../_core/utilities/deep-link.util';
import { getTown, getUserId } from '../../_core/utilities/localstorage.util';
import { CompassRoseComponent } from '../../_shared/compass-rose/compass-rose.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../_shared/confirm-dialog/confirm-dialog.component';
import { DaySelectorComponent } from '../../_shared/day-selector/day-selector.component';
import { IconApComponent } from '../../_shared/icon-ap/icon-ap.component';
import { DEFAULT_ITEMS_SORT_MODE, ItemsSortMode, sanitizeItemsSortMode } from '../../_shared/list-elements-add-remove/items-sort-mode';
import { ListElementAddRemoveComponent } from '../../_shared/list-elements-add-remove/list-element-add-remove.component';
import { MyGroupsDialogComponent, MyGroupsDialogData } from '../../_shared/my-groups-dialog/my-groups-dialog.component';
import { PageTitleComponent } from '../../_shared/page-title/page-title.component';
import { HistoryVersion } from '../../_shared/version-selector/history-version.interface';
import { VersionSelectorComponent } from '../../_shared/version-selector/version-selector.component';
import {
    GlobalSearchEntry,
    GlobalSearchGroup,
    GlobalSearchGroupId,
    GlobalSearchIndex,
    searchIndex
} from '../../structure/header/global-search/global-search.util';
import { addMenuGroups } from '../wishlist/wishlist-criteria.util';
import {
    DISTANCE_BORDER_STYLES,
    DISTANCE_COLORS,
    DistanceBorderPipe,
    DistanceBorderStyleOption,
    DistanceColorOption,
    distanceFormValue,
    isCustomDistanceColor,
    itemsWithUids,
    ZoneItemCountPipe,
    ZoneItemsPipe
} from './distance-zones';
import { DrawMapComponent, MapCellPick, MyPositionChange } from './draw-map/draw-map.component';
import { DumpUpgrades, dumpUpgradesOf, NO_DUMP } from './draw-map/map-cell/pipes/trash-value.pipe';
import {
    CORNER_INFO_OPTIONS,
    CornerInfo,
    CornerInfoOption,
    CornerInfoView,
    cornerInfoViews,
    CornerLayout,
    CornerLayouts,
    CornerPosition,
    CORNERS_VERSION,
    DEFAULT_CORNERS,
    MapType,
    sanitizeCorners
} from './map-corners';
import { mapLegend, MapLegendEntry } from './map-legends';
import { DayExpeditionsStore } from './map-orders/day-expeditions.store';
import { RouteOrderCount, routeOrderCounts } from './map-orders/map-cell-orders';
import { buildOrderBadges, MapOrderBadge } from './map-orders/map-order-badges';
import { MapRouteEditorComponent } from './map-route-editor/map-route-editor.component';
import { MAP_ROUTE_LABEL_MAX_LENGTH, MapRouteEditor } from './map-routes/map-route-editor';
import { buildRouteDrawings, buildRouteViews, MapRouteDrawing, MapRouteView } from './map-routes/map-route-views';
import { MapRoutesStatus, MapRoutesStore } from './map-routes/map-routes.store';
import {
    DEFAULT_ROUTES_DISPLAY,
    expandGroup,
    hideAll,
    MapRouteGroup,
    MapRouteKey,
    mapRouteKey,
    MapRoutesDisplay,
    pruneRoutesDisplay,
    sanitizeRoutesDisplay,
    setPersonalColor,
    showRoute,
    toggleExpanded,
    toggleShown
} from './map-routes/map-routes-display';
import { MapRouteCommonColor, MapRoutePersonalColor, MapRoutesPanelComponent } from './map-routes-panel/map-routes-panel.component';
import { citizenCellIds, mapSearchIndex, ruinCellIds, sanitizeSpottedIds } from './map-search';
import { itemCountsOnMap, NO_SPOTTED_CELLS, NO_SPOTTED_ITEMS, sanitizeSpottedItemUids, SpottedItemsSummary, spottedItemsSummary } from './map-spotted-items';

const angular_common: Imports = [CdkConnectedOverlay, CdkOverlayOrigin, CommonModule, FormsModule, RouterLink];
const components: Imports = [CompassRoseComponent, DaySelectorComponent, DrawMapComponent, ListElementAddRemoveComponent, MapRouteEditorComponent, MapRoutesPanelComponent, PageTitleComponent, VersionSelectorComponent];
const directives: Imports = [ScrollAuraDirective];
const pipes: Imports = [DistanceBorderPipe, LocalizedLabelPipe, ZoneItemCountPipe, ZoneItemsPipe];
const material_modules: Imports = [MatAutocompleteModule, MatButtonModule, MatButtonToggleModule, MatCardModule, MatCheckboxModule, MatDividerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatOptionModule, MatSelectModule, MatSidenavModule, MatSlideToggleModule, MatTooltipModule];

@Component({
    selector: 'mho-map',
    templateUrl: './map.component.html',
    styleUrls: ['./map.component.scss'],
    host: {
        '(window:resize)': 'onResize()',
        '(document:keydown.escape)': 'onEscape($event)'
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
    // Saisie d'un tracé : son état vit le temps de la page.
    providers: [MapRouteEditor],
    imports: [...angular_common, ...components, ...directives, ...material_modules, ...pipes, IconApComponent]
})
export class MapComponent implements OnInit, AfterViewInit {

    /** Côté d'une case, en pixels. En dessous de MIN les repères de couleur ne se distinguent
     *  plus, au-delà de MAX une ville standard ne tient plus dans aucun écran. */
    public static readonly ZOOM_MIN: number = 16;
    public static readonly ZOOM_MAX: number = 72;
    public static readonly ZOOM_DEFAULT: number = 30;
    private static readonly ZOOM_STEP: number = 4;
    /** Marge laissée par « Ajuster » : le retrait de 14 px autour de la grille (deux côtés) plus
     *  la barre de défilement éventuelle. */
    private static readonly FIT_MARGIN: number = 44;
    private static readonly STORAGE_KEY: string = 'MAP_OPTIONS';
    /** La rafale de molette ne doit pas écrire dans localStorage à chaque cran. */
    private static readonly ZOOM_PERSIST_DELAY: number = 250;
    /** En deçà, le geste reste un clic : on ne déplace pas la carte pour trois pixels de tremblement. */
    private static readonly DRAG_THRESHOLD: number = 4;
    /** Assez large pour la liste des tracés : nom, auteur et longueur sur une ligne. */
    private static readonly PANEL_WIDTH_DEFAULT: number = 320;
    private static readonly PANEL_WIDTH_MIN: number = 280;
    private static readonly PANEL_WIDTH_MAX: number = 900;

    private readonly breakpoint_observer: BreakpointObserver = inject(BreakpointObserver);

    // Signaux (pas de simples champs) : réassignés depuis les subscribe() asynchrones de ngOnInit et
    // lus par le propre template (passés à mho-draw-map) — un champ simple ne marquerait pas la vue.
    /** La carte de la ville */
    protected readonly map: WritableSignal<Town | undefined> = signal(undefined);
    protected readonly all_ruins: WritableSignal<Ruin[] | undefined> = signal(undefined);
    protected readonly all_items: WritableSignal<Item[] | undefined> = signal(undefined);
    protected readonly all_citizens: WritableSignal<Citizen[] | undefined> = signal(undefined);

    /** Versions de la carte, par id croissant. */
    protected readonly versions: WritableSignal<HistoryVersion[]> = signal([]);
    /** Jour sélectionné. */
    protected readonly selected_day: WritableSignal<number> = signal(0);
    /** Id de la version sélectionnée. */
    protected readonly selected_version_id: WritableSignal<number> = signal(0);
    /** Jours distincts des versions. */
    protected readonly days: Signal<number[]> = computed((): number[] =>
        [...new Set(this.versions().map((version: HistoryVersion): number => version.day))]);
    /** Jour courant de la ville. */
    protected readonly today: Signal<number> = computed((): number => getTown()?.day ?? 0);
    /** Versions du jour le plus récent, seul jour encore modifiable. */
    protected readonly latest_day_versions: Signal<HistoryVersion[]> = computed((): HistoryVersion[] => {
        const days: number[] = this.days();
        const max_day: number = days[days.length - 1];
        return this.versions().filter((version: HistoryVersion): boolean => version.day === max_day);
    });
    /** Vrai sur le jour le plus récent s'il a plusieurs versions. */
    protected readonly show_version_selector: Signal<boolean> = computed((): boolean =>
        this.latest_day_versions().length > 1 && this.selected_day() === this.days()[this.days().length - 1]);
    /** Id de la version passée affichée ; `null` tant que la plus récente l'est. */
    private readonly displayed_past_id: WritableSignal<number | null> = signal(null);
    /** Vrai dès que la version affichée n'est pas la plus récente : la carte est alors en lecture seule. */
    public readonly viewing_past: Signal<boolean> = computed((): boolean => this.displayed_past_id() !== null);
    /** Demandes de contenu ; la dernière annule les précédentes. */
    private readonly map_requests: Subject<MapRequest> = new Subject<MapRequest>();


    protected readonly zoom_min: number = MapComponent.ZOOM_MIN;
    protected readonly zoom_max: number = MapComponent.ZOOM_MAX;

    protected new_distance_option: Distance = distanceFormValue();
    /** Zone en cours de modification dans le formulaire, `null` pour un ajout. */
    protected edited_distance: Distance | null = null;
    /** La couleur du formulaire est-elle une couleur précise, plutôt qu'une couleur de la palette ? */
    protected distance_color_is_custom: boolean = false;
    /** Cases du compteur de zones et du repérage d'objets : `map()` ne voit pas les enregistrements de case, que seule la grille conserve. */
    protected readonly zone_cells: WritableSignal<Cell[] | undefined> = linkedSignal((): Cell[] | undefined => this.map()?.cells);
    protected readonly CUSTOM_DISTANCE_COLOR: string = 'custom';
    protected readonly distance_colors: readonly DistanceColorOption[] = DISTANCE_COLORS;
    protected readonly distance_border_styles: readonly DistanceBorderStyleOption[] = DISTANCE_BORDER_STYLES;
    /** Objets à compter du formulaire : en signal, pour que le menu d'ajout rapide suive pendant qu'il reste ouvert. */
    protected readonly distance_item_uids: WritableSignal<string[]> = signal([]);
    protected readonly distance_items: Signal<Item[]> = computed((): Item[] => itemsWithUids(this.distance_item_uids(), this.all_items()));
    /** Zone dont le compteur est survolé : son tooltip affiche les objets comptés. */
    protected readonly hovered_zone: WritableSignal<Distance | null> = signal(null);
    protected readonly zone_tooltip_positions: ConnectedPosition[] = [
        { originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -4 },
        { originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 4 }
    ];
    /** Objets proposés par le menu d'ajout rapide : ceux qui ne sont pas encore sélectionnés. */
    protected readonly distance_item_lists: Signal<ListForAddRemove[]> = computed((): ListForAddRemove[] => {
        const uids: Set<string> = new Set<string>(this.distance_item_uids());
        return [{ label: '', list: (this.all_items() ?? []).filter((item: Item): boolean => !uids.has(item.uid)), counts: this.item_counts_on_map() }];
    });

    /** Objets à repérer sur la carte, par uid comme les zones : enregistrés avec les options, ils survivent au rechargement.
     *  Même référence tant qu'ils ne changent pas : un cran de zoom ne recalcule rien du repérage. */
    protected readonly spotted_item_uids: Signal<string[]> = computed((): string[] => this.options().spotted_item_uids);
    protected readonly spotted_items: Signal<Item[]> = computed((): Item[] => itemsWithUids(this.spotted_item_uids(), this.all_items()));
    /** Objets proposés par le menu d'ajout : ceux qui ne sont pas encore repérés, avec leur quantité sur la carte. */
    protected readonly spotted_item_lists: Signal<ListForAddRemove[]> = computed((): ListForAddRemove[] => {
        const uids: Set<string> = new Set<string>(this.spotted_item_uids());
        return [{ label: '', list: (this.all_items() ?? []).filter((item: Item): boolean => !uids.has(item.uid)), counts: this.item_counts_on_map() }];
    });
    private readonly my_groups_store: MyGroupsStore = inject(MyGroupsStore);
    /** Groupes du menu d'ajout du repérage, avec leurs objets déjà repérés. */
    protected readonly spotted_item_groups: Signal<AddMenuGroup[]> = computed((): AddMenuGroup[] =>
        addMenuGroups(this.all_items() ?? [], this.my_groups_store.groups(), this.spotted_item_ids()));
    /** Ids des objets repérés, tels que les cases les portent. */
    protected readonly spotted_item_ids: Signal<ReadonlySet<number>> = computed((): ReadonlySet<number> => {
        const items: Item[] = this.spotted_items();
        if (items.length === 0) return NO_SPOTTED_ITEMS;
        return new Set<number>(items.map((item: Item): number => item.id));
    });
    /** Quantité au sol de chaque objet sur la carte, montrée dans les menus d'ajout du repérage et des zones. */
    protected readonly item_counts_on_map: Signal<ReadonlyMap<number, number>> = computed((): ReadonlyMap<number, number> => {
        return itemCountsOnMap(this.zone_cells());
    });
    protected readonly spotted_summary: Signal<SpottedItemsSummary> = computed((): SpottedItemsSummary => {
        return spottedItemsSummary(this.zone_cells(), this.spotted_item_ids());
    });
    /** Bâtiments présents sur la carte, proposés au repérage. */
    protected readonly ruins_on_map: Signal<Ruin[]> = computed((): Ruin[] => {
        const ids: Set<number> = new Set<number>((this.zone_cells() ?? []).map((cell: Cell): number => cell.ruin_id));
        return (this.all_ruins() ?? []).filter((ruin: Ruin): boolean => ids.has(ruin.id));
    });
    /** Citoyens vivants, proposés au repérage. */
    protected readonly living_citizens: Signal<Citizen[]> = computed((): Citizen[] =>
        (this.all_citizens() ?? []).filter((citizen: Citizen): boolean => !citizen.is_dead));
    /** Cases repérées pour leur bâtiment ou leurs citoyens. */
    private readonly spotted_cell_ids: Signal<ReadonlySet<number>> = computed((): ReadonlySet<number> => {
        const ids: Set<number> = ruinCellIds(this.zone_cells(), new Set<number>(this.options().spotted_ruin_ids));
        citizenCellIds(this.zone_cells(), new Set<number>(this.options().spotted_citizen_ids), this.all_citizens())
            .forEach((id: number): void => void ids.add(id));
        return ids.size === 0 ? NO_SPOTTED_CELLS : ids;
    });

    /** Saisie du champ de recherche de la barre d'outils. */
    protected readonly search_query: WritableSignal<string> = signal('');
    /** Élément cherché : il masque le repérage sur la carte tant qu'il est affiché. */
    protected readonly search_entry: WritableSignal<GlobalSearchEntry | null> = signal(null);
    /** Index de la recherche : un coup d'œil ne cherche que ce qui est sur la carte (objets au sol, bâtiments présents). */
    private readonly search_index: Signal<GlobalSearchIndex> = computed((): GlobalSearchIndex => {
        const counts: ReadonlyMap<number, number> = this.item_counts_on_map();
        const items_on_map: Item[] = (this.all_items() ?? []).filter((item: Item): boolean => (counts.get(item.id) ?? 0) > 0);
        return mapSearchIndex(items_on_map, this.ruins_on_map(), this.all_citizens() ?? [], moment.locale());
    });
    protected readonly search_groups: Signal<GlobalSearchGroup[]> = computed((): GlobalSearchGroup[] =>
        searchIndex(this.search_index(), this.search_query()));
    protected readonly search_group_labels: Readonly<Partial<Record<GlobalSearchGroupId, string>>> = {
        items: $localize`Objets`,
        ruins: $localize`Bâtiments`,
        citizens: $localize`Citoyens`
    };
    /** L'élément cherché n'est pas encore repéré : « + » peut l'ajouter. */
    protected readonly search_addable: Signal<boolean> = computed((): boolean => {
        const entry: GlobalSearchEntry | null = this.search_entry();
        if (!entry) return false;
        const id: number = +entry.key;
        switch (entry.group) {
            case 'items': return !this.spotted_item_ids().has(id);
            case 'ruins': return !this.options().spotted_ruin_ids.includes(id);
            default: return !this.options().spotted_citizen_ids.includes(id);
        }
    });
    /** Objets mis en valeur sur la carte : l'élément cherché, sinon le repérage. */
    protected readonly map_spotted_items: Signal<ReadonlySet<number>> = computed((): ReadonlySet<number> => {
        const entry: GlobalSearchEntry | null = this.search_entry();
        if (!entry) return this.spotted_item_ids();
        return entry.group === 'items' ? new Set<number>([+entry.key]) : NO_SPOTTED_ITEMS;
    });
    /** Cases mises en valeur pour elles-mêmes : celles de l'élément cherché, sinon celles du repérage. */
    protected readonly map_spotted_cells: Signal<ReadonlySet<number>> = computed((): ReadonlySet<number> => {
        const entry: GlobalSearchEntry | null = this.search_entry();
        if (!entry) return this.spotted_cell_ids();
        const ids: ReadonlySet<number> = new Set<number>([+entry.key]);
        switch (entry.group) {
            case 'ruins': return ruinCellIds(this.zone_cells(), ids);
            case 'citizens': return citizenCellIds(this.zone_cells(), ids, this.all_citizens());
            default: return NO_SPOTTED_CELLS;
        }
    });

    /** Signal : réassigné depuis onResize() (HostListener migré), lu par le propre template. */
    protected readonly is_gt_xs: WritableSignal<boolean> = signal(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-xs']));
    /** Assez large pour mettre le type de carte dans la barre d'outils plutôt que dans le panneau. */
    protected readonly is_gt_md: WritableSignal<boolean> = signal(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-md']));

    private readonly default_options: MapOptions = {
        map_type: 'digs',
        dig_mode: 'average',
        trash_mode: 'nb',
        trash_cut_animals: false,
        trash_load_batteries: false,
        trash_fill_water: false,
        show_scrut_zones: true,
        distances: [],
        zoom: MapComponent.ZOOM_DEFAULT,
        corners: sanitizeCorners(undefined),
        corners_version: CORNERS_VERSION,
        routes: DEFAULT_ROUTES_DISPLAY,
        spotted_item_uids: [],
        spotted_ruin_ids: [],
        spotted_citizen_ids: [],
        items_sort: DEFAULT_ITEMS_SORT_MODE,
        side_panel_width: MapComponent.PANEL_WIDTH_DEFAULT
    };

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    /** Rose du scrutateur, simple repère de l'interrupteur : pleine ou vide. */
    protected readonly ALL_SCRUT_ZONES: Dictionary<boolean> = Object.fromEntries(
        Direction.getAllValues<Direction>().map((direction: Direction): [string, boolean] => [direction.key, true]));
    protected readonly NO_SCRUT_ZONES: Dictionary<boolean> = {};
    /** Choix des coins, indexés par information : libellé, icône du jeu ou exemple de valeur. */
    protected readonly corner_views: Readonly<Record<CornerInfo, CornerInfoView>> = cornerInfoViews(moment.locale());
    /** Les mêmes, dans l'ordre du menu. */
    protected readonly corner_menu: readonly CornerInfoView[] = CORNER_INFO_OPTIONS.map((option: CornerInfoOption): CornerInfoView => this.corner_views[option.value]);
    /** Coin dont le menu est ouvert : posé au clic sur le quart de case, avant que le menu ne s'affiche. */
    protected readonly editing_corner: WritableSignal<CornerPosition> = signal('top_left');
    /** Les quatre coins du réglage, dans l'ordre de la case en quatre quarts du panneau. */
    protected readonly corner_fields: readonly CornerField[] = [
        { position: 'top_left', label: $localize`Haut gauche`, css_class: 'top-left' },
        { position: 'top_right', label: $localize`Haut droite`, css_class: 'top-right' },
        { position: 'bottom_left', label: $localize`Bas gauche`, css_class: 'bottom-left' },
        { position: 'bottom_right', label: $localize`Bas droite`, css_class: 'bottom-right' }
    ];

    /** Toujours défini (contrairement à map/all_ruins/all_items/all_citizens) : initialisé de façon
     * synchrone dans ngOnInit, avant le premier rendu — pas besoin d'un type `| undefined`. */
    protected readonly options: WritableSignal<MapOptions> = signal(this.default_options);

    /** Vue des options destinée aux cases. Elle ne change de référence que si une option qui
     *  modifie leur CONTENU a changé : sans cela, chaque cran de zoom marquerait les ~900
     *  mho-map-cell comme sales et rejouerait tous leurs pipes. */
    protected readonly cell_options: Signal<MapOptions> = computed((): MapOptions => this.options(), {
        equal: (previous: MapOptions, next: MapOptions): boolean => {
            return previous.map_type === next.map_type
                && previous.dig_mode === next.dig_mode
                && previous.trash_mode === next.trash_mode
                && previous.show_scrut_zones === next.show_scrut_zones
                && previous.distances === next.distances
                && previous.corners === next.corners;
        }
    });

    private readonly built_buildings: BuiltBuildingsService = inject(BuiltBuildingsService);
    /** Évolutions de la Décharge, chargées à la première ouverture de la carte « Décharge ». */
    protected readonly dump_upgrades: Signal<DumpUpgrades> = toSignal(
        toObservable(computed((): boolean => this.options().map_type === 'trash')).pipe(
            first((is_trash: boolean): boolean => is_trash),
            switchMap((): Observable<ReadonlyMap<string, number> | null> => this.built_buildings.builtLevels()),
            rxMap(dumpUpgradesOf)
        ),
        { initialValue: NO_DUMP }
    );

    /** Évolutions de la Décharge et transformations cochées ; la découpe exige la Boucherie. */
    protected readonly dump: Signal<DumpUpgrades> = computed((): DumpUpgrades => {
        const upgrades: DumpUpgrades = this.dump_upgrades();
        const options: MapOptions = this.options();
        return {
            ...upgrades,
            cut_animals: upgrades.butchery && options.trash_cut_animals,
            load_batteries: options.trash_load_batteries,
            fill_water: options.trash_fill_water
        };
    }, {
        equal: (previous: DumpUpgrades, next: DumpUpgrades): boolean => {
            return previous.level === next.level
                && previous.humidified === next.humidified
                && previous.butchery === next.butchery
                && previous.cut_animals === next.cut_animals
                && previous.load_batteries === next.load_batteries
                && previous.fill_water === next.fill_water;
        }
    });

    /** Légende du type de carte affiché : paliers et libellés du jeu, `null` sans légende. */
    protected readonly legend: Signal<readonly MapLegendEntry[] | null> = computed((): readonly MapLegendEntry[] | null => mapLegend(this.options().map_type, this.options().trash_mode));

    /** Disposition des coins pour le type de carte affiché, celle que le panneau modifie. */
    protected readonly current_corners: Signal<CornerLayout> = computed((): CornerLayout => this.options().corners[this.options().map_type]);

    /** La disposition du type affiché diffère-t-elle de celle d'origine ? Sinon, rien à réinitialiser. */
    protected readonly corners_are_custom: Signal<boolean> = computed((): boolean => {
        const map_type: MapType = this.options().map_type;
        const layout: CornerLayout = this.current_corners();
        return this.corner_fields.some((field: CornerField): boolean => layout[field.position] !== DEFAULT_CORNERS[map_type][field.position]);
    });

    protected readonly zoom_percent: Signal<number> = computed((): number => {
        return Math.round(this.options().zoom / MapComponent.ZOOM_DEFAULT * 100);
    });

    /** Onglet ouvert dans le panneau latéral. */
    protected readonly side_panel: WritableSignal<SidePanel> = signal('display');
    /** Panneau latéral ouvert, pour l'état pressé des boutons : posé aussitôt par les boutons, puis par
     *  `openedChange` (fermeture par la croix, le fond ou Échap). */
    protected readonly side_panel_opened: WritableSignal<boolean> = signal(false);
    /** Tracé dont la fiche est ouverte, mis en avant sur la carte. */
    protected readonly selected_route: WritableSignal<MapRouteKey | null> = signal(null);

    protected readonly routes_store: MapRoutesStore = inject(MapRoutesStore);
    protected readonly routes_status: Signal<MapRoutesStatus> = this.routes_store.status;
    /** Tracés réservés aux citoyens, vivants ou morts : un simple observateur n'a ni bouton ni onglet. */
    protected readonly routes_available: Signal<boolean> = inject(TownContextService).isCitizen;
    protected readonly route_editor: MapRouteEditor = inject(MapRouteEditor);
    /** Mode tracé : un clic sur la carte choisit une destination. */
    protected readonly route_editing: Signal<boolean> = this.route_editor.editing;

    /** Réglages des tracés seuls : `changeOptions` garde leur référence quand une autre option change, ce
     *  signal ne prévient donc personne à chaque cran de zoom et le calque ne recalcule rien. */
    private readonly routes_display: Signal<MapRoutesDisplay> = computed((): MapRoutesDisplay => this.options().routes);

    /** Tracés et itinéraires du jeu, groupés et colorés selon les réglages d'affichage. */
    protected readonly route_views: Signal<MapRouteView[]> = computed((): MapRouteView[] => {
        return buildRouteViews(this.routes_store.routes(), this.routes_store.game_routes(), this.map()?.day ?? 1, this.routes_display());
    });

    /** Tracés enregistrés à dessiner. En saisie, le tracé modifié est retiré (le brouillon le remplace) et les
     *  autres sont atténués. Ne dépend ni du zoom ni de la case survolée. */
    private readonly saved_route_drawings: Signal<readonly MapRouteDrawing[]> = computed((): readonly MapRouteDrawing[] => {
        if (!this.route_editing()) {
            return buildRouteDrawings(this.route_views(), this.selected_route());
        }
        const editing_key: MapRouteKey | null = this.route_editor.editing_key();
        const others: MapRouteView[] = this.route_views().filter((view: MapRouteView): boolean => view.key !== editing_key);
        return buildRouteDrawings(others, null).map((drawing: MapRouteDrawing): MapRouteDrawing => ({ ...drawing, dimmed: true }));
    });

    /** Ce que dessine le calque : ne dépend ni du zoom ni des autres options de la carte. */
    protected readonly route_drawings: Signal<readonly MapRouteDrawing[]> = computed((): readonly MapRouteDrawing[] => {
        if (this.viewing_past()) return [];
        const editor_drawings: MapRouteDrawing[] = this.route_editor.drawings();
        return editor_drawings.length ? [...this.saved_route_drawings(), ...editor_drawings] : this.saved_route_drawings();
    });

    /** Expéditions du jour : consignes par case (infobulle, détail, pastilles), réservées aux citoyens. */
    private readonly day_store: DayExpeditionsStore = inject(DayExpeditionsStore);

    /** Pastilles des cases à consignes, avec la voie et la couleur de leur tracé (cachées avec lui). */
    protected readonly order_badges: Signal<readonly MapOrderBadge[]> = computed((): readonly MapOrderBadge[] => {
        if (this.viewing_past()) return [];
        return buildOrderBadges(this.day_store.cell_orders(), this.route_drawings(), this.route_editor.draft()?.id ?? null);
    });

    /** Consignes du jour par tracé, pour sa fiche. */
    protected readonly route_order_counts: Signal<ReadonlyMap<number, RouteOrderCount>> = computed((): ReadonlyMap<number, RouteOrderCount> => {
        return routeOrderCounts(this.day_store.cell_orders());
    });

    private readonly theme_state: MapThemeStateService = inject(MapThemeStateService);
    /** Choix du sélecteur de thème : « Par défaut », puis les thèmes personnels. */
    protected readonly theme_choices: Signal<readonly ThemeChoice[]> = computed((): readonly ThemeChoice[] => [
        { value: null, label: $localize`Par défaut` },
        ...this.theme_state.themes().map((theme: MapThemeDTO): ThemeChoice => ({ value: theme.id, label: theme.name }))
    ]);
    /** Valeur du sélecteur correspondant au thème actif. */
    protected readonly theme_value: Signal<number | null> = computed((): number | null => this.theme_state.active().themeId);
    /** Identifiant de l'utilisateur connecté, pour le lien vers la page des thèmes. */
    protected readonly user_id: Signal<number | null> = computed((): number | null => getUserId());

    private readonly map_container: Signal<ElementRef<HTMLElement>> = viewChild.required('mapContainer', { read: ElementRef });
    /** Non requis : les tests remplacent mho-draw-map par une doublure, et la carte doit alors
     *  simplement ne rien faire plutôt que de lever. */
    private readonly draw_map: Signal<DrawMapComponent | undefined> = viewChild(DrawMapComponent);
    private readonly sidenav: Signal<MatSidenav | undefined> = viewChild<MatSidenav>('sidenav');
    private readonly sidenav_container: Signal<MatSidenavContainer | undefined> = viewChild(MatSidenavContainer);
    /** Lien venu de la page Expéditions : fiche d'un tracé (`?route=<id>`) ou saisie d'un nouveau (`?route=new`). */
    private readonly route_request: WritableSignal<number | 'new' | null> = signal(null);

    private readonly api_service: ApiService = inject(ApiService);
    private readonly town_service: TownService = inject(TownService);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly snackbar: SnackbarService = inject(SnackbarService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly zone: NgZone = inject(NgZone);
    private readonly injector: Injector = inject(Injector);
    private readonly router: Router = inject(Router);
    private readonly activated_route: ActivatedRoute = inject(ActivatedRoute);

    private zoom_persist_handle: ReturnType<typeof setTimeout> | undefined;
    private drag_origin: DragOrigin | null = null;
    private dragging: boolean = false;
    private panel_resize_origin: PanelResizeOrigin | null = null;

    /** Zoom à la molette : `passive: false` est indispensable pour neutraliser le zoom navigateur,
     *  et l'écoute reste hors d'Angular pour ne pas déclencher une détection à chaque cran inutile.
     *  Les navigateurs traduisant le pincement du pavé tactile en `ctrlKey + wheel`, le pincement
     *  est couvert par la même ligne. */
    private readonly onWheel: (event: WheelEvent) => void = (event: WheelEvent): void => {
        if (!event.ctrlKey) return;
        event.preventDefault();
        const direction: number = event.deltaY > 0 ? -1 : 1;
        const container: HTMLElement = this.map_container().nativeElement;
        const bounds: DOMRect = container.getBoundingClientRect();
        this.zone.run((): void => {
            this.setZoom(this.options().zoom + direction * MapComponent.ZOOM_STEP, {
                x: event.clientX - bounds.left,
                y: event.clientY - bounds.top
            });
        });
    };

    /** Glisser pour se déplacer. Le tactile est exclu : le défilement natif y est meilleur
     *  (inertie, rebond) et cohabite mal avec une capture de pointeur. */
    private readonly onPointerDown: (event: PointerEvent) => void = (event: PointerEvent): void => {
        // Remis à plat quoi qu'il arrive : un glisser terminé hors du conteneur n'a pas reçu son
        // `click`, et l'indicateur resté armé aurait étouffé le clic suivant.
        this.dragging = false;
        this.drag_origin = null;
        if (event.button !== 0 || event.pointerType === 'touch') return;
        const container: HTMLElement = this.map_container().nativeElement;
        this.drag_origin = {
            x: event.clientX,
            y: event.clientY,
            scroll_left: container.scrollLeft,
            scroll_top: container.scrollTop,
            pointer_id: event.pointerId
        };
        this.dragging = false;
    };

    private readonly onPointerMove: (event: PointerEvent) => void = (event: PointerEvent): void => {
        const origin: DragOrigin | null = this.drag_origin;
        if (!origin) return;

        const delta_x: number = event.clientX - origin.x;
        const delta_y: number = event.clientY - origin.y;
        if (!this.dragging && Math.hypot(delta_x, delta_y) < MapComponent.DRAG_THRESHOLD) return;

        const container: HTMLElement = this.map_container().nativeElement;
        if (!this.dragging) {
            this.dragging = true;
            container.classList.add('dragging');
            container.setPointerCapture(origin.pointer_id);
        }
        container.scrollLeft = origin.scroll_left - delta_x;
        container.scrollTop = origin.scroll_top - delta_y;
    };

    private readonly onPointerUp: () => void = (): void => {
        const container: HTMLElement = this.map_container().nativeElement;
        if (this.drag_origin && container.hasPointerCapture(this.drag_origin.pointer_id)) {
            container.releasePointerCapture(this.drag_origin.pointer_id);
        }
        this.drag_origin = null;
        container.classList.remove('dragging');
    };

    /** Un glisser se termine par un `click` sur la case de départ : on l'étouffe en capture pour
     *  ne pas ouvrir le détail d'une zone que personne ne visait. */
    private readonly onClickCapture: (event: MouseEvent) => void = (event: MouseEvent): void => {
        if (!this.dragging) return;
        this.dragging = false;
        event.stopPropagation();
        event.preventDefault();
    };

    public constructor() {
        // Potentiel des cases et position de la ville, pour la saisie des tracés.
        effect((): void => {
            this.route_editor.setMap(this.map());
        });

        // Objets repérés : critère du mode « objets repérés » des tracés.
        effect((): void => {
            this.route_editor.setSpottedItems(this.spotted_item_ids());
        });

        // Expéditions du jour de la ville affichée, une fois sa carte et les droits connus : réservées aux citoyens.
        effect((): void => {
            const map: Town | undefined = this.map();
            const map_id: number | null = this.routes_store.map_id();
            if (!map || map_id === null || this.viewing_past() || this.routes_store.status() !== 'loaded' || !this.routes_store.access()?.is_citizen) return;
            untracked((): void => this.day_store.load(map_id, map.day));
        });

        // Version passée : plus de saisie ni d'onglet Tracés, masqués avec leur bouton.
        effect((): void => {
            if (!this.viewing_past()) return;
            untracked((): void => {
                this.route_editor.cancel();
                if (this.side_panel() === 'routes') {
                    this.showSidePanel('display');
                }
            });
        });

        // Lien vers un tracé : appliqué une fois la carte, les tracés et le panneau prêts.
        effect((): void => {
            const request: number | 'new' | null = this.route_request();
            const sidenav: MatSidenav | undefined = this.sidenav();
            if (request === null || !sidenav || this.routes_store.status() !== 'loaded' || !this.map()) return;
            untracked((): void => this.applyRouteRequest(request, sidenav));
        });

        // Réglages des tracés disparus (supprimés, itinéraires du jeu effacés chaque nuit) : retirés une fois
        // les tracés de SA ville chargés. Une ville observée ne dit rien des tracés de la sienne.
        effect((): void => {
            if (this.routes_store.status() !== 'loaded' || !this.routes_store.access()?.is_current_town) return;
            const existing: Set<MapRouteKey> = new Set<MapRouteKey>(this.route_views().map((view: MapRouteView): MapRouteKey => view.key));
            const pruned: MapRoutesDisplay | null = pruneRoutesDisplay(this.routes_display(), existing);
            if (pruned) {
                this.changeOptions('routes', pruned);
            }
        });
    }

    /** Migré depuis `@HostListener('window:resize')` vers `host: {}` (voir décorateur ci-dessus). */
    protected onResize(): void {
        this.is_gt_xs.set(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-xs']));
        this.is_gt_md.set(this.breakpoint_observer.isMatched(BREAKPOINTS['gt-md']));
    }

    /** Échap en saisie de tracé : retire la dernière destination. Sauf si un menu, une fenêtre ou un champ
     *  l'a déjà pris pour lui. */
    protected onEscape(event: Event): void {
        if (!this.route_editing() || event.defaultPrevented) return;
        const target: EventTarget | null = event.target;
        if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
        this.route_editor.undo();
    }

    public ngOnInit(): void {
        this.my_groups_store.load();
        this.options.set(this.readStoredOptions());

        const requested: string | null = this.activated_route.snapshot.queryParamMap.get('route');
        if (requested === 'new') {
            this.route_request.set('new');
        } else if (requested && /^\d+$/.test(requested)) {
            this.route_request.set(Number(requested));
        }

        // mapId de la ville affichée : la sienne, ou celle observée (getTown() suit le contexte).
        const map_id: number | undefined = getTown()?.town_id;
        if (map_id) {
            this.routes_store.load(map_id);
        }

        this.map_requests
            .pipe(
                switchMap((request: MapRequest): Observable<unknown> => this.loadMap(request).pipe(
                    catchError((): Observable<never> => {
                        this.restoreSelection();
                        return EMPTY;
                    })
                )),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe();
        this.map_requests.next('open');
        this.api_service
            .getRuins()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (ruins: Ruin[]) => {
                    this.all_ruins.set(ruins);
                }
            });
        this.api_service
            .getItems()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (items: Item[]) => {
                    this.all_items.set(items);
                }
            });
        this.town_service
            .getCitizens()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (citizens: CitizenInfo): void => {
                    this.all_citizens.set(citizens.citizens);
                }
            });
    }

    public ngAfterViewInit(): void {
        const container: HTMLElement = this.map_container().nativeElement;
        this.zone.runOutsideAngular((): void => {
            container.addEventListener('wheel', this.onWheel, { passive: false });
            container.addEventListener('pointerdown', this.onPointerDown);
            container.addEventListener('pointermove', this.onPointerMove);
            container.addEventListener('pointerup', this.onPointerUp);
            container.addEventListener('pointercancel', this.onPointerUp);
            container.addEventListener('click', this.onClickCapture, { capture: true });
        });
        this.destroy_ref.onDestroy((): void => {
            container.removeEventListener('wheel', this.onWheel);
            container.removeEventListener('pointerdown', this.onPointerDown);
            container.removeEventListener('pointermove', this.onPointerMove);
            container.removeEventListener('pointerup', this.onPointerUp);
            container.removeEventListener('pointercancel', this.onPointerUp);
            container.removeEventListener('click', this.onClickCapture, { capture: true });
            clearTimeout(this.zoom_persist_handle);
        });
    }

    /** Sélectionne la dernière version d'un jour et charge son contenu. */
    protected selectDay(day: number): void {
        const of_day: HistoryVersion[] = this.versions().filter((version: HistoryVersion): boolean => version.day === day);
        if (of_day.length === 0) return;
        this.selected_day.set(day);
        replaceDeepLinkParams(this.router, { [DEEP_LINK_PARAMS.day]: day });
        this.selectVersion(of_day[of_day.length - 1].id);
    }

    /** Sélectionne une version et charge son contenu ; la plus récente se relit par la carte courante. */
    protected selectVersion(version_id: number): void {
        this.selected_version_id.set(version_id);
        this.map_requests.next(version_id === this.versions()[this.versions().length - 1]?.id ? 'latest' : version_id);
    }

    /** Zoom au bouton : ancré au centre de la zone visible, pour ne pas perdre ce qu'on regarde. */
    protected zoomBy(steps: number): void {
        const container: HTMLElement = this.map_container().nativeElement;
        this.setZoom(this.options().zoom + steps * MapComponent.ZOOM_STEP, {
            x: container.clientWidth / 2,
            y: container.clientHeight / 2
        });
    }

    /** Plus grande taille de case qui fasse tenir la ville entière dans la zone visible. */
    protected fitZoom(): void {
        const town: Town | undefined = this.map();
        if (!town) return;

        const container: HTMLElement = this.map_container().nativeElement;
        const available_width: number = container.clientWidth - MapComponent.FIT_MARGIN;
        const available_height: number = container.clientHeight - MapComponent.FIT_MARGIN;

        for (let size: number = MapComponent.ZOOM_MAX; size > MapComponent.ZOOM_MIN; size -= 1) {
            const axis: number = 2 * MapComponent.axisSize(size);
            if (town.map_width * size + axis <= available_width && town.map_height * size + axis <= available_height) {
                this.setZoom(size);
                return;
            }
        }
        this.setZoom(MapComponent.ZOOM_MIN);
    }

    /** Ramène la case où l'on se trouve en jeu au centre de la zone visible. */
    protected goToMyPosition(): void {
        this.draw_map()?.scrollToMyCell();
    }

    /** Reporte une case enregistrée dans les cases du compteur de zones ; en chaos, recharge la carte : des citoyens ont pu bouger. */
    protected onCellUpdated(updated: Cell): void {
        const town: Town | undefined = this.map();
        if (town?.is_chaos || town?.is_devasted) {
            this.map_requests.next('latest');
            return;
        }
        this.zone_cells.update((cells: Cell[] | undefined): Cell[] | undefined => cells?.map((cell: Cell): Cell => {
            return cell.x === updated.x && cell.y === updated.y ? updated : cell;
        }));
    }

    /** Ajoute une zone d'âmes marquée sur la case, puis recharge la carte. */
    protected onSoulZoneAdded(point: MapRoutePoint): void {
        this.town_service.addSoulZone(point.x, point.y)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (): void => this.map_requests.next('latest'),
                error: (): void => this.snackbar.errorSnackbar($localize`La zone d'âme n'a pas pu être ajoutée.`)
            });
    }

    /** Enregistre la présence de l'utilisateur sur la case, puis recharge la carte. */
    protected onMyPositionChanged(change: MyPositionChange): void {
        this.town_service.setMyPosition(change.x, change.y, change.present)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (): void => this.map_requests.next('latest'),
                error: (): void => this.snackbar.errorSnackbar($localize`Ta position n'a pas pu être enregistrée.`)
            });
    }

    /** Retire la zone d'âmes marquée sur la case, puis recharge la carte. */
    protected onSoulZoneRemoved(point: MapRoutePoint): void {
        this.town_service.removeSoulZone(point.x, point.y)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (): void => this.map_requests.next('latest'),
                error: (): void => this.snackbar.errorSnackbar($localize`La zone d'âme n'a pas pu être retirée.`)
            });
    }

    protected addSpottedItem(item_id: number): void {
        const uid: string | undefined = this.itemUid(item_id);
        if (uid && !this.spotted_item_uids().includes(uid)) {
            this.changeOptions('spotted_item_uids', [...this.spotted_item_uids(), uid]);
        }
    }

    /** Ouvre la gestion de mes groupes ; le menu du repérage suit ses changements. */
    protected openMyGroups(): void {
        this.dialog.open<MyGroupsDialogComponent, MyGroupsDialogData>(MyGroupsDialogComponent, { data: { items: this.all_items() ?? [] } });
    }

    /** Repère tous les objets du groupe qui ne le sont pas encore. */
    protected addSpottedGroup(key: string): void {
        const group: AddMenuGroup | undefined = this.spotted_item_groups().find((candidate: AddMenuGroup): boolean => candidate.key === key);
        if (!group) return;
        const uids: Set<string> = new Set<string>(this.spotted_item_uids());
        const added: string[] = group.items.map((item: Item): string => item.uid).filter((uid: string): boolean => !uids.has(uid));
        if (added.length > 0) {
            this.changeOptions('spotted_item_uids', [...this.spotted_item_uids(), ...added]);
        }
    }

    protected removeSpottedItem(item_id: number): void {
        const uid: string | undefined = this.itemUid(item_id);
        this.changeOptions('spotted_item_uids', this.spotted_item_uids().filter((spotted_uid: string): boolean => spotted_uid !== uid));
    }

    protected clearSpottedItems(): void {
        this.changeOptions('spotted_item_uids', []);
    }

    /** Efface tout le repérage : objets, bâtiments et citoyens. */
    protected clearSpotting(): void {
        this.changeOptions('spotted_item_uids', []);
        this.changeOptions('spotted_ruin_ids', []);
        this.changeOptions('spotted_citizen_ids', []);
    }

    /** Saisie du champ de recherche : un texte qui n'est plus celui de l'élément affiché l'efface. */
    protected onSearchInput(value: string): void {
        this.search_query.set(value);
        if (value !== this.search_entry()?.label) this.search_entry.set(null);
    }

    protected clearSearch(): void {
        this.search_query.set('');
        this.search_entry.set(null);
    }

    /** Choix d'une suggestion : elle remplace le repérage sur la carte. */
    protected chooseSearch(entry: GlobalSearchEntry): void {
        this.search_query.set(entry.label);
        this.search_entry.set(entry);
    }

    /** Libellé affiché dans le champ pour l'élément choisi. */
    protected readonly searchLabel: (entry: GlobalSearchEntry | string | null) => string =
        (entry: GlobalSearchEntry | string | null): string => typeof entry === 'string' ? entry : entry?.label ?? '';

    /** Ajoute l'élément cherché au repérage, puis efface la recherche pour montrer le repérage complet. */
    protected addSearchToSpotting(): void {
        const entry: GlobalSearchEntry | null = this.search_entry();
        if (!entry) return;
        const id: number = +entry.key;
        switch (entry.group) {
            case 'items':
                this.addSpottedItem(id);
                break;
            case 'ruins':
                this.changeOptions('spotted_ruin_ids', [...this.options().spotted_ruin_ids, id]);
                break;
            default:
                this.changeOptions('spotted_citizen_ids', [...this.options().spotted_citizen_ids, id]);
        }
        this.clearSearch();
    }

    /** Ouvre le formulaire de zone vierge. */
    protected startAddingDistance(): void {
        this.edited_distance = null;
        this.new_distance_option = distanceFormValue();
        this.distance_item_uids.set([]);
        this.distance_color_is_custom = false;
    }

    /** Ouvre le formulaire de zone sur une copie de la zone : rien ne change avant validation. */
    protected startEditingDistance(distance: Distance): void {
        this.edited_distance = distance;
        this.new_distance_option = distanceFormValue(distance);
        this.distance_item_uids.set(distance.item_uids ?? []);
        this.distance_color_is_custom = isCustomDistanceColor(this.new_distance_option.color);
    }

    /** Ajoute un objet aux objets à compter du formulaire. */
    protected addDistanceItem(item_id: number): void {
        const item: Item | undefined = this.all_items()?.find((candidate: Item): boolean => candidate.id === item_id);
        if (item) {
            this.distance_item_uids.update((uids: string[]): string[] => [...uids, item.uid]);
        }
    }

    /** Retire un objet des objets à compter du formulaire. */
    protected removeDistanceItem(item_id: number): void {
        const item: Item | undefined = this.all_items()?.find((candidate: Item): boolean => candidate.id === item_id);
        this.distance_item_uids.update((uids: string[]): string[] => uids.filter((uid: string): boolean => uid !== item?.uid));
    }

    /** Applique le choix de la liste des couleurs ; « Autre » part de la couleur courante si elle est précise. */
    protected changeDistanceColor(choice: string): void {
        this.distance_color_is_custom = choice === this.CUSTOM_DISTANCE_COLOR;
        if (!this.distance_color_is_custom) {
            this.new_distance_option.color = choice;
        } else if (!this.new_distance_option.color?.startsWith('#')) {
            this.new_distance_option.color = '#ffffff';
        }
    }

    /** Ajoute la zone du formulaire, ou remplace celle en cours de modification. */
    protected saveDistance(): void {
        const saved: Distance = { ...this.new_distance_option, value: +this.new_distance_option.value, item_uids: this.distance_item_uids() };
        /** On nettoie les options impossibles */
        if (saved.unit === 'km') {
            saved.round_trip = undefined;
        }

        const current_distances: Distance[] = [...this.options().distances];
        const edited_index: number = this.edited_distance ? this.findDistanceIndex(current_distances, this.edited_distance) : -1;
        const same_zone_index: number = this.findDistanceIndex(current_distances, saved);

        /** Si une autre zone a déjà cette distance, alors on ne change rien */
        if (same_zone_index >= 0 && same_zone_index !== edited_index) return;

        if (edited_index >= 0) {
            current_distances[edited_index] = saved;
        } else {
            current_distances.push(saved);
        }

        this.changeOptions('distances', current_distances);
    }

    /** Supprime la zone ouverte dans le formulaire de modification. */
    protected removeEditedDistance(): void {
        if (this.edited_distance) {
            this.removeDistanceFromList(this.edited_distance);
        }
    }

    protected removeDistanceFromList(distance_to_remove: Distance): void {

        const current_distances: Distance[] = [...this.options().distances];

        const index: number = this.findDistanceIndex(current_distances, distance_to_remove);

        /** Si il n'existe pas d'option absolument identique, alors on ne retire rien */
        if (index < 0) return;

        /** Sinon, on retire de la liste */
        current_distances.splice(index, 1);

        this.changeOptions('distances', current_distances);
    }

    /** Charge la carte demandée : à l'ouverture, la courante puis la liste des versions. */
    private loadMap(request: MapRequest): Observable<unknown> {
        if (request === 'open') {
            return this.town_service.getMap().pipe(
                tap((map: Town): void => this.showLatest(map)),
                switchMap((): Observable<HistoryVersion[]> => this.fetchVersions()),
                switchMap((): Observable<unknown> => this.linkedDayVersion())
            );
        }
        if (request === 'latest') {
            return this.town_service.getMap().pipe(tap((map: Town): void => this.showLatest(map)));
        }
        return this.loadVersion(request);
    }

    /** Charge une version passée ; si elle a disparu (compactée), recharge la liste et revient à la plus récente. */
    private loadVersion(version_id: number): Observable<unknown> {
        const town_id: number | undefined = getTown()?.town_id;
        if (town_id === undefined) {
            this.restoreSelection();
            return EMPTY;
        }
        return this.town_service.getMapVersion(town_id, version_id).pipe(
            switchMap((town: Town | null): Observable<unknown> => {
                if (town === null) {
                    return this.fetchVersions().pipe(
                        switchMap((): Observable<Town> => this.town_service.getMap()),
                        tap((map: Town): void => this.showLatest(map))
                    );
                }
                this.map.set(town);
                this.displayed_past_id.set(version_id);
                return of(undefined);
            })
        );
    }

    /** Dernière version du jour passé demandé par le lien de la page (`?day=`), s'il a des versions. */
    private linkedDayVersion(): Observable<unknown> {
        const day: number | null = linkedDay(this.router);
        const of_day: HistoryVersion[] = this.versions().filter((version: HistoryVersion): boolean => version.day === day);
        if (day === null || day === this.selected_day() || of_day.length === 0) {
            return EMPTY;
        }
        const version_id: number = of_day[of_day.length - 1].id;
        this.selected_day.set(day);
        this.selected_version_id.set(version_id);
        return this.loadVersion(version_id);
    }

    private showLatest(map: Town): void {
        this.map.set(map);
        this.displayed_past_id.set(null);
    }

    /** Recharge les versions et sélectionne la plus récente. */
    private fetchVersions(): Observable<HistoryVersion[]> {
        const town_id: number | undefined = getTown()?.town_id;
        if (town_id === undefined) return EMPTY;
        return this.town_service.getMapVersions(town_id).pipe(
            tap((versions: HistoryVersion[]): void => {
                this.versions.set(versions);
                if (versions.length > 0) {
                    const latest: HistoryVersion = versions[versions.length - 1];
                    this.selected_day.set(latest.day);
                    this.selected_version_id.set(latest.id);
                }
            })
        );
    }

    /** Remet jour et version sélectionnés sur la version affichée, après un chargement en erreur. */
    private restoreSelection(): void {
        const displayed_id: number | undefined = this.displayed_past_id() ?? this.versions()[this.versions().length - 1]?.id;
        const displayed: HistoryVersion | undefined = this.versions().find((version: HistoryVersion): boolean => version.id === displayed_id);
        if (displayed) {
            this.selected_day.set(displayed.day);
            this.selected_version_id.set(displayed.id);
        }
    }

    /** Uid d'un objet du référentiel : les menus d'ajout et de retrait émettent son id. */
    private itemUid(item_id: number): string | undefined {
        return this.all_items()?.find((item: Item): boolean => item.id === item_id)?.uid;
    }

    /** Une zone est identifiée par sa distance : l'apparence et les objets peuvent changer. */
    private findDistanceIndex(distances: Distance[], searched: Distance): number {
        return distances.findIndex((distance: Distance): boolean => {
            return distance.unit === searched.unit
                && +distance.value === +searched.value
                && distance.round_trip === searched.round_trip;
        });
    }

    /** Remplace l'objet d'options au lieu de le muter : `cell_options` compare les champs de
     *  l'ancienne et de la nouvelle valeur, une mutation sur place les rendrait identiques et
     *  les cases ne seraient jamais rafraîchies. */
    protected changeOptions<K extends keyof MapOptions>(key: K, value: MapOptions[K]): void {
        const next: MapOptions = { ...this.options(), [key]: value };
        this.options.set(next);
        localStorage.setItem(MapComponent.STORAGE_KEY, JSON.stringify(next));
    }

    /** Active le choix du sélecteur : l'état et la persistance sont ceux du service, pas de MAP_OPTIONS. */
    protected changeTheme(theme_id: number | null): void {
        this.theme_state.setActive({ themeId: theme_id });
    }

    /** Change l'information d'un coin, pour le type de carte affiché seulement. */
    protected changeCorner(position: CornerPosition, info: CornerInfo): void {
        const map_type: MapType = this.options().map_type;
        const layout: CornerLayout = { ...this.options().corners[map_type], [position]: info };
        this.changeOptions('corners', { ...this.options().corners, [map_type]: layout });
    }

    /** Rend au type de carte affiché sa disposition d'origine. */
    protected resetCorners(): void {
        const map_type: MapType = this.options().map_type;
        this.changeOptions('corners', { ...this.options().corners, [map_type]: { ...DEFAULT_CORNERS[map_type] } });
    }

    /** Bouton de la barre d'outils : ouvre le panneau sur cet onglet, ou le ferme s'il y est déjà. */
    protected toggleSidePanel(sidenav: MatSidenav, panel: SidePanel): void {
        if (sidenav.opened && this.side_panel() === panel) {
            sidenav.close();
            this.onSidePanelOpenedChange(false);
            return;
        }
        this.showSidePanel(panel);
        sidenav.open();
        this.side_panel_opened.set(true);
    }

    /** Hors de l'onglet « Tracés », plus de fiche ouverte : le tracé choisi cesse d'être mis en avant. */
    protected showSidePanel(panel: SidePanel): void {
        this.side_panel.set(panel);
        if (panel !== 'routes') {
            this.selected_route.set(null);
        }
    }

    /** Début du glisser de la poignée du volet. */
    protected startPanelResize(event: PointerEvent): void {
        event.preventDefault();
        (<HTMLElement>event.currentTarget).setPointerCapture?.(event.pointerId);
        this.panel_resize_origin = { x: event.clientX, width: this.options().side_panel_width };
    }

    /** Le volet est à droite : tirer vers la gauche l'élargit. Enregistré seulement au lâcher. */
    protected resizePanel(event: PointerEvent): void {
        const origin: PanelResizeOrigin | null = this.panel_resize_origin;
        if (origin === null) return;
        // Le CSS plafonne le volet à 85vw : au-delà, la poignée ne suivrait plus le pointeur.
        const max: number = Math.min(MapComponent.PANEL_WIDTH_MAX, Math.round(window.innerWidth * 0.85));
        const width: number = Math.min(max, Math.max(MapComponent.PANEL_WIDTH_MIN, Math.round(origin.width + origin.x - event.clientX)));
        if (width === this.options().side_panel_width) return;
        this.options.set({ ...this.options(), side_panel_width: width });
        // En mode « side », la marge de la carte n'est recalculée que sur demande.
        afterNextRender((): void => this.sidenav_container()?.updateContentMargins(), { injector: this.injector });
    }

    protected endPanelResize(): void {
        if (this.panel_resize_origin === null) return;
        this.panel_resize_origin = null;
        localStorage.setItem(MapComponent.STORAGE_KEY, JSON.stringify(this.options()));
    }

    protected onSidePanelOpenedChange(opened: boolean): void {
        this.side_panel_opened.set(opened);
        if (!opened) {
            this.selected_route.set(null);
        }
    }

    protected toggleRouteVisibility(key: MapRouteKey): void {
        this.changeOptions('routes', toggleShown(this.options().routes, key));
    }

    protected hideAllRoutes(): void {
        this.changeOptions('routes', hideAll(this.options().routes));
    }

    protected toggleRouteGroup(group: MapRouteGroup): void {
        this.changeOptions('routes', toggleExpanded(this.options().routes, group));
    }

    protected changePersonalColor(change: MapRoutePersonalColor): void {
        this.changeOptions('routes', setPersonalColor(this.options().routes, change.key, change.color));
    }

    protected startNewRoute(sidenav: MatSidenav): void {
        this.route_editor.startNew();
        this.enterRouteEditing(sidenav);
    }

    protected editRoute(route: MapRoute, sidenav: MatSidenav): void {
        this.route_editor.startEdit(route);
        this.enterRouteEditing(sidenav);
    }

    /** Saisie terminée : le tracé enregistré est mis en avant, sa fiche ouverte. */
    protected onRouteEditorClosed(key: MapRouteKey | null): void {
        if (key !== null) {
            this.revealRoute(key);
        }
        this.selected_route.set(key);
    }

    /** Bandeau de saisie : rouvre le panneau sur l'éditeur (sur mobile, il couvre la carte pendant la saisie). */
    protected openRouteEditor(sidenav: MatSidenav): void {
        this.showSidePanel('routes');
        sidenav.open();
        this.side_panel_opened.set(true);
    }

    protected onCellPicked(pick: MapCellPick): void {
        this.route_editor.pick(pick, pick.touch);
    }

    protected onCellHovered(point: MapRoutePoint | null): void {
        this.route_editor.hover(point);
    }

    protected deleteRoute(route: MapRoute): void {
        this.dialog
            .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
                data: {
                    title: $localize`Supprimer le tracé`,
                    text: route.linked_parts.length
                        ? $localize`Le tracé « ${route.label}:label: » sera supprimé. Les expéditions qui le suivent le perdront, leurs consignes restent.`
                        : $localize`Le tracé « ${route.label}:label: » sera supprimé.`
                }
            })
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(async (confirm: boolean | undefined): Promise<void> => {
                if (!confirm) return;
                try {
                    await this.routes_store.deleteRoute(route.id);
                    if (this.selected_route() === mapRouteKey('mho', route.id)) {
                        this.selected_route.set(null);
                    }
                } catch {
                    this.snackbar.errorSnackbar($localize`Le tracé n'a pas pu être supprimé.`);
                }
            });
    }

    /** « Copier dans MHO » : le tracé créé est mis en avant, sa fiche ouverte. */
    protected async copyGameRoute(game_route: MapRouteGame): Promise<void> {
        try {
            const route: MapRoute = await this.routes_store.copyGameRoute(game_route.id);
            const key: MapRouteKey = mapRouteKey('mho', route.id);
            this.revealRoute(key);
            this.selected_route.set(key);
        } catch {
            this.snackbar.errorSnackbar($localize`L'itinéraire n'a pas pu être copié.`);
        }
    }

    /** « Dupliquer » : la copie est enregistrée aussitôt, affichée et mise en avant, sans ouvrir l'éditeur. */
    protected async duplicateRoute(route: MapRoute): Promise<void> {
        const suffix: string = ` ${$localize`(copie)`}`;
        // L'API compte en unités UTF-16 : on retire des caractères entiers jusqu'à tenir.
        const chars: string[] = Array.from(route.label);
        while (chars.join('').length + suffix.length > MAP_ROUTE_LABEL_MAX_LENGTH) {
            chars.pop();
        }
        const label: string = `${chars.join('')}${suffix}`;
        try {
            const copy: MapRoute = await this.routes_store.saveRoute(route.toCopyRequestDto(label));
            const key: MapRouteKey = mapRouteKey('mho', copy.id);
            this.revealRoute(key);
            this.selected_route.set(key);
        } catch {
            this.snackbar.errorSnackbar($localize`Le tracé n'a pas pu être dupliqué.`);
        }
    }

    /** « Changer pour tous » : la couleur commune est enregistrée avec le tracé. */
    protected async changeCommonColor(change: MapRouteCommonColor): Promise<void> {
        if (change.route.color === change.color) return;
        try {
            await this.routes_store.saveRoute({ ...change.route.toRequestDto(), color: change.color });
        } catch (error: unknown) {
            this.snackbar.errorSnackbar(isHubConflictError(error)
                ? $localize`Le tracé vient d'être modifié par quelqu'un d'autre : réessayez.`
                : $localize`La couleur n'a pas pu être changée.`);
        }
    }

    /**
     * Lien venu de la page Expéditions, appliqué une seule fois puis retiré de l'adresse : fiche du tracé (affiché
     * s'il était masqué), ou saisie d'un nouveau tracé. Sur mobile, le panneau, qui couvrirait la carte, reste fermé.
     */
    private applyRouteRequest(request: number | 'new', sidenav: MatSidenav): void {
        this.route_request.set(null);
        void this.router.navigate([], { relativeTo: this.activated_route, queryParams: { route: null }, queryParamsHandling: 'merge', replaceUrl: true });
        if (request === 'new') {
            if (!this.routes_store.access()?.can_create) return;
            this.openRoutesPanel(sidenav);
            this.startNewRoute(sidenav);
            return;
        }
        if (!this.routes_store.routes().some((route: MapRoute): boolean => route.id === request)) return;
        const key: MapRouteKey = mapRouteKey('mho', request);
        this.revealRoute(key);
        this.openRoutesPanel(sidenav);
        this.selected_route.set(key);
    }

    /** Affiche le tracé et déplie son groupe du panneau, pour qu'il soit visible dans la liste. */
    private revealRoute(key: MapRouteKey): void {
        const group: MapRouteGroup | undefined = this.route_views().find((view: MapRouteView): boolean => view.key === key)?.group;
        const display: MapRoutesDisplay = showRoute(this.options().routes, key);
        this.changeOptions('routes', group ? expandGroup(display, group) : display);
    }

    private openRoutesPanel(sidenav: MatSidenav): void {
        this.showSidePanel('routes');
        if (this.is_gt_xs()) {
            sidenav.open();
            this.side_panel_opened.set(true);
        }
    }

    /** Sur mobile, le panneau couvrirait la carte : il se ferme, le bandeau de saisie permet d'y revenir. */
    private enterRouteEditing(sidenav: MatSidenav): void {
        this.selected_route.set(null);
        if (!this.is_gt_xs()) {
            sidenav.close();
            this.side_panel_opened.set(false);
        }
    }

    /**
     * @param value taille de case visée, bornée
     * @param anchor point de la zone visible à garder sous le curseur ; le centre par défaut
     */
    private setZoom(value: number, anchor?: ZoomAnchor): void {
        const previous: number = this.options().zoom;
        const zoom: number = MapComponent.clampZoom(value);
        if (zoom === previous) return;

        this.options.set({ ...this.options(), zoom });

        if (anchor) {
            const container: HTMLElement = this.map_container().nativeElement;
            const ratio: number = zoom / previous;
            const next_left: number = (container.scrollLeft + anchor.x) * ratio - anchor.x;
            const next_top: number = (container.scrollTop + anchor.y) * ratio - anchor.y;
            // La grille n'a sa nouvelle taille qu'une fois la vue rendue : corriger le
            // défilement tout de suite le ferait contre l'ancienne hauteur.
            afterNextRender((): void => {
                container.scrollLeft = next_left;
                container.scrollTop = next_top;
            }, { injector: this.injector });
        }

        clearTimeout(this.zoom_persist_handle);
        this.zoom_persist_handle = setTimeout((): void => {
            localStorage.setItem(MapComponent.STORAGE_KEY, JSON.stringify(this.options()));
        }, MapComponent.ZOOM_PERSIST_DELAY);
    }

    /** Fusionne les options stockées avec les valeurs par défaut : une option ajoutée après coup
     *  est ainsi rétro-remplie, et une entrée corrompue ne casse plus la page. */
    private readStoredOptions(): MapOptions {
        let stored: Partial<MapOptions>;
        try {
            stored = <Partial<MapOptions>>JSON.parse(localStorage.getItem(MapComponent.STORAGE_KEY) ?? '{}');
        } catch {
            stored = {};
        }
        const merged: MapOptions = { ...this.default_options, ...stored };
        merged.zoom = MapComponent.clampZoom(merged.zoom);
        // Sans version enregistrée, les dispositions datent de la version 1.
        merged.corners = sanitizeCorners(stored.corners, stored.corners_version ?? 1);
        merged.corners_version = CORNERS_VERSION;
        merged.routes = sanitizeRoutesDisplay(stored.routes);
        merged.spotted_item_uids = sanitizeSpottedItemUids(stored.spotted_item_uids);
        merged.spotted_ruin_ids = sanitizeSpottedIds(stored.spotted_ruin_ids);
        merged.show_scrut_zones = typeof stored.show_scrut_zones === 'boolean' ? stored.show_scrut_zones : true;
        // Ancien choix zone par zone, remplacé par l'interrupteur.
        delete (<{ displayed_scrut_zone?: unknown }>merged).displayed_scrut_zone;
        merged.spotted_citizen_ids = sanitizeSpottedIds(stored.spotted_citizen_ids);
        merged.items_sort = sanitizeItemsSortMode(stored.items_sort);
        merged.side_panel_width = MapComponent.sanitizePanelWidth(merged.side_panel_width, MapComponent.PANEL_WIDTH_DEFAULT);
        return merged;
    }

    private static clampZoom(value: number): number {
        if (!Number.isFinite(value)) return MapComponent.ZOOM_DEFAULT;
        return Math.min(MapComponent.ZOOM_MAX, Math.max(MapComponent.ZOOM_MIN, Math.round(value)));
    }

    /** Largeur bornée ; une valeur stockée hors bornes ou illisible retombe sur `fallback`. */
    private static sanitizePanelWidth(value: number, fallback: number): number {
        if (!Number.isFinite(value)) return fallback;
        if (value < MapComponent.PANEL_WIDTH_MIN || value > MapComponent.PANEL_WIDTH_MAX) return fallback;
        return Math.round(value);
    }

    /** Doit rester le pendant exact du `clamp()` posé sur `--mho-axis` dans draw-map.component.scss. */
    private static axisSize(cell: number): number {
        return Math.min(28, Math.max(16, cell * 0.6));
    }
}

interface DragOrigin {
    x: number;
    y: number;
    scroll_left: number;
    scroll_top: number;
    pointer_id: number;
}

interface PanelResizeOrigin {
    x: number;
    width: number;
}

interface ZoomAnchor {
    x: number;
    y: number;
}

interface ThemeChoice {
    value: number | null;
    label: string;
}

interface CornerField {
    position: CornerPosition;
    label: string;
    /** Classe du quart de case : elle l'aligne vers son coin. */
    css_class: string;
}

type SidePanel = 'display' | 'routes';

/** Chargement de la carte : ouverture (courante + versions), retour à la courante, ou version passée par id. */
type MapRequest = 'open' | 'latest' | number;

export interface MapOptions {
    map_type: MapType;
    dig_mode: 'max' | 'average';
    trash_mode: 'nb' | 'def';
    /** Carte « Décharge » : animaux comptés découpés à la Boucherie. */
    trash_cut_animals: boolean;
    /** Carte « Décharge » : armes à piles comptées chargées. */
    trash_load_batteries: boolean;
    /** Carte « Décharge » : armes à eau comptées remplies. */
    trash_fill_water: boolean;
    /** Filets entre les zones du scrutateur, toutes à la fois. */
    show_scrut_zones: boolean;
    distances: Distance[];
    /** Côté d'une case, en pixels. */
    zoom: number;
    /** Information affichée dans chaque coin des cases, par type de carte. */
    corners: CornerLayouts;
    /** Version des dispositions par défaut sous laquelle `corners` a été enregistré (voir CORNERS_VERSION). */
    corners_version: number;
    /** Tracés masqués, couleurs « pour moi seulement », jours précédents. */
    routes: MapRoutesDisplay;
    /** Objets repérés sur la carte, par uid. Hors de `cell_options` : les cases les reçoivent par leur propre entrée. */
    spotted_item_uids: string[];
    /** Bâtiments repérés, par id (les bâtiments n'ont pas d'uid côté site). */
    spotted_ruin_ids: number[];
    /** Citoyens repérés, par id : ceux d'une autre ville ne correspondent à aucune case. */
    spotted_citizen_ids: number[];
    /** Tri des menus d'ajout d'objets de la carte (repérage, zones) : par catégorie ou par quantité sur la carte. */
    items_sort: ItemsSortMode;
    /** Largeur du volet de droite, en pixels. */
    side_panel_width: number;
}

export type DistanceBorderStyle = 'dashed' | 'dotted' | 'solid';

export interface Distance {
    value: number;
    unit: 'km' | 'pa';
    round_trip?: boolean;
    /** Couleur CSS de la bordure ; absente sur les zones enregistrées avant ce réglage. */
    color?: string;
    border_style?: DistanceBorderStyle;
    /** Objets à compter : uid et non id, les ids du jeu pouvant changer entre deux imports. */
    item_uids?: string[];
}
