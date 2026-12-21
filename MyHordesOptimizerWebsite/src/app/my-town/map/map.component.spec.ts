import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import {
    ANIMATION_MODULE_TYPE,
    ChangeDetectionStrategy,
    Component,
    DebugElement,
    input,
    InputSignal,
    output,
    OutputEmitterRef,
    signal,
    WritableSignal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import moment from 'moment';
import { BehaviorSubject, Observable, of, throwError } from 'rxjs';
import type { Mock } from 'vitest';

import { MapRouteDTO, MapRouteRequestDTO } from '../../_abstract_model/dto/map-route.dto';
import { MapThemeActiveDTO, MapThemeDTO } from '../../_abstract_model/dto/map-theme.dto';
import { ApiService } from '../../_abstract_model/services/api.service';
import { BuiltBuildingsService } from '../../_abstract_model/services/built-buildings.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { Category } from '../../_abstract_model/types/category.class';
import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../_abstract_model/types/citizen-info.class';
import { Expedition } from '../../_abstract_model/types/expedition.class';
import { ExpeditionOrder } from '../../_abstract_model/types/expedition-order.class';
import { ExpeditionPart } from '../../_abstract_model/types/expedition-part.class';
import { Item } from '../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../_abstract_model/types/item-count-short.class';
import { MapRoute, MapRoutePoint } from '../../_abstract_model/types/map-route.class';
import { MapRouteGame } from '../../_abstract_model/types/map-route-game.class';
import { MapRouteAccess } from '../../_abstract_model/types/map-routes.class';
import { Me } from '../../_abstract_model/types/me.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { SoulZones } from '../../_abstract_model/types/soul-zones.class';
import { Town } from '../../_abstract_model/types/town.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { MapThemeStateService } from '../../_core/services/map-theme-state.service';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown, setUser } from '../../_core/utilities/localstorage.util';
import { ConfirmDialogComponent } from '../../_shared/confirm-dialog/confirm-dialog.component';
import { HistoryVersion } from '../../_shared/version-selector/history-version.interface';
import { DrawMapComponent, MapCellPick, MyPositionChange } from './draw-map/draw-map.component';
import { DumpUpgrades, NO_DUMP } from './draw-map/map-cell/pipes/trash-value.pipe';
import { Distance, MapComponent, MapOptions } from './map.component';
import { DEFAULT_CORNERS } from './map-corners';
import { DayExpeditionsStore } from './map-orders/day-expeditions.store';
import { buildCellOrderIndex, CellOrderIndex } from './map-orders/map-cell-orders';
import { MapOrderBadge } from './map-orders/map-order-badges';
import { MapRouteEditor } from './map-routes/map-route-editor';
import { MapRouteDrawing } from './map-routes/map-route-views';
import { MapRoutesStatus, MapRoutesStore } from './map-routes/map-routes.store';

/** Remplace mho-draw-map : capture les entrées reçues sans instancier la grille de carte réelle (MatDialog/TownContextService). */
@Component({ selector: 'mho-draw-map', template: '', changeDetection: ChangeDetectionStrategy.OnPush,
             standalone: true })
class DrawMapStubComponent {
    public readonly map: InputSignal<Town | undefined> = input();
    public readonly allItems: InputSignal<Item[] | undefined> = input();
    public readonly allRuins: InputSignal<Ruin[] | undefined> = input();
    public readonly allCitizens: InputSignal<Citizen[] | undefined> = input();
    public readonly options: InputSignal<MapOptions | undefined> = input();
    public readonly zoom: InputSignal<number | undefined> = input();
    public readonly routes: InputSignal<readonly MapRouteDrawing[]> = input<readonly MapRouteDrawing[]>([]);
    public readonly orderBadges: InputSignal<readonly MapOrderBadge[]> = input<readonly MapOrderBadge[]>([]);
    public readonly routeEditing: InputSignal<boolean> = input<boolean>(false);
    public readonly readOnly: InputSignal<boolean> = input<boolean>(false);
    public readonly cellPicked: OutputEmitterRef<MapCellPick> = output();
    public readonly cellHovered: OutputEmitterRef<MapRoutePoint | null> = output();
    public readonly editedCells: InputSignal<ReadonlySet<string>> = input<ReadonlySet<string>>(new Set<string>());
    public readonly cellCut: OutputEmitterRef<MapRoutePoint> = output();
    public readonly cellUpdated: OutputEmitterRef<Cell> = output();
    public readonly soulZones: InputSignal<SoulZones | null> = input<SoulZones | null>(null);
    public readonly soulZoneAdded: OutputEmitterRef<MapRoutePoint> = output();
    public readonly soulZoneRemoved: OutputEmitterRef<MapRoutePoint> = output();
    public readonly myPositionChanged: OutputEmitterRef<MyPositionChange> = output();
    public readonly spottedItems: InputSignal<ReadonlySet<number>> = input<ReadonlySet<number>>(new Set<number>());
    public readonly spottedCells: InputSignal<ReadonlySet<number>> = input<ReadonlySet<number>>(new Set<number>());
    public readonly dump: InputSignal<DumpUpgrades | undefined> = input();
}

/** Remplace MapRoutesStore : pas de hub SignalR ni d'appel HTTP, des signaux pilotés par le test. */
class MapRoutesStoreStub {
    public readonly map_id: WritableSignal<number | null> = signal(null);
    public readonly status: WritableSignal<MapRoutesStatus> = signal('idle');
    public readonly access: WritableSignal<MapRouteAccess | null> = signal(null);
    public readonly routes: WritableSignal<readonly MapRoute[]> = signal([]);
    public readonly game_routes: WritableSignal<readonly MapRouteGame[]> = signal([]);
    public readonly load: (map_id: number) => void = vi.fn();
    public readonly saveRoute: (request: MapRouteRequestDTO) => Promise<MapRoute> = vi.fn((request: MapRouteRequestDTO): Promise<MapRoute> => {
        return Promise.resolve(newRoute(request.id ?? 7, request.label));
    });
    public readonly deleteRoute: (route_id: number) => Promise<void> = vi.fn((): Promise<void> => Promise.resolve());
    public readonly reloadRoute: (route_id: number) => Promise<MapRoute | null> = vi.fn((): Promise<MapRoute | null> => Promise.resolve(null));
    public readonly copyGameRoute: (game_route_id: number) => Promise<MapRoute> = vi.fn((): Promise<MapRoute> => {
        const copy: MapRoute = newRoute(20, 'Lac');
        this.routes.update((routes: readonly MapRoute[]): readonly MapRoute[] => [...routes, copy]);
        return Promise.resolve(copy);
    });

    public loaded(routes: MapRoute[], access: MapRouteAccess = { is_citizen: true, is_current_town: true, can_create: true }): void {
        this.access.set(access);
        this.routes.set(routes);
        this.status.set('loaded');
    }
}

/** Remplace DayExpeditionsStore : pas de hub ni d'appel HTTP. */
class DayExpeditionsStoreStub {
    public readonly expeditions: WritableSignal<readonly Expedition[]> = signal([]);
    public readonly cell_orders: WritableSignal<CellOrderIndex> = signal(new Map());
    public readonly load: (map_id: number, day: number) => void = vi.fn();

    public loaded(expeditions: Expedition[]): void {
        this.expeditions.set(expeditions);
        this.cell_orders.set(buildCellOrderIndex(expeditions));
    }
}

function newRoute(id: number, label: string, is_ready: boolean = true): MapRoute {
    const dto: MapRouteDTO = {
        id, label, color: 'teal', authorId: 1, authorName: 'Zerah', isPrivate: false, isEditableByAll: true, sharedUserIds: [],
        cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }], stops: [], length: 1, version: 0, canEdit: true, linkedParts: [], lastUpdateInfo: null, isReady: is_ready
    };
    return new MapRoute(dto);
}

function newTown(): Town {
    const town: Town = new Town();
    town.town_x = 0;
    town.town_y = 0;
    town.map_width = 1;
    town.cells = [];
    return town;
}

class MapThemeStateStub {
    public readonly themes: WritableSignal<MapThemeDTO[]> = signal<MapThemeDTO[]>([]);
    public readonly active: WritableSignal<MapThemeActiveDTO> = signal<MapThemeActiveDTO>({ themeId: null });
    public readonly setActive: Mock = vi.fn();
}

describe('MapComponent', (): void => {
    let fixture: ComponentFixture<MapComponent>;
    let apiService: ApiService;
    let townService: TownService;
    let breakpointObserver: BreakpointObserver;
    let routesStore: MapRoutesStoreStub;
    let dayStore: DayExpeditionsStoreStub;
    let themeState: MapThemeStateStub;

    beforeEach(async (): Promise<void> => {
        localStorage.removeItem('MAP_OPTIONS');
        routesStore = new MapRoutesStoreStub();
        dayStore = new DayExpeditionsStoreStub();
        themeState = new MapThemeStateStub();

        await TestBed.configureTestingModule({
            imports: [MapComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: MapRoutesStore, useValue: routesStore },
                { provide: DayExpeditionsStore, useValue: dayStore },
                { provide: MapThemeStateService, useValue: themeState },
                provideRouter([])
            ]
        })
            .overrideComponent(MapComponent, {
                remove: { imports: [DrawMapComponent] },
                add: { imports: [DrawMapStubComponent] }
            })
            .compileComponents();

        apiService = TestBed.inject(ApiService);
        townService = TestBed.inject(TownService);
        breakpointObserver = TestBed.inject(BreakpointObserver);
        // jsdom n'implémente pas ResizeObserver (contrairement à Chrome sous Karma) : mhoScrollAura
        // (utilisé par ce template) en a besoin dans ngAfterViewInit, sans quoi la création du
        // composant lève systématiquement une ReferenceError, y compris hors de tout test fakeAsync.
        vi.stubGlobal('ResizeObserver', class {
            public observe(): void {}
            public unobserve(): void {}
            public disconnect(): void {}
        });
        vi.useFakeTimers();
    });

    afterEach((): void => {
        localStorage.removeItem('MAP_OPTIONS');
        setTown(null);
        setUser(null);
        vi.useRealTimers();
        vi.unstubAllGlobals();
    });

    function create(is_gt_xs: boolean = true): void {
        vi.spyOn(breakpointObserver, 'isMatched').mockReturnValue(is_gt_xs);
        vi.spyOn(townService, 'getMap').mockReturnValue(of());
        vi.spyOn(apiService, 'getRuins').mockReturnValue(of());
        vi.spyOn(apiService, 'getItems').mockReturnValue(of());
        vi.spyOn(townService, 'getCitizens').mockReturnValue(of());
        fixture = TestBed.createComponent(MapComponent);
    }

    function drawMapStub(): DrawMapStubComponent {
        return fixture.debugElement.query((de: DebugElement): boolean => de.componentInstance instanceof DrawMapStubComponent).componentInstance;
    }

    /** Un segment du contrôle « Type de carte », repéré par son libellé. */
    function mapTypeToggle(label: string): HTMLElement {
        const toggles: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('.mho-map-seg mat-button-toggle'));
        return toggles.find((toggle: HTMLElement): boolean => !!toggle.textContent?.includes(label)) as HTMLElement;
    }

    function clickMapType(label: string): void {
        (mapTypeToggle(label).querySelector('button') as HTMLButtonElement).click();
        fixture.detectChanges();
    }

    /** Les boutons de zoom sont repérés par le nom de leur icône Material : c'est ce que voit
     *  l'utilisateur, et cela ne dépend pas de leur position dans la barre d'outils. */
    function zoomButton(icon: string): HTMLButtonElement {
        const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.mho-map-tools button'));
        return buttons.find((button: HTMLButtonElement): boolean => button.textContent?.trim() === icon) as HTMLButtonElement;
    }

    it('passes undefined map/items/ruins/citizens to draw-map before the API calls resolve', (): void => {
        create();
        fixture.detectChanges();

        const stub: DrawMapStubComponent = drawMapStub();
        expect(stub.map()).toBeUndefined();
        expect(stub.allItems()).toBeUndefined();
        expect(stub.allRuins()).toBeUndefined();
        expect(stub.allCitizens()).toBeUndefined();
    });

    describe('soul zones', (): void => {
        beforeEach((): void => {
            create();
            (townService.getMap as Mock).mockReturnValue(of(newTown()));
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
            (townService.getMap as Mock).mockClear();
        });

        it('adds the zone then reloads the map', (): void => {
            const add: Mock = vi.spyOn(townService, 'addSoulZone').mockReturnValue(of(undefined)) as unknown as Mock;

            drawMapStub().soulZoneAdded.emit({ x: 4, y: 5 });

            expect(add).toHaveBeenCalledWith(4, 5);
            expect(townService.getMap).toHaveBeenCalledTimes(1);
        });

        it('removes the zone then reloads the map', (): void => {
            const remove: Mock = vi.spyOn(townService, 'removeSoulZone').mockReturnValue(of(undefined)) as unknown as Mock;

            drawMapStub().soulZoneRemoved.emit({ x: 4, y: 5 });

            expect(remove).toHaveBeenCalledWith(4, 5);
            expect(townService.getMap).toHaveBeenCalledTimes(1);
        });

        it('sets my position then reloads the map', (): void => {
            const set: Mock = vi.spyOn(townService, 'setMyPosition').mockReturnValue(of(undefined)) as unknown as Mock;

            drawMapStub().myPositionChanged.emit({ x: 4, y: 5, present: true });

            expect(set).toHaveBeenCalledWith(4, 5, true);
            expect(townService.getMap).toHaveBeenCalledTimes(1);
        });

        it('clears my position then reloads the map', (): void => {
            const set: Mock = vi.spyOn(townService, 'setMyPosition').mockReturnValue(of(undefined)) as unknown as Mock;

            drawMapStub().myPositionChanged.emit({ x: 4, y: 5, present: false });

            expect(set).toHaveBeenCalledWith(4, 5, false);
            expect(townService.getMap).toHaveBeenCalledTimes(1);
        });

        it('does not reload when my position cannot be saved', (): void => {
            vi.spyOn(townService, 'setMyPosition').mockReturnValue(throwError((): Error => new Error('boom')));
            const error_snackbar: Mock = vi.spyOn(TestBed.inject(SnackbarService), 'errorSnackbar').mockImplementation((): void => undefined) as unknown as Mock;

            drawMapStub().myPositionChanged.emit({ x: 4, y: 5, present: true });

            expect(townService.getMap).not.toHaveBeenCalled();
            expect(error_snackbar).toHaveBeenCalledTimes(1);
        });

        it('reloads the map after a cell update in a chaos town, the citizens may have moved', (): void => {
            (townService.getMap as Mock).mockReturnValue(of(Object.assign(newTown(), { is_chaos: true })));
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
            (townService.getMap as Mock).mockClear();

            drawMapStub().cellUpdated.emit(new Cell());

            expect(townService.getMap).toHaveBeenCalledTimes(1);
        });

        it('does not reload the map after a cell update in a normal town', (): void => {
            drawMapStub().cellUpdated.emit(new Cell());

            expect(townService.getMap).not.toHaveBeenCalled();
        });

        it('does not reload when the call fails', (): void => {
            vi.spyOn(townService, 'addSoulZone').mockReturnValue(throwError((): Error => new Error('boom')));
            const error_snackbar: Mock = vi.spyOn(TestBed.inject(SnackbarService), 'errorSnackbar').mockImplementation((): void => undefined) as unknown as Mock;

            drawMapStub().soulZoneAdded.emit({ x: 4, y: 5 });

            expect(townService.getMap).not.toHaveBeenCalled();
            expect(error_snackbar).toHaveBeenCalledTimes(1);
        });
    });

    it('passes the resolved map/items/ruins/citizens to draw-map once the API calls complete', (): void => {
        create();
        fixture.detectChanges();

        const town: Town = newTown();
        const ruins: Ruin[] = [new Ruin()];
        const items: Item[] = [new Item()];
        const citizen_info: CitizenInfo = new CitizenInfo();
        citizen_info.citizens = [new Citizen()];

        (townService.getMap as Mock).mockReturnValue(of(town));
        (apiService.getRuins as Mock).mockReturnValue(of(ruins));
        (apiService.getItems as Mock).mockReturnValue(of(items));
        (townService.getCitizens as Mock).mockReturnValue(of(citizen_info));
        fixture = TestBed.createComponent(MapComponent);
        fixture.detectChanges();

        const stub: DrawMapStubComponent = drawMapStub();
        expect(stub.map()).toBe(town);
        expect(stub.allRuins()).toBe(ruins);
        expect(stub.allItems()).toBe(items);
        expect(stub.allCitizens()).toBe(citizen_info.citizens);
    });

    it('loads default map options when localStorage has none, defaulting to the digs map type', (): void => {
        create();
        fixture.detectChanges();

        expect(mapTypeToggle('Fouilles').classList).toContain('mat-button-toggle-checked');
    });

    it('renders the sidenav in "side" mode when the gt-xs breakpoint matches, and "over" once it no longer does', (): void => {
        const states: BehaviorSubject<BreakpointState> = new BehaviorSubject<BreakpointState>({ matches: true, breakpoints: {} });
        vi.spyOn(breakpointObserver, 'observe').mockReturnValue(states);
        create(true);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('mat-sidenav').classList).toContain('mat-drawer-side');

        states.next({ matches: false, breakpoints: {} });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('mat-sidenav').classList).toContain('mat-drawer-over');
    });

    it('changeOptions() updates the highlighted chip and persists to localStorage', (): void => {
        create();
        fixture.detectChanges();

        clickMapType('Danger');

        expect(mapTypeToggle('Danger').classList).toContain('mat-button-toggle-checked');

        const stored: MapOptions = JSON.parse(localStorage.getItem('MAP_OPTIONS') as string);
        expect(stored.map_type).toBe('danger');
    });

    it('changing the map type gives the cells a new options reference, changing only the zoom does not', (): void => {
        create();
        fixture.detectChanges();

        const stub: DrawMapStubComponent = drawMapStub();
        const before: MapOptions | undefined = stub.options();

        zoomButton('zoom_in').click();
        fixture.detectChanges();
        expect(stub.zoom()).toBe(34);
        expect(stub.options()).toBe(before);

        clickMapType('Danger');

        expect(stub.options()).not.toBe(before);
        expect(stub.options()?.map_type).toBe('danger');
    });

    it('Ctrl + wheel over the map cancels the native browser zoom and zooms the map instead', (): void => {
        create();
        fixture.detectChanges();

        const container: HTMLElement = fixture.nativeElement.querySelector('.map-container');
        const wheel: WheelEvent = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true });
        container.dispatchEvent(wheel);
        fixture.detectChanges();

        expect(wheel.defaultPrevented).toBe(true);
        expect(drawMapStub().zoom()).toBe(34);
    });

    it('a wheel without Ctrl is left to the native scroll', (): void => {
        create();
        fixture.detectChanges();

        const container: HTMLElement = fixture.nativeElement.querySelector('.map-container');
        const wheel: WheelEvent = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
        container.dispatchEvent(wheel);

        expect(wheel.defaultPrevented).toBe(false);
        expect(drawMapStub().zoom()).toBe(30);
    });

    it('clamps a stored zoom that is out of range back to the default', (): void => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ zoom: 500 }));
        create();
        fixture.detectChanges();

        expect(drawMapStub().zoom()).toBe(72);
    });

    describe('largeur du volet', (): void => {
        function panel(): HTMLElement {
            return fixture.nativeElement.querySelector('.map-settings');
        }

        function pointer(type: string, client_x: number): MouseEvent {
            const event: MouseEvent = new MouseEvent(type, { clientX: client_x, bubbles: true });
            Object.defineProperty(event, 'pointerId', { value: 1 });
            return event;
        }

        it('restaure la largeur enregistrée, bornée', (): void => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ side_panel_width: 450 }));
            create();
            fixture.detectChanges();
            expect(panel().style.width).toBe('450px');

            fixture.destroy();
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ side_panel_width: 5 }));
            create();
            fixture.detectChanges();
            expect(panel().style.width).toBe('320px');
        });

        it('glisser la poignée vers la gauche élargit le volet et mémorise la largeur au lâcher', (): void => {
            create();
            fixture.detectChanges();
            const handle: HTMLElement = fixture.nativeElement.querySelector('.map-settings-resizer');

            handle.dispatchEvent(pointer('pointerdown', 1000));
            handle.dispatchEvent(pointer('pointermove', 900));
            fixture.detectChanges();
            expect(panel().style.width).toBe('420px');
            expect(localStorage.getItem('MAP_OPTIONS')).toBeNull();

            handle.dispatchEvent(pointer('pointerup', 900));
            expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).side_panel_width).toBe(420);
        });
    });

    it('falls back to the default options when the stored payload is not valid JSON', (): void => {
        localStorage.setItem('MAP_OPTIONS', 'not json');
        create();
        fixture.detectChanges();

        expect(drawMapStub().options()?.map_type).toBe('digs');
        expect(drawMapStub().zoom()).toBe(30);
    });

    it('fills a missing key from a partial localStorage payload with the default value', (): void => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ map_type: 'trash' }));
        create();
        fixture.detectChanges();

        const stub: DrawMapStubComponent = drawMapStub();
        expect(stub.options()?.dig_mode).toBe('average');
        expect(stub.options()?.distances).toEqual([]);
    });

    it('offers the dump map type', (): void => {
        create();
        fixture.detectChanges();

        expect(mapTypeToggle('Décharge')).toBeTruthy();
    });

    it('does not load the buildings while the dump map is not shown', (): void => {
        const built_levels: Mock = vi.spyOn(TestBed.inject(BuiltBuildingsService), 'builtLevels').mockReturnValue(of(new Map<string, number>([['small_trash_#00', 2]])));
        create();
        fixture.detectChanges();

        expect(built_levels).not.toHaveBeenCalled();
        expect(drawMapStub().dump()).toEqual(NO_DUMP);
    });

    it('gives the cells the dump upgrades once the dump map is shown', (): void => {
        const built_levels: Mock = vi.spyOn(TestBed.inject(BuiltBuildingsService), 'builtLevels').mockReturnValue(of(new Map<string, number>([['small_trash_#00', 2]])));
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ map_type: 'trash' }));
        create();
        fixture.detectChanges();

        expect(built_levels).toHaveBeenCalledTimes(1);
        expect(drawMapStub().dump()).toEqual({ ...NO_DUMP, level: 2 });
    });

    it('passes the checked transformations to the cells, animals only with the Butchery', (): void => {
        const built_levels: Mock = vi.spyOn(TestBed.inject(BuiltBuildingsService), 'builtLevels');
        const options: string = JSON.stringify({ map_type: 'trash', trash_cut_animals: true, trash_load_batteries: true, trash_fill_water: false });
        built_levels.mockReturnValue(of(new Map<string, number>()));
        localStorage.setItem('MAP_OPTIONS', options);
        create();
        fixture.detectChanges();
        expect(drawMapStub().dump()).toEqual({ ...NO_DUMP, load_batteries: true });

        built_levels.mockReturnValue(of(new Map<string, number>([['item_meat_#00', 0]])));
        create();
        fixture.detectChanges();
        expect(drawMapStub().dump()).toEqual({ ...NO_DUMP, butchery: true, cut_animals: true, load_batteries: true });
    });

    it('restores a stored corner layout and fills the corners it does not know with their default', (): void => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ corners: { digs: { top_left: 'update_age', bottom_right: 'inconnu' } } }));
        create();
        fixture.detectChanges();

        const options: MapOptions | undefined = drawMapStub().options();
        expect(options?.corners.digs.top_left).toBe('update_age');
        expect(options?.corners.digs.bottom_right).toBe(DEFAULT_CORNERS.digs.bottom_right);
        expect(options?.corners.danger).toEqual(DEFAULT_CORNERS.danger);
    });

    it('changeCorner() only changes the layout of the displayed map type, persists it, and resetCorners() restores it', (): void => {
        create();
        fixture.detectChanges();
        const testable: { changeCorner(position: string, info: string): void; resetCorners(): void } =
            <{ changeCorner(position: string, info: string): void; resetCorners(): void }><unknown>fixture.componentInstance;
        const before: MapOptions | undefined = drawMapStub().options();

        testable.changeCorner('bottom_left', 'items');
        fixture.detectChanges();

        const stored: MapOptions = JSON.parse(localStorage.getItem('MAP_OPTIONS') as string);
        expect(stored.corners.digs.bottom_left).toBe('items');
        expect(stored.corners.danger).toEqual(DEFAULT_CORNERS.danger);
        // Les cases doivent être rafraîchies : nouvelle référence d'options.
        expect(drawMapStub().options()).not.toBe(before);

        testable.resetCorners();
        fixture.detectChanges();

        expect(drawMapStub().options()?.corners.digs).toEqual(DEFAULT_CORNERS.digs);
    });

    it('shows the legend of the displayed map type, with the game labels and an unknown entry', (): void => {
        create();
        fixture.detectChanges();
        const labels: () => string[] = (): string[] => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.map-legend .label'))
            .map((label: Element): string => label.textContent?.trim() ?? '');

        expect(labels()).toEqual(['Zone épuisée', 'Zone presque épuisée', 'Zone à moitié vide', 'Zone abondante']);

        clickMapType('Balisage');
        expect(labels()).toEqual(['Secteur peu connu', 'Secteur partiellement repéré', 'Secteur connu', 'Secteur totalement balisé', 'Niveau inconnu']);

        clickMapType('Danger');
        expect(labels()).toEqual(['Aucun zombie', 'Zombies isolés', 'Meute de zombies', 'Horde de zombies', 'Pas vue aujourd\'hui']);

        clickMapType('Décharge');
        expect(labels()).toEqual(['Objets', 'Objets', 'Objets', 'Objets']);
    });

    it('shows each corner setting in its quarter of the cell, and changes it from the quarter menu', (): void => {
        create();
        fixture.detectChanges();
        const quarter: HTMLButtonElement = fixture.nativeElement.querySelector('.corner-quarter.bottom-left');

        expect(quarter.textContent).toContain('Rien');
        expect(quarter.getAttribute('aria-label')).toBe('Bas gauche : Rien');

        quarter.click();
        fixture.detectChanges();
        const options: HTMLElement[] = Array.from(document.querySelectorAll('.corner-option'));
        const checked: HTMLElement[] = options.filter((option: HTMLElement): boolean => option.getAttribute('aria-checked') === 'true');
        expect(checked.map((option: HTMLElement): string => option.textContent?.trim() ?? '')).toEqual(['Rien']);
        // Les tas du bâtiment sont toujours sur son carré : ils ne sont pas proposés.
        expect(options.some((option: HTMLElement): boolean => !!option.textContent?.includes('Tas du bâtiment'))).toBe(false);

        (options.find((option: HTMLElement): boolean => !!option.textContent?.includes('Objets au sol')) as HTMLElement).click();
        fixture.detectChanges();

        expect(drawMapStub().options()?.corners.digs.bottom_left).toBe('items');
        expect(quarter.textContent).toContain('Objets au sol');
    });

    it('saveDistance() adds a new distance option and renders it in the list, ignoring an exact duplicate', async (): Promise<void> => {
        create();
        fixture.detectChanges();

        const testable: {
            new_distance_option: {
                value: number;
                unit: 'km' | 'pa';
                round_trip?: boolean;
            };
            saveDistance(): void;
        } = fixture.componentInstance as unknown as typeof testable;
        testable.new_distance_option.value = 5;
        testable.new_distance_option.unit = 'km';
        testable.saveDistance();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelectorAll('.zone-row').length).toBe(1);
        expect(fixture.nativeElement.querySelector('.zone-row .zone-title').textContent).toContain('5');

        testable.saveDistance();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelectorAll('.zone-row').length).toBe(1);
    });

    it('removeDistanceFromList() removes a matching distance option from the list', async (): Promise<void> => {
        create();
        fixture.detectChanges();

        const testable: {
            new_distance_option: {
                value: number;
                unit: 'km' | 'pa';
                round_trip?: boolean;
            };
            saveDistance(): void;
            removeDistanceFromList(distance: {
                value: number;
                unit: 'km' | 'pa';
                round_trip?: boolean;
            }): void;
        } = fixture.componentInstance as unknown as typeof testable;
        testable.new_distance_option.value = 5;
        testable.new_distance_option.unit = 'km';
        testable.saveDistance();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('.zone-row').length).toBe(1);

        testable.removeDistanceFromList({ value: 5, unit: 'km' });
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelectorAll('.zone-row').length).toBe(0);
    });

    describe('zones en distance', (): void => {
        interface DistanceFormTestable {
            new_distance_option: Distance;
            distance_item_uids: WritableSignal<string[]>;
            distance_color_is_custom: boolean;
            startAddingDistance(): void;
            startEditingDistance(distance: Distance): void;
            changeDistanceColor(choice: string): void;
            saveDistance(): void;
        }

        function testable(): DistanceFormTestable {
            return fixture.componentInstance as unknown as DistanceFormTestable;
        }

        function addZone(value: number, { item_uids = [], ...extra }: Partial<Distance> = {}): void {
            testable().startAddingDistance();
            Object.assign(testable().new_distance_option, { value }, extra);
            testable().distance_item_uids.set(item_uids);
            testable().saveDistance();
        }

        function storedDistances(): Distance[] {
            return (<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).distances;
        }

        async function renderedRows(): Promise<HTMLElement[]> {
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            return Array.from(fixture.nativeElement.querySelectorAll('.dist-zones .zone-row'));
        }

        beforeEach((): void => {
            create();
            fixture.detectChanges();
        });

        it('enregistre la couleur, le style et les objets choisis', (): void => {
            addZone(5, { color: '#e0483d', border_style: 'dotted', item_uids: ['water_#00'] });

            expect(storedDistances()).toEqual([
                { value: 5, unit: 'km', color: '#e0483d', border_style: 'dotted', item_uids: ['water_#00'] }
            ]);
        });

        it('modifie une zone sur place, sans en créer une nouvelle ni changer son rang', (): void => {
            addZone(3);
            addZone(5);

            testable().startEditingDistance(storedDistances()[0]);
            expect(testable().new_distance_option.value).toBe(3);
            testable().new_distance_option.value = 4;
            testable().new_distance_option.color = '#3b7fd6';
            testable().saveDistance();

            expect(storedDistances().map((distance: Distance): number => distance.value)).toEqual([4, 5]);
            expect(storedDistances()[0].color).toBe('#3b7fd6');
        });

        it('permet de changer la couleur d\'une zone sans changer sa distance', (): void => {
            addZone(3);

            testable().startEditingDistance(storedDistances()[0]);
            testable().new_distance_option.color = '#3b7fd6';
            testable().saveDistance();

            expect(storedDistances().length).toBe(1);
            expect(storedDistances()[0].color).toBe('#3b7fd6');
        });

        it('refuse de modifier une zone vers la distance d\'une autre zone', (): void => {
            addZone(3);
            addZone(5);

            testable().startEditingDistance(storedDistances()[0]);
            testable().new_distance_option.value = 5;
            testable().saveDistance();

            expect(storedDistances().map((distance: Distance): number => distance.value)).toEqual([3, 5]);
        });

        it('ne touche pas à la zone tant que la modification n\'est pas validée', (): void => {
            addZone(3, { item_uids: ['water_#00'] });

            testable().startEditingDistance(storedDistances()[0]);
            testable().new_distance_option.value = 8;
            testable().distance_item_uids.update((uids: string[]): string[] => [...uids, 'wood_bad_#00']);

            expect(storedDistances()[0].value).toBe(3);
            expect(storedDistances()[0].item_uids).toEqual(['water_#00']);
        });

        it('repart d\'un formulaire vierge quand on ajoute une zone après en avoir modifié une', (): void => {
            addZone(3, { color: '#3b7fd6', border_style: 'solid', item_uids: ['water_#00'] });
            testable().startEditingDistance(storedDistances()[0]);

            addZone(9);

            expect(storedDistances().length).toBe(2);
            expect(storedDistances()[1].color).toBe('var(--mho-map-fg)');
            expect(storedDistances()[1].border_style).toBe('dashed');
            expect(storedDistances()[1].item_uids).toEqual([]);
        });

        it('ouvre une zone enregistrée avant cette option avec l\'apparence d\'origine', (): void => {
            testable().startEditingDistance({ value: 3, unit: 'km' });

            expect(testable().new_distance_option.color).toBe('var(--mho-map-fg)');
            expect(testable().new_distance_option.border_style).toBe('dashed');
            expect(testable().distance_color_is_custom).toBe(false);
        });

        it('reconnaît une couleur précise à la réouverture d\'une zone', (): void => {
            testable().startEditingDistance({ value: 3, unit: 'km', color: '#123456' });

            expect(testable().distance_color_is_custom).toBe(true);
        });

        it('« Autre » révèle le choix de couleur précise, une couleur prédéfinie le masque', (): void => {
            testable().startAddingDistance();

            testable().changeDistanceColor('custom');
            expect(testable().distance_color_is_custom).toBe(true);
            expect(testable().new_distance_option.color).toMatch(/^#[0-9a-f]{6}$/);

            testable().changeDistanceColor('#e0483d');
            expect(testable().distance_color_is_custom).toBe(false);
            expect(testable().new_distance_option.color).toBe('#e0483d');
        });

        async function settle(): Promise<void> {
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        async function openAddForm(): Promise<void> {
            const add_button: HTMLButtonElement = fixture.nativeElement.querySelector('.dist-zones button');
            add_button.click();
            await settle();
        }

        function waterItem(): Item {
            const water: Item = new Item();
            water.id = 1;
            water.uid = 'water_#00';
            water.img = 'item/water.gif';
            water.label = { en: 'Water ration', fr: 'Ration d\'eau' };
            water.category = Object.assign(new Category(), { id_category: 1, ordering: 1, label: { en: 'Food', fr: 'Nourriture' } });
            return water;
        }

        function offeredWater(): HTMLElement | null {
            return document.querySelector('.mho-menu-add img[title="Water ration"]');
        }

        function selectedItemIcons(): NodeListOf<HTMLElement> {
            return document.querySelectorAll('.zone-items .list img');
        }

        function formButton(label: string): HTMLButtonElement | undefined {
            return Array.from(document.querySelectorAll<HTMLButtonElement>('.zone-actions button'))
                .find((button: HTMLButtonElement): boolean => button.textContent?.trim() === label);
        }

        async function createWithItems(items: Item[]): Promise<void> {
            (apiService.getItems as Mock).mockReturnValue(of(items));
            fixture = TestBed.createComponent(MapComponent);
            await settle();
        }

        async function pickOption(trigger: HTMLElement, label: string): Promise<void> {
            trigger.click();
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            const options: HTMLElement[] = Array.from(document.querySelectorAll('.mat-mdc-select-panel mat-option'));
            (options.find((option: HTMLElement): boolean => !!option.textContent?.includes(label)) as HTMLElement).click();
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        it('le trait du formulaire suit le style choisi dans la liste', async (): Promise<void> => {
            await openAddForm();
            const style_select: HTMLElement = document.querySelectorAll<HTMLElement>('.zone-appearance .mat-mdc-select-trigger')[1];

            await pickOption(style_select, 'Plein');

            expect((style_select.querySelector('.zone-line') as HTMLElement).style.borderTopStyle).toBe('solid');
        });

        it('l\'ajout rapide garde le menu ouvert, retire l\'objet des choix et mémorise son uid', async (): Promise<void> => {
            await createWithItems([waterItem()]);
            await openAddForm();

            (document.querySelector('.zone-items img[src*="small_more"]') as HTMLElement).click();
            await settle();
            (offeredWater() as HTMLElement).click();
            await settle();

            expect(document.querySelector('.mho-menu-add .items')).not.toBeNull();
            expect(offeredWater()).toBeNull();
            expect(selectedItemIcons().length).toBe(1);

            testable().saveDistance();

            expect(storedDistances()[0].item_uids).toEqual(['water_#00']);
        });

        it('retire un objet des objets à compter via le menu de retrait', async (): Promise<void> => {
            await createWithItems([waterItem()]);
            addZone(5, { item_uids: ['water_#00'] });
            ((await renderedRows())[0].querySelector('button[aria-label="Modifier la zone"]') as HTMLElement).click();
            await settle();

            (document.querySelector('.zone-items img[src*="small_less"]') as HTMLElement).click();
            await settle();
            (document.querySelector('.mho-menu-remove img[title="Water ration"]') as HTMLElement).click();
            await settle();
            testable().saveDistance();

            expect(storedDistances()[0].item_uids).toEqual([]);
        });

        it('rouvre une zone avec ses objets et conserve ceux-ci à l\'enregistrement', async (): Promise<void> => {
            await createWithItems([waterItem()]);
            addZone(5, { item_uids: ['water_#00'] });
            const row: HTMLElement = (await renderedRows())[0];

            (row.querySelector('button[aria-label="Modifier la zone"]') as HTMLElement).click();
            await settle();
            expect(selectedItemIcons().length).toBe(1);

            formButton('Modifier')?.click();
            await settle();
            expect(storedDistances()[0].item_uids).toEqual(['water_#00']);
        });

        it('la suppression se fait depuis le formulaire de modification, plus depuis la ligne', async (): Promise<void> => {
            addZone(5);
            const row: HTMLElement = (await renderedRows())[0];
            expect(row.querySelectorAll('button').length).toBe(1);

            (row.querySelector('button[aria-label="Modifier la zone"]') as HTMLElement).click();
            await settle();
            formButton('Supprimer')?.click();
            await settle();

            expect(storedDistances()).toEqual([]);
            expect((await renderedRows()).length).toBe(0);
        });

        it('ne propose pas de suppression à l\'ajout d\'une zone', async (): Promise<void> => {
            await openAddForm();

            expect(formButton('Ajouter')).toBeDefined();
            expect(formButton('Supprimer')).toBeUndefined();
        });

        it('montre les icônes des objets comptés au survol du compteur, et les retire ensuite', async (): Promise<void> => {
            const plank: Item = Object.assign(waterItem(), { id: 2, uid: 'wood_bad_#00', label: { en: 'Twisted plank', fr: 'Planche tordue' } });
            await createWithItems([waterItem(), plank]);
            addZone(5, { item_uids: ['water_#00'] });
            const count: HTMLElement = (await renderedRows())[0].querySelector('.zone-count') as HTMLElement;
            const icons = (): string[] => Array.from(document.querySelectorAll<HTMLImageElement>('.zone-count-tooltip img'))
                .map((icon: HTMLImageElement): string => icon.alt);
            expect(icons()).toEqual([]);

            count.dispatchEvent(new MouseEvent('mouseenter'));
            await settle();
            expect(icons()).toEqual(['Water ration']);

            count.dispatchEvent(new MouseEvent('mouseleave'));
            await settle();
            expect(icons()).toEqual([]);
        });

        it('met le compteur à jour quand une case est enregistrée, sans recharger la carte', async (): Promise<void> => {
            function cellWithWater(count: number): Cell {
                const cell: Cell = new Cell();
                cell.x = 1;
                cell.y = 0;
                cell.nb_km = 1;
                cell.nb_pa = 1;
                const water_count: ItemCountShort = new ItemCountShort();
                water_count.item_id = 1;
                water_count.count = count;
                water_count.is_broken = false;
                cell.items = [water_count];
                return cell;
            }
            const water: Item = new Item();
            water.id = 1;
            water.uid = 'water_#00';
            water.label = { en: 'Water ration', fr: 'Ration d\'eau' };
            const town: Town = newTown();
            town.cells = [cellWithWater(2)];
            (apiService.getItems as Mock).mockReturnValue(of([water]));
            (townService.getMap as Mock).mockReturnValue(of(town));
            (apiService.getRuins as Mock).mockReturnValue(of([new Ruin()]));
            const citizen_info: CitizenInfo = new CitizenInfo();
            citizen_info.citizens = [new Citizen()];
            (townService.getCitizens as Mock).mockReturnValue(of(citizen_info));
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
            addZone(1, { item_uids: ['water_#00'] });
            expect((await renderedRows())[0].querySelector('.zone-count')?.textContent?.trim()).toBe('2');

            drawMapStub().cellUpdated.emit(cellWithWater(7));

            expect((await renderedRows())[0].querySelector('.zone-count')?.textContent?.trim()).toBe('7');
        });

        it('affiche le compteur seulement sur les zones qui ont des objets sélectionnés', async (): Promise<void> => {
            addZone(3);
            addZone(5, { item_uids: ['water_#00'] });

            const rows: HTMLElement[] = await renderedRows();

            expect(rows[0].querySelector('.zone-count')).toBeNull();
            expect(rows[1].querySelector('.zone-count')?.textContent?.trim()).toBe('0');
        });
    });

    describe('repérage d\'objets', (): void => {
        function newItem(id: number, uid: string, label: string): Item {
            const item: Item = new Item();
            item.id = id;
            item.uid = uid;
            item.img = `item/${uid}.gif`;
            item.label = { en: label, fr: label };
            item.category = Object.assign(new Category(), { id_category: 1, ordering: 1, label: { en: 'Resources', fr: 'Ressources' } });
            return item;
        }

        function cellWith(x: number, ...items: [number, number, boolean?][]): Cell {
            const cell: Cell = new Cell();
            cell.x = x;
            cell.y = 0;
            cell.items = items.map(([item_id, count, is_broken]: [number, number, boolean?]): ItemCountShort => {
                const item: ItemCountShort = new ItemCountShort();
                item.item_id = item_id;
                item.count = count;
                item.is_broken = is_broken ?? false;
                return item;
            });
            return cell;
        }

        async function settle(): Promise<void> {
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        async function createWith(cells: Cell[]): Promise<void> {
            create();
            const town: Town = newTown();
            town.cells = cells;
            (townService.getMap as Mock).mockReturnValue(of(town));
            (apiService.getItems as Mock).mockReturnValue(of([newItem(1, 'water_#00', 'Water ration'), newItem(2, 'wood2_#00', 'Wood')]));
            await settle();
        }

        /** Menu d'ajout du sélecteur d'objets, comme pour les zones : il reste ouvert après un ajout. */
        async function openAddMenu(): Promise<void> {
            (fixture.nativeElement.querySelector('.spotted-items img[src*="small_more"]') as HTMLElement).click();
            await settle();
        }

        async function addItem(label: string): Promise<void> {
            (document.querySelector(`.mho-menu-add img[title="${label}"]`) as HTMLElement).click();
            await settle();
        }

        function offered(label: string): HTMLElement | null {
            return document.querySelector(`.mho-menu-add img[title="${label}"]`);
        }

        function selectedIcons(): string[] {
            return Array.from(fixture.nativeElement.querySelectorAll('.spotted-items .list img') as NodeListOf<HTMLImageElement>)
                .map((img: HTMLImageElement): string => img.title);
        }

        function summary(): string | undefined {
            return fixture.nativeElement.querySelector('.spotted-items-summary')?.textContent?.trim();
        }

        function clearButton(): HTMLButtonElement | undefined {
            return Array.from(fixture.nativeElement.querySelectorAll('.section-head button') as NodeListOf<HTMLButtonElement>)
                .find((button: HTMLButtonElement): boolean => button.textContent?.trim() === 'Effacer');
        }

        it('ne repère rien tant qu\'aucun objet n\'est choisi', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2])]);

            expect(drawMapStub().spottedItems().size).toBe(0);
            expect(summary()).toBeUndefined();
            expect(clearButton()).toBeUndefined();
        });

        it('transmet les objets choisis à la carte et fait le bilan des cases, objets cassés compris', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2], [1, 1, true]), cellWith(2, [2, 1]), cellWith(3, [3, 4])]);
            await openAddMenu();

            await addItem('Water ration');

            expect([...drawMapStub().spottedItems()]).toEqual([1]);
            expect(summary()).toBe('1 case · 3 objets au sol');

            await addItem('Wood');

            expect([...drawMapStub().spottedItems()].sort()).toEqual([1, 2]);
            expect(summary()).toBe('2 cases · 4 objets au sol');
            expect(selectedIcons()).toEqual(['Water ration', 'Wood']);
            expect(offered('Water ration')).toBeNull();
        });

        it('retire un objet repéré par le menu de retrait', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2]), cellWith(2, [2, 1])]);
            await openAddMenu();
            await addItem('Water ration');
            await addItem('Wood');
            document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            (document.querySelector('.cdk-overlay-backdrop') as HTMLElement | null)?.click();
            await settle();

            (fixture.nativeElement.querySelector('.spotted-items img[src*="small_less"]') as HTMLElement).click();
            await settle();
            (document.querySelector('.mho-menu-remove img[title="Water ration"]') as HTMLElement).click();
            await settle();

            expect([...drawMapStub().spottedItems()]).toEqual([2]);
            expect(selectedIcons()).toEqual(['Wood']);
        });

        it('montre dans le menu d\'ajout la quantité de chaque objet sur la carte', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2], [1, 1, true]), cellWith(2, [1, 4])]);
            await openAddMenu();

            const count: (label: string) => string | undefined = (label: string): string | undefined => {
                return offered(label)?.parentElement?.querySelector('.count')?.textContent?.trim();
            };
            expect(count('Water ration')).toBe('7');
            expect(count('Wood')).toBeUndefined();
        });

        function offeredTitles(): string[] {
            return Array.from(document.querySelectorAll<HTMLImageElement>('.mho-menu-add .tile img')).map((img: HTMLImageElement): string => img.title);
        }

        it('enregistre le tri du menu d\'ajout avec les options de la carte', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2]), cellWith(2, [2, 5])]);
            await openAddMenu();
            expect(offeredTitles()).toEqual(['Water ration', 'Wood']);

            (Array.from(document.querySelectorAll<HTMLButtonElement>('.mho-menu-add .sort button'))
                .find((button: HTMLButtonElement): boolean => !!button.textContent?.includes('Par quantité')) as HTMLButtonElement).click();
            await settle();

            expect(offeredTitles()).toEqual(['Wood', 'Water ration']);
            expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).items_sort).toBe('quantity');
        });

        it('rouvre le menu d\'ajout sur le tri enregistré', async (): Promise<void> => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ items_sort: 'quantity' }));
            await createWith([cellWith(1, [1, 2]), cellWith(2, [2, 5])]);

            await openAddMenu();

            expect(offeredTitles()).toEqual(['Wood', 'Water ration']);
        });

        it('signale qu\'aucune case connue ne porte les objets choisis', async (): Promise<void> => {
            await createWith([cellWith(1, [3, 4])]);
            await openAddMenu();

            await addItem('Wood');

            expect(summary()).toBe('Aucune case connue ne porte ces objets.');
        });

        it('« Effacer » retire tous les objets choisis', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2])]);
            await openAddMenu();
            await addItem('Water ration');

            clearButton()?.click();
            await settle();

            expect(drawMapStub().spottedItems().size).toBe(0);
            expect(summary()).toBeUndefined();
            expect(clearButton()).toBeUndefined();
        });

        it('enregistre les objets repérés et les retrouve après un rechargement de la page', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2]), cellWith(2, [2, 1])]);
            await openAddMenu();
            await addItem('Wood');

            expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).spotted_item_uids).toEqual(['wood2_#00']);

            fixture.destroy();
            await createWith([cellWith(1, [1, 2]), cellWith(2, [2, 1])]);

            expect([...drawMapStub().spottedItems()]).toEqual([2]);
            expect(selectedIcons()).toEqual(['Wood']);
            expect(summary()).toBe('1 case · 1 objet au sol');
        });

        it('« Effacer » vide aussi les objets enregistrés', async (): Promise<void> => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ spotted_item_uids: ['water_#00'] }));
            await createWith([cellWith(1, [1, 2])]);

            clearButton()?.click();
            await settle();

            expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).spotted_item_uids).toEqual([]);
        });

        it('ignore des objets enregistrés illisibles', async (): Promise<void> => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ spotted_item_uids: 'water_#00' }));
            await createWith([cellWith(1, [1, 2])]);

            expect(drawMapStub().spottedItems().size).toBe(0);
            expect(summary()).toBeUndefined();
        });

        it('met le bilan à jour quand une case est enregistrée, sans recharger la carte', async (): Promise<void> => {
            await createWith([cellWith(1, [1, 2])]);
            await openAddMenu();
            await addItem('Water ration');

            drawMapStub().cellUpdated.emit(cellWith(1, [1, 5]));
            await settle();

            expect(summary()).toBe('1 case · 5 objets au sol');
        });

        describe('recherche dans la barre', (): void => {
            function withId(cell: Cell, cell_id: number, ruin_id: number = 0): Cell {
                return Object.assign(cell, { cell_id, ruin_id });
            }

            async function createSearchable(): Promise<void> {
                create();
                const town: Town = newTown();
                town.cells = [withId(cellWith(1, [1, 2]), 11, 9), withId(cellWith(2, [2, 1]), 12)];
                (townService.getMap as Mock).mockReturnValue(of(town));
                (apiService.getItems as Mock).mockReturnValue(of([newItem(1, 'water_#00', 'Water ration'), newItem(2, 'wood2_#00', 'Wood'), newItem(3, 'axe_#00', 'Axe')]));
                (apiService.getRuins as Mock).mockReturnValue(of([Object.assign(new Ruin(), { id: 9, label: { en: 'Bunker', fr: 'Bunker' } })]));
                await settle();
            }

            async function search(text: string, option: string): Promise<void> {
                const input: HTMLInputElement = fixture.nativeElement.querySelector('.mho-map-search input');
                input.focus();
                input.value = text;
                input.dispatchEvent(new Event('input'));
                await settle();
                const found: HTMLElement | undefined = Array.from(document.querySelectorAll('mat-option') as NodeListOf<HTMLElement>)
                    .find((element: HTMLElement): boolean => !!element.textContent?.includes(option));
                found!.click();
                await settle();
            }

            function searchButton(css_class: string): HTMLButtonElement | null {
                return fixture.nativeElement.querySelector(`.mho-map-search button.${css_class}`);
            }

            it('montre l\'objet cherché à la place du repérage, qui revient une fois la recherche effacée', async (): Promise<void> => {
                localStorage.setItem('MAP_OPTIONS', JSON.stringify({ spotted_item_uids: ['water_#00'] }));
                await createSearchable();

                await search('woo', 'Wood');

                expect([...drawMapStub().spottedItems()]).toEqual([2]);
                expect(drawMapStub().spottedCells().size).toBe(0);
                expect(summary()).toBe('1 case · 2 objets au sol');

                searchButton('clear-search')!.click();
                await settle();

                expect([...drawMapStub().spottedItems()]).toEqual([1]);
            });

            it('montre la case du bâtiment cherché, sans objet', async (): Promise<void> => {
                await createSearchable();

                await search('bunk', 'Bunker');

                expect(drawMapStub().spottedItems().size).toBe(0);
                expect([...drawMapStub().spottedCells()]).toEqual([11]);
            });

            it('« + » ajoute l\'élément cherché au repérage et efface la recherche', async (): Promise<void> => {
                await createSearchable();
                await search('bunk', 'Bunker');

                searchButton('add-spotting')!.click();
                await settle();

                expect(searchButton('clear-search')).toBeNull();
                expect([...drawMapStub().spottedCells()]).toEqual([11]);
                expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).spotted_ruin_ids).toEqual([9]);
            });

            it('retaper dans le champ efface l’élément affiché et rend le repérage', async (): Promise<void> => {
                localStorage.setItem('MAP_OPTIONS', JSON.stringify({ spotted_item_uids: ['water_#00'] }));
                await createSearchable();
                await search('woo', 'Wood');

                const input: HTMLInputElement = fixture.nativeElement.querySelector('.mho-map-search input');
                input.value = 'Woo';
                input.dispatchEvent(new Event('input'));
                await settle();

                expect([...drawMapStub().spottedItems()]).toEqual([1]);
                expect(searchButton('add-spotting')).toBeNull();
            });

            it('ne propose que les objets présents au sol', async (): Promise<void> => {
                await createSearchable();
                const input: HTMLInputElement = fixture.nativeElement.querySelector('.mho-map-search input');
                input.focus();
                input.value = 'a';
                input.dispatchEvent(new Event('input'));
                await settle();

                const labels: string[] = Array.from(document.querySelectorAll('mat-option') as NodeListOf<HTMLElement>)
                    .map((element: HTMLElement): string => element.textContent?.trim() ?? '');
                expect(labels).toContain('Water ration');
                expect(labels).not.toContain('Axe');
            });

            it('n\'offre pas « + » pour un élément déjà repéré', async (): Promise<void> => {
                localStorage.setItem('MAP_OPTIONS', JSON.stringify({ spotted_item_uids: ['wood2_#00'] }));
                await createSearchable();

                await search('woo', 'Wood');

                expect(searchButton('add-spotting')).toBeNull();
            });
        });
    });

    /** Bouton de la barre d'outils, repéré par son libellé. */
    function toolbarToggle(label: string): HTMLButtonElement {
        const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('.mho-map-settings-toggle'));
        return buttons.find((button: HTMLButtonElement): boolean => !!button.textContent?.includes(label)) as HTMLButtonElement;
    }

    describe('zones du scrutateur', (): void => {
        function scrutSwitch(): HTMLButtonElement {
            return fixture.nativeElement.querySelector('.scrut-zones button[role="switch"]');
        }

        it('affiche les zones par défaut, y compris après l\'ancien choix zone par zone', (): void => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ displayed_scrut_zone: {} }));
            create();
            fixture.detectChanges();

            expect(scrutSwitch().getAttribute('aria-checked')).toBe('true');
            expect(drawMapStub().options()?.show_scrut_zones).toBe(true);
        });

        it('l\'interrupteur masque toutes les zones, et ce choix est enregistré', (): void => {
            create();
            fixture.detectChanges();

            scrutSwitch().click();
            fixture.detectChanges();

            expect(drawMapStub().options()?.show_scrut_zones).toBe(false);
            expect((<MapOptions>JSON.parse(localStorage.getItem('MAP_OPTIONS') as string)).show_scrut_zones).toBe(false);
        });
    });

    it('loads the routes of the displayed town', (): void => {
        const town: TownDetails = new TownDetails();
        town.town_id = 4242;
        setTown(town);

        create();
        fixture.detectChanges();

        expect(routesStore.load).toHaveBeenCalledWith(4242);
    });

    describe('observed town', (): void => {
        let context: TownContextService;

        beforeEach((): void => {
            context = TestBed.inject(TownContextService);
            const town: TownDetails = new TownDetails();
            town.town_id = 4242;
            context.setObservedTown(town);
        });

        afterEach((): void => {
            context.clear();
        });

        it('offers no routes to an observer of the town of someone else', (): void => {
            context.setObservedAccess({ is_citizen: false, is_current_town: false, can_create: false });
            create();
            fixture.detectChanges();

            expect(toolbarToggle('Tracés')).toBeUndefined();
            expect(fixture.nativeElement.querySelector('mat-button-toggle[value="routes"]')).toBeNull();
        });

        it('keeps the routes of a former town', (): void => {
            context.setObservedAccess({ is_citizen: true, is_current_town: false, can_create: true });
            create();
            fixture.detectChanges();

            expect(toolbarToggle('Tracés')).toBeDefined();
            expect(routesStore.load).toHaveBeenCalledWith(4242);
        });
    });

    it('the "Tracés" button opens the routes tab, which lists the routes', async (): Promise<void> => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1'], colors: {}, expanded: ['today', 'free'] } }));
        create();
        fixture.detectChanges();
        routesStore.loaded([newRoute(1, 'Nord-Est')]);

        toolbarToggle('Tracés').click();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(toolbarToggle('Tracés').getAttribute('aria-pressed')).toBe('true');
        expect(fixture.nativeElement.querySelector('mho-map-routes-panel .route-name')?.textContent).toContain('Nord-Est');
        expect(drawMapStub().routes().map((drawing: MapRouteDrawing): string => drawing.key)).toEqual(['mho-1']);
    });

    it('the side panel shows a title instead of tabs duplicating the toolbar buttons', async (): Promise<void> => {
        create();
        fixture.detectChanges();
        const title = (): string | undefined => fixture.nativeElement.querySelector('.settings-header .side-panel-title')?.textContent?.trim();

        expect(fixture.nativeElement.querySelector('.side-panel-tabs')).toBeNull();
        expect(title()).toBe('Affichage');

        toolbarToggle('Tracés').click();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(title()).toBe('Tracés');
        expect(fixture.nativeElement.querySelector('.map-theme-toggle')).toBeNull();
    });

    it('draws nothing by default; showing a route draws it and persists the setting', async (): Promise<void> => {
        create();
        fixture.detectChanges();
        routesStore.loaded([newRoute(1, 'Nord-Est'), newRoute(2, 'Sud')]);
        toolbarToggle('Tracés').click();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();
        expect(drawMapStub().routes()).toEqual([]);

        (fixture.nativeElement.querySelector('mho-map-routes-panel .eye') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(drawMapStub().routes().map((drawing: MapRouteDrawing): string => drawing.key)).toEqual(['mho-1']);
        const stored: MapOptions = JSON.parse(localStorage.getItem('MAP_OPTIONS') as string);
        expect(stored.routes.shown).toEqual(['mho-1']);
    });

    it('a zoom step does not hand the routes layer new drawings', (): void => {
        create();
        fixture.detectChanges();
        routesStore.loaded([newRoute(1, 'Nord-Est')]);
        fixture.detectChanges();
        const before: readonly MapRouteDrawing[] = drawMapStub().routes();

        zoomButton('zoom_in').click();
        fixture.detectChanges();

        expect(drawMapStub().zoom()).toBeGreaterThan(30);
        expect(drawMapStub().routes()).toBe(before);
    });

    it('drops the settings of routes that no longer exist once its own town is loaded', (): void => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1', 'mho-9', 'bad'], colors: { 'mho-9': 'pink' }, expanded: ['today'] } }));
        create();
        fixture.detectChanges();

        routesStore.loaded([newRoute(1, 'Nord-Est')]);
        fixture.detectChanges();

        const stored: MapOptions = JSON.parse(localStorage.getItem('MAP_OPTIONS') as string);
        expect(stored.routes).toEqual({ shown: ['mho-1'], colors: {}, expanded: ['today'] });
    });

    it('keeps the settings when an observed town is loaded', (): void => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1', 'mho-9'], colors: {}, expanded: [] } }));
        create();
        fixture.detectChanges();

        routesStore.loaded([newRoute(1, 'Nord-Est')], { is_citizen: true, is_current_town: false, can_create: true });
        fixture.detectChanges();

        expect(drawMapStub().routes().length).toBe(1);
        expect(localStorage.getItem('MAP_OPTIONS')).toContain('mho-9');
    });

    describe('route input', (): void => {
        beforeEach((): void => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1'], colors: {}, expanded: ['today', 'free'] } }));
        });

        /** Carte 3 × 3, ville au centre (1, 1). */
        function townWithCells(): Town {
            const town: Town = new Town();
            town.town_x = 1;
            town.town_y = 1;
            town.map_width = 3;
            town.map_height = 3;
            town.day = 4;
            town.cells = [];
            return town;
        }

        async function openRoutesPanel(is_gt_xs: boolean = true): Promise<void> {
            create(is_gt_xs);
            (townService.getMap as Mock).mockReturnValue(of(townWithCells()));
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            toolbarToggle('Tracés').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        function button(root: Element, label: string): HTMLButtonElement {
            const buttons: HTMLButtonElement[] = Array.from(root.querySelectorAll('button'));
            return buttons.find((candidate: HTMLButtonElement): boolean => !!candidate.textContent?.includes(label)) as HTMLButtonElement;
        }

        function drawingKeys(): string[] {
            return drawMapStub().routes().map((drawing: MapRouteDrawing): string => drawing.key);
        }

        async function startNewRoute(is_gt_xs: boolean = true): Promise<void> {
            await openRoutesPanel(is_gt_xs);
            button(fixture.nativeElement.querySelector('mho-map-routes-panel'), 'Nouveau tracé').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        function pick(x: number, y: number): void {
            drawMapStub().cellPicked.emit({ x, y, touch: false });
            fixture.detectChanges();
        }

        it('turns the map into route input: clicks add destinations, the other routes fade, Escape undoes', async (): Promise<void> => {
            await startNewRoute();

            expect(drawMapStub().routeEditing()).toBe(true);
            expect(fixture.nativeElement.querySelector('mho-map-route-editor')).not.toBeNull();
            expect(fixture.nativeElement.querySelector('.route-edit-banner')).not.toBeNull();

            pick(1, 1);
            pick(2, 1);
            pick(2, 0);

            expect(drawingKeys()).toEqual(['mho-1', 'draft']);
            expect(drawMapStub().routes()[0].dimmed).toBe(true);
            expect(drawMapStub().routes()[1].cells).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 0 }]);

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            fixture.detectChanges();

            expect(drawMapStub().routes()[1].cells).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }]);
        });

        it('cuts the route from a right-click, and Escape brings the cut part back', async (): Promise<void> => {
            await startNewRoute();
            pick(1, 1);
            pick(2, 1);
            pick(2, 0);
            expect([...drawMapStub().editedCells()]).toEqual(['1,1', '2,1', '2,0']);

            drawMapStub().cellCut.emit({ x: 2, y: 1 });
            fixture.detectChanges();

            expect(drawMapStub().routes()[1].cells).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }]);

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            fixture.detectChanges();

            expect(drawMapStub().routes()[1].cells).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 0 }]);
        });

        it('previews the segment under the mouse', async (): Promise<void> => {
            await startNewRoute();
            pick(1, 1);

            drawMapStub().cellHovered.emit({ x: 0, y: 0 });
            fixture.detectChanges();

            expect(drawingKeys()).toEqual(['mho-1', 'draft', 'preview']);
        });

        it('lets the editor span the full panel width, then restores the panel padding', async (): Promise<void> => {
            await startNewRoute();
            const body: HTMLElement = fixture.nativeElement.querySelector('.settings-body');

            expect(body.classList).toContain('flush');

            fixture.debugElement.injector.get(MapRouteEditor).cancel();
            fixture.detectChanges();

            expect(body.classList).not.toContain('flush');
        });

        it('saves the route, then shows its card', async (): Promise<void> => {
            await startNewRoute();
            pick(1, 1);
            pick(2, 1);
            const name: HTMLInputElement = fixture.nativeElement.querySelector('mho-map-route-editor input');
            name.value = 'Est';
            name.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            button(fixture.nativeElement.querySelector('mho-map-route-editor .editor-footer'), 'Enregistrer').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();

            expect(routesStore.saveRoute).toHaveBeenCalledWith(expect.objectContaining({ id: null, label: 'Est' }));
            expect(drawMapStub().routeEditing()).toBe(false);
            expect(fixture.nativeElement.querySelector('mho-map-routes-panel')).not.toBeNull();
        });

        it('on a phone, closes the panel while drawing and reopens it from the banner', async (): Promise<void> => {
            await startNewRoute(false);

            expect(fixture.nativeElement.querySelector('mat-sidenav').classList).not.toContain('mat-drawer-opened');

            button(fixture.nativeElement.querySelector('.route-edit-banner'), 'Terminer').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('mho-map-route-editor')).not.toBeNull();
            expect(button(fixture.nativeElement.querySelector('.route-edit-banner'), 'Terminer')).toBeUndefined();
        });

        it('deletes a route after confirmation', async (): Promise<void> => {
            const ref: Pick<MatDialogRef<ConfirmDialogComponent, boolean>, 'afterClosed'> = { afterClosed: (): Observable<boolean> => of(true) };
            const open: Mock = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue(<MatDialogRef<ConfirmDialogComponent, boolean>>ref);
            await openRoutesPanel();
            (fixture.nativeElement.querySelector('mho-map-routes-panel .route-main') as HTMLButtonElement).click();
            fixture.detectChanges();

            button(fixture.nativeElement.querySelector('mho-map-routes-panel .detail-actions'), 'Supprimer').click();
            await vi.advanceTimersByTimeAsync(0);

            expect(open).toHaveBeenCalled();
            expect(routesStore.deleteRoute).toHaveBeenCalledWith(1);
        });
    });

    it('copies a game route into MHO and opens the card of the copy', async (): Promise<void> => {
        localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: [], colors: {}, expanded: ['game'] } }));
        create();
        fixture.detectChanges();
        routesStore.game_routes.set([new MapRouteGame({ id: 2, authorId: 6, label: 'Lac', length: 2, stops: [{ x: 0, y: 0 }, { x: 0, y: 1 }] })]);
        routesStore.loaded([]);
        toolbarToggle('Tracés').click();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();
        (fixture.nativeElement.querySelector('mho-map-routes-panel .route-main') as HTMLButtonElement).click();
        fixture.detectChanges();

        const copy: HTMLButtonElement = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('mho-map-routes-panel .detail-actions button'))
            .find((button: HTMLButtonElement): boolean => !!button.textContent?.includes('Copier dans MHO')) as HTMLButtonElement;
        copy.click();
        await vi.advanceTimersByTimeAsync(0);
        fixture.detectChanges();

        expect(routesStore.copyGameRoute).toHaveBeenCalledWith(2);
        expect(drawMapStub().routes().find((drawing: MapRouteDrawing): boolean => drawing.key === 'mho-20')?.emphasized).toBe(true);
        expect(JSON.parse(localStorage.getItem('MAP_OPTIONS') as string).routes.shown).toContain('mho-20');
    });

    describe('route duplication', (): void => {
        async function duplicate(label: string, copy_is_ready: boolean = true): Promise<void> {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: [], colors: {}, expanded: ['today', 'free'] } }));
            create();
            fixture.detectChanges();
            routesStore.loaded([newRoute(1, label)]);
            vi.mocked(routesStore.saveRoute).mockImplementation((request: MapRouteRequestDTO): Promise<MapRoute> => {
                const copy: MapRoute = newRoute(7, request.label, copy_is_ready);
                routesStore.routes.update((routes: readonly MapRoute[]): readonly MapRoute[] => [...routes, copy]);
                return Promise.resolve(copy);
            });
            toolbarToggle('Tracés').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            (fixture.nativeElement.querySelector('mho-map-routes-panel .route-main') as HTMLButtonElement).click();
            fixture.detectChanges();
            const duplicate_button: HTMLButtonElement = Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('mho-map-routes-panel .detail-actions button'))
                .find((candidate: HTMLButtonElement): boolean => !!candidate.textContent?.includes('Dupliquer')) as HTMLButtonElement;
            duplicate_button.click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        it('saves the copy right away, shows and selects it without opening the editor', async (): Promise<void> => {
            await duplicate('Nord');

            expect(routesStore.saveRoute).toHaveBeenCalledWith(expect.objectContaining({ id: null, version: null, label: 'Nord (copie)', isReady: false }));
            expect(JSON.parse(localStorage.getItem('MAP_OPTIONS') as string).routes.shown).toContain('mho-7');
            expect(fixture.nativeElement.querySelector('mho-map-route-editor')).toBeNull();
        });

        it('expands the group of the copy so that it shows in the panel', async (): Promise<void> => {
            await duplicate('Nord', false);

            expect(JSON.parse(localStorage.getItem('MAP_OPTIONS') as string).routes.expanded).toContain('not_ready');
        });

        it('never cuts an emoji in half and stays within 64 UTF-16 units, as the API counts', async (): Promise<void> => {
            await duplicate('x'.repeat(55) + '🧟');

            const label: string = (vi.mocked(routesStore.saveRoute).mock.calls[0][0]).label;
            expect(label).toBe('x'.repeat(55) + ' (copie)');
        });

        it('truncates the base label so that the copy fits in 64 characters', async (): Promise<void> => {
            await duplicate('x'.repeat(64));

            const label: string = (vi.mocked(routesStore.saveRoute).mock.calls[0][0]).label;
            expect(label.length).toBe(64);
            expect(label.endsWith('x (copie)')).toBe(true);
        });
    });

    describe('orders of the day', (): void => {
        function townOfDay(): Town {
            const town: Town = newTown();
            town.day = 4;
            return town;
        }

        function createWithMap(): void {
            create();
            (townService.getMap as Mock).mockReturnValue(of(townOfDay()));
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
        }

        /** Expédition dont l'unique partie suit le tracé `route_id` (ou aucun) et porte une consigne en (0, 1). */
        function expedition(route_id: number | null): Expedition {
            const order: ExpeditionOrder = new ExpeditionOrder({ id: 9, type: 'checkbox', text: '', isDone: false, position: 0, x: 0, y: 1, kind: 'camp' });
            const part: ExpeditionPart = Object.assign(new ExpeditionPart(), {
                id: 2, position: 0, citizens: [], orders: [order], map_route_id: route_id,
                map_route: route_id === null ? null : { id: route_id, label: 'Nord-Est', color: 'teal', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }], length: 1, version: 0 }
            });
            return Object.assign(new Expedition(), { id: 1, label: 'Expé', position: 0, parts: [part] });
        }

        it('loads the expeditions of the day once the user is known as a citizen', (): void => {
            createWithMap();
            expect(dayStore.load).not.toHaveBeenCalled();

            routesStore.map_id.set(42);
            routesStore.loaded([]);
            fixture.detectChanges();

            expect(dayStore.load).toHaveBeenCalledWith(42, 4);
        });

        it('loads nothing for an observer', (): void => {
            createWithMap();
            routesStore.map_id.set(42);
            routesStore.loaded([], { is_citizen: false, is_current_town: false, can_create: false });
            fixture.detectChanges();

            expect(dayStore.load).not.toHaveBeenCalled();
        });

        it('puts a badge of the route color on the cells with orders, hidden with the route', async (): Promise<void> => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1'], colors: {}, expanded: ['today', 'free'] } }));
            createWithMap();
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            dayStore.loaded([expedition(1)]);
            fixture.detectChanges();

            expect(drawMapStub().orderBadges()).toEqual([
                expect.objectContaining({ cell: { x: 0, y: 1 }, color: 'teal', count: 1, dimmed: false })
            ]);

            toolbarToggle('Tracés').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
            (fixture.nativeElement.querySelector('mho-map-routes-panel .eye') as HTMLButtonElement).click();
            fixture.detectChanges();

            expect(drawMapStub().orderBadges()).toEqual([]);
        });

        it('puts a neutral badge for the orders of a part without route', (): void => {
            createWithMap();
            routesStore.loaded([]);
            dayStore.loaded([expedition(null)]);
            fixture.detectChanges();

            expect(drawMapStub().orderBadges()).toEqual([expect.objectContaining({ color: null, lane: 0, count: 1 })]);
        });

        it('counts the orders of the day in the card of a linked route', async (): Promise<void> => {
            createWithMap();
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            dayStore.loaded([expedition(1)]);
            toolbarToggle('Tracés').click();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();

            (fixture.nativeElement.querySelector('mho-map-routes-panel .route-main') as HTMLButtonElement).click();
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('mho-map-routes-panel .detail-fields').textContent).toContain('1 consigne sur 1 case');
        });
    });

    describe('link from the expeditions page', (): void => {
        /** Ouvre la carte sur `/?route=<query>` ; renvoie l'espion de la navigation qui retire le paramètre. */
        async function openWith(query: string, is_gt_xs: boolean = true): Promise<Mock> {
            const router: Router = TestBed.inject(Router);
            vi.useRealTimers();
            await router.navigateByUrl(`/?route=${query}`);
            vi.useFakeTimers();
            create(is_gt_xs);
            (townService.getMap as Mock).mockReturnValue(of(newTown()));
            const navigate: Mock = vi.spyOn(router, 'navigate').mockResolvedValue(true);
            fixture = TestBed.createComponent(MapComponent);
            fixture.detectChanges();
            return navigate;
        }

        async function loadRoutes(routes: MapRoute[], access?: MapRouteAccess): Promise<void> {
            routesStore.loaded(routes, access);
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            fixture.detectChanges();
        }

        function sidenavOpened(): boolean {
            return fixture.nativeElement.querySelector('mat-sidenav').classList.contains('mat-drawer-opened');
        }

        function expectParamRemoved(navigate: Mock): void {
            expect(navigate).toHaveBeenCalledTimes(1);
            expect(navigate).toHaveBeenCalledWith([], {
                relativeTo: TestBed.inject(ActivatedRoute), queryParams: { route: null }, queryParamsHandling: 'merge', replaceUrl: true
            });
        }

        it('waits for the routes, then opens the card of the linked route once', async (): Promise<void> => {
            const navigate: Mock = await openWith('2');
            expect(navigate).not.toHaveBeenCalled();
            expect(sidenavOpened()).toBe(false);

            await loadRoutes([newRoute(1, 'Nord-Est'), newRoute(2, 'Sud')]);

            expect(sidenavOpened()).toBe(true);
            expect(fixture.nativeElement.querySelector('mho-map-routes-panel .detail-actions')).not.toBeNull();
            expectParamRemoved(navigate);

            routesStore.routes.set([newRoute(1, 'Nord-Est'), newRoute(2, 'Sud'), newRoute(3, 'Ouest')]);
            fixture.detectChanges();
            expect(navigate).toHaveBeenCalledTimes(1);
        });

        it('shows the linked route when it was hidden', async (): Promise<void> => {
            await openWith('2');

            await loadRoutes([newRoute(1, 'Nord-Est'), newRoute(2, 'Sud')]);

            expect(drawMapStub().routes().map((drawing: MapRouteDrawing): string => drawing.key)).toContain('mho-2');
            expect(JSON.parse(localStorage.getItem('MAP_OPTIONS') as string).routes.shown).toEqual(['mho-2']);
        });

        it('ignores a route that is not visible, but still cleans the address', async (): Promise<void> => {
            const navigate: Mock = await openWith('9');

            await loadRoutes([newRoute(1, 'Nord-Est')]);

            expect(sidenavOpened()).toBe(false);
            expectParamRemoved(navigate);
        });

        it('starts drawing a new route when the user may create one', async (): Promise<void> => {
            const navigate: Mock = await openWith('new');

            await loadRoutes([newRoute(1, 'Nord-Est')]);

            expect(drawMapStub().routeEditing()).toBe(true);
            expect(fixture.nativeElement.querySelector('mho-map-route-editor')).not.toBeNull();
            expectParamRemoved(navigate);
        });

        it('does not start drawing without the right to create a route', async (): Promise<void> => {
            await openWith('new');

            await loadRoutes([newRoute(1, 'Nord-Est')], { is_citizen: false, is_current_town: false, can_create: false });

            expect(drawMapStub().routeEditing()).toBe(false);
            expect(sidenavOpened()).toBe(false);
        });

        it('on a phone, keeps the panel closed over the map', async (): Promise<void> => {
            await openWith('2', false);

            await loadRoutes([newRoute(1, 'Nord-Est'), newRoute(2, 'Sud')]);

            expect(sidenavOpened()).toBe(false);
        });
    });
    describe('map theme selector', (): void => {
        function theme(id: number, name: string): MapThemeDTO {
            return { id, name, colors: {}, updatedAt: '2026-10-30T00:00:00Z' };
        }

        async function openMenu(): Promise<HTMLElement[]> {
            (fixture.nativeElement.querySelector('.settings-header .map-theme-toggle') as HTMLElement).click();
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            return Array.from(document.querySelectorAll<HTMLElement>('.map-theme-option'));
        }

        function optionLabels(options: HTMLElement[]): string[] {
            return options.map((option: HTMLElement): string => option.querySelector('.map-theme-option-label')?.textContent?.trim() ?? '');
        }

        function checkedLabels(options: HTMLElement[]): string[] {
            return optionLabels(options.filter((option: HTMLElement): boolean => option.getAttribute('aria-checked') === 'true'));
        }

        beforeEach((): void => {
            themeState.themes.set([theme(5, 'Mon thème')]);
            create();
            fixture.detectChanges();
        });

        it('sits in the panel header behind a palette button, not in the panel body', (): void => {
            const toggle: HTMLElement = fixture.nativeElement.querySelector('.settings-header .map-theme-toggle');
            expect(toggle.querySelector('mat-icon')?.textContent?.trim()).toBe('palette');
            expect(toggle.getAttribute('aria-label')).toBe('Thème de la carte');
            expect(fixture.nativeElement.querySelector('.settings-body .map-theme-select')).toBeNull();
        });

        it('offers the default then the personal themes, with no provided scale', async (): Promise<void> => {
            expect(optionLabels(await openMenu())).toEqual(['Par défaut', 'Mon thème']);
        });

        it('checks the default theme when none is active', async (): Promise<void> => {
            expect(checkedLabels(await openMenu())).toEqual(['Par défaut']);
        });

        it('checks the active theme', async (): Promise<void> => {
            themeState.active.set({ themeId: 5 });
            fixture.detectChanges();
            expect(checkedLabels(await openMenu())).toEqual(['Mon thème']);
        });

        it('activates a personal theme', async (): Promise<void> => {
            const options: HTMLElement[] = await openMenu();
            options[1].click();
            expect(themeState.setActive).toHaveBeenCalledWith({ themeId: 5 });
        });

        it('deactivates with "Par défaut"', async (): Promise<void> => {
            themeState.active.set({ themeId: 5 });
            fixture.detectChanges();
            const options: HTMLElement[] = await openMenu();
            options[0].click();
            expect(themeState.setActive).toHaveBeenCalledWith({ themeId: null });
        });

        it('links to the theme page from the menu only when a user is known', async (): Promise<void> => {
            await openMenu();
            expect(document.querySelector('.map-theme-link')).toBeNull();
            setUser(Object.assign(new Me(), { id: 42 }));
            fixture.detectChanges();
            await vi.advanceTimersByTimeAsync(0);
            expect(document.querySelector('.map-theme-link')?.getAttribute('href')).toBe('/profile/42/theme');
        });

        it('does not write into MAP_OPTIONS', async (): Promise<void> => {
            const options: HTMLElement[] = await openMenu();
            options[1].click();
            expect(localStorage.getItem('MAP_OPTIONS')).toBeNull();
        });
    });
    describe('historique de la carte', (): void => {
        interface MapHistoryInternals {
            selectVersion(version_id: number): void;
            selectDay(day: number): void;
            viewing_past(): boolean;
            selected_version_id(): number;
            selected_day(): number;
        }

        let latest: Town;
        let past: Town;

        function version(id: number, day: number): HistoryVersion {
            return { id, day, update_time: moment.utc('2026-12-01T10:00:00'), user_name: 'Zed' };
        }

        function townAtDay(day: number): Town {
            return Object.assign(newTown(), { day });
        }

        function internals(): MapHistoryInternals {
            return fixture.componentInstance as unknown as MapHistoryInternals;
        }

        /** Ouvre la page sur une ville de jour 3 dont l'historique est `versions`. */
        function open(versions: HistoryVersion[]): void {
            setTown(Object.assign(new TownDetails(), { town_id: 7, day: 3 }));
            create();
            latest = townAtDay(3);
            past = townAtDay(2);
            (townService.getMap as Mock).mockReturnValue(of(latest));
            vi.spyOn(townService, 'getMapVersions').mockReturnValue(of(versions));
            vi.spyOn(townService, 'getMapVersion').mockReturnValue(of(past));
            fixture.detectChanges();
        }

        function neutralOrder(): Expedition {
            const order: ExpeditionOrder = new ExpeditionOrder({ id: 1, type: 'checkbox', text: '', isDone: false, position: 0, x: 1, y: 1 });
            const part: ExpeditionPart = Object.assign(new ExpeditionPart(), { id: 1, position: 0, orders: [order], citizens: [], map_route_id: null, map_route: null });
            return Object.assign(new Expedition(), { id: 1, position: 0, parts: [part] });
        }

        it('masque les sélecteurs sans version', (): void => {
            open([]);

            expect(fixture.nativeElement.querySelector('mho-day-selector')).toBeNull();
            expect(fixture.nativeElement.querySelector('mho-version-selector')).toBeNull();
        });

        it('affiche jour et version, version masquée sur un jour écoulé', (): void => {
            open([version(10, 2), version(11, 2), version(12, 3), version(13, 3)]);

            expect(drawMapStub().map()).toBe(latest);
            expect(fixture.nativeElement.querySelector('mho-day-selector')).not.toBeNull();
            expect(fixture.nativeElement.querySelector('mho-version-selector')).not.toBeNull();

            internals().selectDay(2);
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('mho-version-selector')).toBeNull();
        });

        it('version passée : charge getMapVersion et masque tracés et consignes', (): void => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1'], colors: {}, expanded: ['today', 'free'] } }));
            open([version(10, 2), version(12, 3), version(13, 3)]);
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            dayStore.loaded([neutralOrder()]);
            fixture.detectChanges();
            expect(toolbarToggle('Tracés')).toBeDefined();
            expect(drawMapStub().orderBadges().length).toBe(1);
            expect(drawMapStub().routes().length).toBe(1);

            internals().selectVersion(12);
            fixture.detectChanges();

            expect(townService.getMapVersion).toHaveBeenCalledWith(7, 12);
            expect(drawMapStub().routes()).toEqual([]);
            expect(internals().viewing_past()).toBe(true);
            expect(drawMapStub().map()).toBe(past);
            expect(drawMapStub().readOnly()).toBe(true);
            expect(toolbarToggle('Tracés')).toBeUndefined();
            expect(drawMapStub().orderBadges()).toEqual([]);
        });

        it('version passée : ferme l\'éditeur de tracé et ne recharge pas les expéditions du jour affiché', async (): Promise<void> => {
            open([version(10, 2), version(12, 3), version(13, 3)]);
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            fixture.detectChanges();
            (dayStore.load as Mock).mockClear();
            const editor: MapRouteEditor = fixture.debugElement.injector.get(MapRouteEditor);
            editor.startNew();
            fixture.detectChanges();
            expect(editor.editing()).toBe(true);

            internals().selectVersion(12);
            fixture.detectChanges();

            expect(editor.editing()).toBe(false);
            expect(dayStore.load).not.toHaveBeenCalledWith(expect.anything(), 2);
        });

        it('retour à la dernière version : recharge getMap et réaffiche les panneaux', (): void => {
            localStorage.setItem('MAP_OPTIONS', JSON.stringify({ routes: { shown: ['mho-1'], colors: {}, expanded: ['today', 'free'] } }));
            open([version(10, 2), version(12, 3), version(13, 3)]);
            routesStore.loaded([newRoute(1, 'Nord-Est')]);
            internals().selectVersion(12);
            fixture.detectChanges();
            (townService.getMap as Mock).mockClear();

            internals().selectVersion(13);
            fixture.detectChanges();

            expect(townService.getMap).toHaveBeenCalledTimes(1);
            expect(internals().viewing_past()).toBe(false);
            expect(drawMapStub().map()).toBe(latest);
            expect(drawMapStub().readOnly()).toBe(false);
            expect(toolbarToggle('Tracés')).toBeDefined();
            expect(drawMapStub().routes().length).toBe(1);
        });

        it('selectDay sur un jour écoulé charge la dernière version de ce jour', (): void => {
            open([version(10, 2), version(11, 2), version(12, 3), version(13, 3)]);

            internals().selectDay(2);
            fixture.detectChanges();

            expect(townService.getMapVersion).toHaveBeenCalledWith(7, 11);
            expect(internals().viewing_past()).toBe(true);
        });

        it('?day= : ouvre la dernière version de ce jour passé', async (): Promise<void> => {
            await TestBed.inject(Router).navigateByUrl('/?day=2');
            open([version(10, 2), version(11, 2), version(12, 3), version(13, 3)]);

            expect(townService.getMapVersion).toHaveBeenCalledWith(7, 11);
            expect(internals().viewing_past()).toBe(true);
            expect(internals().selected_day()).toBe(2);
        });

        for (const [label, url] of [['dernier jour', '/?day=3'], ['absent', '/'], ['sans version', '/?day=9']]) {
            it(`?day= : ${label}, aucune version passée chargée et le dernier jour reste sélectionné`, async (): Promise<void> => {
                await TestBed.inject(Router).navigateByUrl(url);
                open([version(10, 2), version(12, 3), version(13, 3)]);

                expect(townService.getMapVersion).not.toHaveBeenCalled();
                expect(internals().viewing_past()).toBe(false);
                expect(internals().selected_day()).toBe(3);
            });
        }

        it('selectDay reporte le jour dans l\'URL', async (): Promise<void> => {
            open([version(10, 2), version(12, 3), version(13, 3)]);

            internals().selectDay(2);
            await fixture.whenStable();

            expect(TestBed.inject(Router).url).toContain('day=2');
        });

        it('sans ville connue, une version demandée restaure la sélection sur la version affichée', (): void => {
            open([version(10, 2), version(12, 3), version(13, 3)]);
            setTown(null);

            internals().selectVersion(10);
            fixture.detectChanges();

            expect(internals().selected_version_id()).toBe(13);
            expect(internals().viewing_past()).toBe(false);
        });

        it('version disparue (null) : recharge la liste et revient à la plus récente', (): void => {
            open([version(10, 2), version(12, 3), version(13, 3)]);
            (townService.getMapVersion as Mock).mockReturnValue(of(null));
            (townService.getMapVersions as Mock).mockClear();
            (townService.getMapVersions as Mock).mockReturnValue(of([version(12, 3), version(13, 3)]));

            internals().selectVersion(10);
            fixture.detectChanges();

            expect(townService.getMapVersions).toHaveBeenCalledWith(7);
            expect(internals().viewing_past()).toBe(false);
            expect(drawMapStub().map()).toBe(latest);
            expect(drawMapStub().readOnly()).toBe(false);
        });
    });
});
