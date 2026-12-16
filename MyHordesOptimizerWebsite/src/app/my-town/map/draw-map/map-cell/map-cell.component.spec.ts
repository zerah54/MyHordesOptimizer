import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../../_abstract_model/const';
import { Property } from '../../../../_abstract_model/enum/property.enum';
import { Cell } from '../../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../../_abstract_model/types/citizen.class';
import { Item } from '../../../../_abstract_model/types/item.class';
import { ItemCountShort } from '../../../../_abstract_model/types/item-count-short.class';
import { Ruin } from '../../../../_abstract_model/types/ruin.class';
import { UpdateInfo } from '../../../../_abstract_model/types/update-info.class';
import { TownContextService } from '../../../../_core/services/town-context.service';
import { MapOptions } from '../../map.component';
import { CornerLayout, CORNERS_VERSION, MAP_TYPES, sanitizeCorners } from '../../map-corners';
import { provideMapOrdersTesting } from '../../map-orders/map-orders.testing';
import { DEFAULT_ROUTES_DISPLAY } from '../../map-routes/map-routes-display';
import { MapCellComponent, MapCellSelection } from './map-cell.component';

function newCell(overrides: Partial<Cell> = {}): Cell {
    const cell: Cell = new Cell();
    Object.assign(cell, {
        cell_id: 1,
        x: 0,
        y: 0,
        displayed_x: 0,
        displayed_y: 0,
        is_town: false,
        is_never_visited: false,
        is_visited_today: false,
        danger_level: 0,
        ruin_id: 0,
        is_dryed: false,
        nb_zombie: 0,
        nb_zombie_killed: 0,
        nb_hero: 0,
        is_ruin_dryed: false,
        nb_ruin_dig: 0,
        total_success: 0,
        average_potential_remaining_dig: 0,
        max_potential_remaining_dig: 0,
        is_excavated: null,
        items: [],
        citizens: [],
        nb_pa: 0,
        nb_km: 0,
        zone_regen: undefined,
        note: '',
        scav_zone_level: null,
        scout_zone_level: null,
        scout_estimation_zombie: null,
        scout_estimation_min: null,
        scout_estimation_max: null,
        scout_estimation_update_info: null
    });
    Object.assign(cell, overrides);
    return cell;
}

const options: MapOptions = {
    map_type: 'digs',
    dig_mode: 'average',
    trash_mode: 'nb',
    trash_cut_animals: false,
    trash_load_batteries: false,
    trash_fill_water: false,
    show_scrut_zones: false,
    distances: [],
    zoom: 30,
    corners: sanitizeCorners(undefined),
    corners_version: CORNERS_VERSION,
    routes: DEFAULT_ROUTES_DISPLAY,
    spotted_item_uids: [],
    spotted_ruin_ids: [],
    spotted_citizen_ids: [],
    items_sort: 'category',
    side_panel_width: 320
};

/** Options dont la disposition des coins du type affiché est remplacée. */
function withCorners(layout: Partial<CornerLayout>, base: MapOptions = options): MapOptions {
    const corners: MapOptions['corners'] = sanitizeCorners(undefined);
    corners[base.map_type] = { ...corners[base.map_type], ...layout };
    return { ...base, corners };
}

describe('MapCellComponent', (): void => {
    let fixture: ComponentFixture<MapCellComponent>;

    beforeEach(async (): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [MapCellComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                ...provideMapOrdersTesting()
            ]
        }).compileComponents();
        fixture = TestBed.createComponent(MapCellComponent);
    });

    afterEach((): void => TestBed.inject(TownContextService).clear());

    function setInputs(cell: Cell, opts: MapOptions = options): void {
        fixture.componentRef.setInput('cell', cell);
        fixture.componentRef.setInput('drawedMap', [[cell]]);
        fixture.componentRef.setInput('allRuins', <Ruin[]>[]);
        fixture.componentRef.setInput('allCitizens', <Citizen[]>[]);
        fixture.componentRef.setInput('allItems', <Item[]>[]);
        fixture.componentRef.setInput('options', opts);
    }

    it('applies the "danger" class when the map type is danger', (): void => {
        setInputs(newCell({ danger_level: 3 }), { ...options, map_type: 'danger' });
        fixture.detectChanges();

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        expect(cell_element.classList).toContain('alert');
        expect(cell_element.classList).toContain('danger-3');
    });

    it('applies the "digs" class when the map type is digs', (): void => {
        setInputs(newCell(), { ...options, map_type: 'digs' });
        fixture.detectChanges();

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        expect(cell_element.classList).toContain('digs');
    });

    it('trace la bordure d\'une zone avec sa couleur et son style, du côté de la case plus éloignée', (): void => {
        const cell: Cell = newCell({ x: 0, y: 0, nb_km: 5 });
        setInputs(cell, { ...options, distances: [{ value: 5, unit: 'km', color: '#e0483d', border_style: 'dotted' }] });
        fixture.componentRef.setInput('drawedMap', [[cell, newCell({ x: 1, y: 0, nb_km: 6 })]]);
        fixture.detectChanges();

        const ring: HTMLElement = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.map-cell > div'))
            .find((element: HTMLElement): boolean => element.style.borderRightStyle !== '') as HTMLElement;
        expect(ring.style.borderRightStyle).toBe('dotted');
        expect(ring.style.borderRightColor).toBe('rgb(224, 72, 61)');
        expect(ring.style.borderLeftStyle).toBe('');
    });

    describe('never visited cell', (): void => {
        it('has no background colour in any map type', (): void => {
            for (const map_type of MAP_TYPES) {
                setInputs(newCell({ is_never_visited: true, danger_level: 3, average_potential_remaining_dig: 7 }), { ...options, map_type });
                fixture.detectChanges();

                const classes: string[] = Array.from((<HTMLElement>fixture.nativeElement.querySelector('.map-cell')).classList);
                expect(classes.filter((css_class: string): boolean => /^(alert|danger|digs|dig-|trash|scout)/.test(css_class)), map_type).toEqual([]);
            }
        });

        function neverVisitedCorner(css_class: string): HTMLElement | null {
            return fixture.nativeElement.querySelector(`.content .${css_class}`);
        }

        it('shows no information that requires having been there, in any map type', (): void => {
            for (const map_type of MAP_TYPES) {
                setInputs(newCell({ is_never_visited: true, citizens: [new Citizen()], nb_hero: 2, nb_zombie: 0, total_success: 3, is_excavated: true }),
                          withCorners({ top_left: 'citizens', top_right: 'control_points', bottom_left: 'zombies', bottom_right: 'zombies_killed' }, { ...options, map_type }));
                fixture.detectChanges();
                expect(fixture.nativeElement.querySelectorAll('.content .corner').length, map_type).toBe(0);

                setInputs(newCell({ is_never_visited: true, total_success: 3, is_excavated: true, items: [Object.assign(new ItemCountShort(), { count: 2 })] }),
                          withCorners({ top_left: 'digs_remaining', top_right: 'digs_success', bottom_left: 'excavated', bottom_right: 'items' }, { ...options, map_type }));
                fixture.detectChanges();
                expect(fixture.nativeElement.querySelectorAll('.content .corner').length, map_type).toBe(0);

                setInputs(newCell({ is_never_visited: true, scout_zone_level: 2 }),
                          withCorners({ top_left: 'digs_level', top_right: 'scout_level', bottom_left: 'trash', bottom_right: 'update_age' }, { ...options, map_type }));
                fixture.detectChanges();
                expect(fixture.nativeElement.querySelectorAll('.content .corner').length, map_type).toBe(0);
            }
        });

        it('keeps the note and the distances, which do not come from the game', (): void => {
            for (const map_type of MAP_TYPES) {
                setInputs(newCell({ is_never_visited: true, note: 'x', nb_km: 4, nb_pa: 6 }),
                          withCorners({ top_left: 'note', top_right: 'none', bottom_left: 'distance_km', bottom_right: 'distance_pa' }, { ...options, map_type }));
                fixture.detectChanges();

                expect(neverVisitedCorner('corner-top-left')?.querySelector('img')?.src, map_type).toContain('small_talk');
                expect(neverVisitedCorner('corner-bottom-left')?.textContent?.trim(), map_type).toBe('4');
                expect(neverVisitedCorner('corner-bottom-right')?.textContent?.trim(), map_type).toBe('6');
            }
        });

        it('keeps the estimation of a scout on a neighbouring cell, even after a later update of the cell', (): void => {
            const estimation_update: UpdateInfo = new UpdateInfo();
            estimation_update.update_time = moment().subtract(2, 'hours');
            const cell_update: UpdateInfo = new UpdateInfo();
            cell_update.update_time = moment().subtract(1, 'hours');
            setInputs(newCell({ is_never_visited: true, update_info: cell_update, scout_estimation_zombie: 4, scout_estimation_min: 2,
                                scout_estimation_max: 6, scout_estimation_update_info: estimation_update }),
                      withCorners({ bottom_right: 'zombies' }));
            fixture.detectChanges();

            const value: HTMLElement | null | undefined = neverVisitedCorner('corner-bottom-right')?.querySelector('.detail-value');
            expect(value?.textContent?.trim()).toBe('≈4');
            expect(value?.classList).toContain('estimation');
        });

        it('keeps the depleted marker noted by a scavenger on a neighbouring cell', (): void => {
            setInputs(newCell({ is_never_visited: true, is_dryed: true }));
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.dried')).not.toBeNull();
        });

        it('shows no building', (): void => {
            setInputs(newCell({ is_never_visited: true, ruin_id: 7 }));
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.ruin')).toBeNull();
        });

        it('keeps the town marker', (): void => {
            setInputs(newCell({ is_never_visited: true, is_town: true }));
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.map-cell').classList).toContain('town');
            expect(fixture.nativeElement.querySelector('.town-draw')).not.toBeNull();
        });
    });

    it('colours a cell visited on another day as unknown, apart from a never visited one', (): void => {
        setInputs(newCell({ is_visited_today: false, danger_level: 2 }), { ...options, map_type: 'danger' });
        fixture.detectChanges();

        const classes: DOMTokenList = fixture.nativeElement.querySelector('.map-cell').classList;
        expect(classes).toContain('alert');
        expect(classes).not.toContain('visited-today');
    });

    it('shows the town marker when the cell is the town', (): void => {
        setInputs(newCell({ is_town: true }));
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.town-draw')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.content')).toBeNull();
    });

    it('lays the exploration icon over the square of an explorable ruin', (): void => {
        const ruin: Ruin = new Ruin();
        ruin.id = 7;
        ruin.explorable = true;
        setInputs(newCell({ ruin_id: 7 }));
        fixture.componentRef.setInput('allRuins', [ruin]);
        fixture.detectChanges();

        const icon: HTMLImageElement = fixture.nativeElement.querySelector('.ruin .ruin-overlay img.ruin-icon');
        expect(icon).not.toBeNull();
        expect(icon.src).toContain('small_exploration');
        expect(fixture.nativeElement.querySelector('.ruin .ruin-square')).not.toBeNull();
    });

    it('lays the dig icon over the square of the "not yet dug" sentinel ruin, and always shows its piles next to the icon', (): void => {
        setInputs(newCell({ ruin_id: -1, nb_ruin_dig: 3 }));
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.ruin .ruin-square')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.ruin .ruin-overlay img.ruin-icon').src).toContain('small_dig');
        // Contre l'icône, quelle que soit la disposition des coins : ce n'est plus une information de coin.
        expect(fixture.nativeElement.querySelector('.ruin .ruin-overlay .ruin-icon-anchor .ruin-digs').textContent.trim()).toBe('3');
        expect(fixture.nativeElement.querySelector('.corner-bottom-left')).toBeNull();

        setInputs(newCell({ ruin_id: -1, nb_ruin_dig: 3 }), { ...options, map_type: 'scout' });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.ruin .ruin-overlay .ruin-icon-anchor .ruin-digs').textContent.trim()).toBe('3');
    });

    it('shows no pile count once the building is uncovered', (): void => {
        setInputs(newCell({ ruin_id: -1, nb_ruin_dig: 0 }));
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.ruin-digs')).toBeNull();
    });

    it('greys an exploration cell whose scout level is unknown, and colours a known one', (): void => {
        setInputs(newCell({}), { ...options, map_type: 'scout' });
        fixture.detectChanges();
        const element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        expect(element.classList).toContain('scout-unknown');

        setInputs(newCell({ scout_zone_level: 2 }), { ...options, map_type: 'scout' });
        fixture.detectChanges();
        expect(element.classList).toContain('scout-2');
        expect(element.classList).not.toContain('scout-unknown');
    });

    it('keeps the square under the building illustration at the detail zoom level', (): void => {
        const ruin: Ruin = new Ruin();
        ruin.id = 7;
        ruin.explorable = false;
        ruin.formatted_img = 'ruin/building.gif';
        setInputs(newCell({ ruin_id: 7 }));
        fixture.componentRef.setInput('allRuins', [ruin]);
        fixture.componentRef.setInput('detailed', true);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.ruin .ruin-square')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('.ruin .ruin-overlay img.ruin-illustration').src).toContain('ruin/building.gif');
    });

    it('marks an ordinary building with a square, hollow once emptied', (): void => {
        const ruin: Ruin = new Ruin();
        ruin.id = 7;
        ruin.explorable = false;
        setInputs(newCell({ ruin_id: 7, is_ruin_dryed: true }));
        fixture.componentRef.setInput('allRuins', [ruin]);
        fixture.detectChanges();

        const square: HTMLElement = fixture.nativeElement.querySelector('.ruin .ruin-square');
        expect(square).not.toBeNull();
        expect(square.classList).toContain('empty-ruin');
    });

    it('badges a blueprint still to collect, yellow under 10 km and blue beyond', (): void => {
        const ruin: Ruin = new Ruin();
        ruin.id = 7;
        setInputs(newCell({ ruin_id: 7, nb_km: 4 }));
        fixture.componentRef.setInput('allRuins', [ruin]);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.ruin .blueprint').classList).toContain('uncommon');

        setInputs(newCell({ ruin_id: 7, nb_km: 12 }));
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('.ruin .blueprint').classList).toContain('rare');
    });

    it('drops the blueprint badge once the blueprint has been found', (): void => {
        const ruin: Ruin = new Ruin();
        ruin.id = 7;
        const cell: Cell = newCell({ ruin_id: 7, nb_km: 4 });
        // `is_ruin_camped` est privé : il n'est lisible que par l'accesseur `is_blueprint_found`.
        Object.assign(cell, { is_ruin_camped: true });
        setInputs(cell);
        fixture.componentRef.setInput('allRuins', [ruin]);
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.ruin .blueprint')).toBeNull();
    });

    describe('corners', (): void => {
        function corner(css_class: string): HTMLElement | null {
            return fixture.nativeElement.querySelector(`.content .${css_class}`);
        }

        it('follows the default layout of the displayed map type', (): void => {
            setInputs(newCell({ note: 'x', nb_hero: 2, citizens: [new Citizen()], nb_zombie: 5, nb_zombie_killed: 3 }), { ...options, map_type: 'danger' });
            fixture.detectChanges();

            expect(corner('corner-top-left')?.querySelector('img')?.src).toContain('small_talk');
            // Nombre de citoyens présents (et non `nb_hero`, leurs points de contrôle).
            expect(corner('corner-top-right')?.textContent?.trim()).toBe('1');
            expect(corner('corner-top-right')?.querySelector('img')?.src).toContain('log/citizen');
            expect(corner('corner-bottom-left')?.textContent?.trim()).toBe('3');
            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('5');
        });

        it('renders nothing for "none" and for an information the cell does not have', (): void => {
            setInputs(newCell({ note: '' }), withCorners({ top_left: 'note', top_right: 'none', bottom_left: 'items', bottom_right: 'digs_success' }));
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelectorAll('.content .corner').length).toBe(0);
        });

        it('shows the remaining digs kept by the API according to the dig mode, without subtracting the registered successes again', (): void => {
            const cell: Cell = newCell({ average_potential_remaining_dig: 10, max_potential_remaining_dig: 14, total_success: 4 });
            setInputs(cell, withCorners({ bottom_right: 'digs_remaining' }));
            fixture.detectChanges();
            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('10');

            setInputs(cell, withCorners({ bottom_right: 'digs_remaining' }, { ...options, dig_mode: 'max' }));
            fixture.detectChanges();
            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('14');
        });

        it('colours the cell with the game thresholds (0, 1-2, 3-6, 7+)', (): void => {
            const expected: [number, string][] = [[0, 'dig-0'], [1, 'dig-1'], [2, 'dig-1'], [3, 'dig-2'], [6, 'dig-2'], [7, 'dig-3']];
            for (const [remaining, css_class] of expected) {
                setInputs(newCell({ average_potential_remaining_dig: remaining }));
                fixture.detectChanges();
                expect(fixture.nativeElement.querySelector('.map-cell').classList, `${remaining}`).toContain(css_class);
            }
        });

        it('no longer lets an old scavenger level override the remaining digs', (): void => {
            setInputs(newCell({ scav_zone_level: 3, average_potential_remaining_dig: 0 }));
            fixture.detectChanges();

            expect(fixture.nativeElement.querySelector('.map-cell').classList).toContain('dig-0');
        });

        it('marks an excavated zone with the scavenger icon only', (): void => {
            setInputs(newCell({ is_excavated: true }), withCorners({ top_left: 'excavated' }));
            fixture.detectChanges();

            const excavated: HTMLElement | null = corner('corner-top-left');
            expect(excavated?.querySelector('img')?.src).toContain('professions/dig');
            expect(excavated?.querySelector('.detail-value')).toBeNull();

            setInputs(newCell({ is_excavated: false }), withCorners({ top_left: 'excavated' }));
            fixture.detectChanges();
            expect(corner('corner-top-left')).toBeNull();
        });

        it('counts the citizens standing on the cell, apart from their control points', (): void => {
            setInputs(newCell({ nb_hero: 6, citizens: [new Citizen(), new Citizen()] }), withCorners({ top_left: 'citizens', top_right: 'control_points' }));
            fixture.detectChanges();

            expect(corner('corner-top-left')?.textContent?.trim()).toBe('2');
            expect(corner('corner-top-right')?.textContent?.trim()).toBe('6');
            expect(corner('corner-top-right')?.querySelector('img')?.src).toContain('emotes/human');
        });

        it('hides unknown control points (0) instead of showing a misleading 0', (): void => {
            setInputs(newCell({ nb_hero: 0, citizens: [new Citizen()] }), withCorners({ top_right: 'control_points' }));
            fixture.detectChanges();

            expect(corner('corner-top-right')).toBeNull();
        });

        it('hides a zombie count nobody has reported, but keeps a reported 0', (): void => {
            for (const nb_zombie of [null, undefined]) {
                setInputs(newCell({ nb_zombie: <number><unknown>nb_zombie }), withCorners({ bottom_right: 'zombies' }));
                fixture.detectChanges();
                expect(corner('corner-bottom-right'), `${nb_zombie}`).toBeNull();
            }

            setInputs(newCell({ nb_zombie: 0 }), withCorners({ bottom_right: 'zombies' }));
            fixture.detectChanges();
            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('0');
        });

        it('hides the killed zombies while there are none', (): void => {
            for (const nb_zombie_killed of [null, undefined, 0]) {
                setInputs(newCell({ nb_zombie_killed: <number><unknown>nb_zombie_killed }), withCorners({ bottom_left: 'zombies_killed' }));
                fixture.detectChanges();
                expect(corner('corner-bottom-left'), `${nb_zombie_killed}`).toBeNull();
            }

            setInputs(newCell({ nb_zombie_killed: 3 }), withCorners({ bottom_left: 'zombies_killed' }));
            fixture.detectChanges();
            expect(corner('corner-bottom-left')?.textContent?.trim()).toBe('3');
        });

        it('hides the dump value of a cell that has nothing for it', (): void => {
            setInputs(newCell({ items: [] }), withCorners({ top_left: 'trash' }));
            fixture.detectChanges();
            expect(corner('corner-top-left')).toBeNull();

            const item: Item = Object.assign(new Item(), { id: 1, uid: 'knife_#00', properties: [Property.WEAPON] });
            setInputs(newCell({ items: [Object.assign(new ItemCountShort(), { item_id: 1, count: 2, is_broken: false })] }), withCorners({ top_left: 'trash' }));
            fixture.componentRef.setInput('allItems', [item]);
            fixture.detectChanges();
            expect(corner('corner-top-left')?.textContent?.trim()).toBe('2');
        });

        it('shows the defence the dump gives, from its upgrades', (): void => {
            const item: Item = Object.assign(new Item(), { id: 1, uid: 'knife_#00', properties: [Property.WEAPON] });
            setInputs(newCell({ items: [Object.assign(new ItemCountShort(), { item_id: 1, count: 2, is_broken: false })] }),
                      withCorners({ top_left: 'trash' }, { ...options, map_type: 'trash', trash_mode: 'def' }));
            fixture.componentRef.setInput('allItems', [item]);
            fixture.componentRef.setInput('dump', { level: 1, humidified: true });
            fixture.detectChanges();

            expect(corner('corner-top-left')?.textContent?.trim()).toBe('14');
            expect(fixture.nativeElement.querySelector('.map-cell').classList).toContain('trash-2');
        });

        it('keeps a remaining digs count of 0: the zone is depleted', (): void => {
            setInputs(newCell({ average_potential_remaining_dig: 0 }), withCorners({ bottom_right: 'digs_remaining' }));
            fixture.detectChanges();

            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('0');
        });

        it('never shows negative remaining digs, and colours such a zone as depleted', (): void => {
            // Valeur incohérente héritée de l'ancien modèle (potentiel moins fouilles réussies).
            setInputs(newCell({ average_potential_remaining_dig: -5, max_potential_remaining_dig: -5, total_success: 5 }), withCorners({ bottom_right: 'digs_remaining' }));
            fixture.detectChanges();

            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('0');
            expect(fixture.nativeElement.querySelector('.map-cell').classList).toContain('dig-0');
        });

        it('colours the remaining digs as displayed, rounded', (): void => {
            setInputs(newCell({ average_potential_remaining_dig: 0.4, total_success: 0 }), withCorners({ bottom_right: 'digs_remaining' }));
            fixture.detectChanges();

            expect(corner('corner-bottom-right')?.textContent?.trim()).toBe('0');
            expect(fixture.nativeElement.querySelector('.map-cell').classList).toContain('dig-0');
        });

        it('sums the items lying on the ground', (): void => {
            const items: ItemCountShort[] = [Object.assign(new ItemCountShort(), { count: 2 }), Object.assign(new ItemCountShort(), { count: 5 })];
            setInputs(newCell({ items }), withCorners({ top_left: 'items' }));
            fixture.detectChanges();

            expect(corner('corner-top-left')?.textContent?.trim()).toBe('7');
        });

        it('shows the distance in km and in AP', (): void => {
            setInputs(newCell({ nb_km: 4, nb_pa: 6 }),
                      withCorners({ top_left: 'distance_km', top_right: 'distance_pa', bottom_left: 'none', bottom_right: 'none' }));
            fixture.detectChanges();

            expect(corner('corner-top-left')?.textContent?.trim()).toBe('4');
            expect(corner('corner-top-right')?.textContent?.trim()).toBe('6');
            expect(corner('corner-top-right')?.querySelector('img')?.src).toContain('icons/ap_small');
        });

        describe('update age', (): void => {
            function updatedHoursAgo(hours: number): Cell {
                const update_info: UpdateInfo = new UpdateInfo();
                update_info.update_time = moment().subtract(hours, 'hours');
                return newCell({ update_info });
            }

            it('is a coloured flag in the corner: green under 1 day, yellow under 2, orange under 3, red beyond', (): void => {
                const expected: [number, string][] = [[3, 'age-green'], [30, 'age-yellow'], [50, 'age-orange'], [72, 'age-red'], [100, 'age-red']];
                for (const [hours, css_class] of expected) {
                    setInputs(updatedHoursAgo(hours), withCorners({ bottom_left: 'update_age' }));
                    fixture.detectChanges();

                    const flag: HTMLElement | null | undefined = corner('corner-bottom-left')?.querySelector('.age-flag');
                    expect(flag?.classList, `${hours}h`).toContain(css_class);
                }
            });

            it('sits in whichever corner is chosen', (): void => {
                setInputs(updatedHoursAgo(3), withCorners({ top_right: 'update_age', bottom_right: 'none' }));
                fixture.detectChanges();

                expect(corner('corner-top-right')?.querySelector('.age-flag')).not.toBeNull();
            });

            it('carries the exact age in its title instead of a text', (): void => {
                setInputs(updatedHoursAgo(3), withCorners({ bottom_left: 'update_age' }));
                fixture.detectChanges();

                expect(corner('corner-bottom-left')?.textContent?.trim()).toBe('');
                expect(corner('corner-bottom-left')?.getAttribute('title')).toContain('3h');
            });

            it('renders nothing when the cell has no update time', (): void => {
                setInputs(newCell(), withCorners({ bottom_left: 'update_age' }));
                fixture.detectChanges();

                expect(corner('corner-bottom-left')).toBeNull();
            });
        });

        describe('dig level', (): void => {
            it('shows the in-game icon of the level estimated from the remaining digs, with no text', (): void => {
                const expected: [number, string][] = [[0, 'Small_broken'], [2, 'collec_lv1'], [5, 'collec_lv2'], [7, 'collec_lv3']];
                for (const [remaining, icon] of expected) {
                    setInputs(newCell({ average_potential_remaining_dig: remaining }), withCorners({ bottom_left: 'digs_level' }));
                    fixture.detectChanges();

                    const level: HTMLElement | null = corner('corner-bottom-left');
                    expect(level?.querySelector('img')?.src, `${remaining}`).toContain(icon);
                    expect(level?.textContent?.trim()).toBe('');
                }
            });

            it('follows the dig mode like the cell colour', (): void => {
                setInputs(newCell({ average_potential_remaining_dig: 1, max_potential_remaining_dig: 9 }),
                          withCorners({ bottom_left: 'digs_level' }, { ...options, dig_mode: 'max' }));
                fixture.detectChanges();

                expect(corner('corner-bottom-left')?.querySelector('img')?.src).toContain('collec_lv3');
            });
        });

        describe('scout level', (): void => {
            it('shows the in-game icon of the level reported by a scout, with no text', (): void => {
                for (const level of [0, 1, 2, 3]) {
                    setInputs(newCell({ scout_zone_level: level }), withCorners({ bottom_left: 'scout_level' }));
                    fixture.detectChanges();

                    const scout: HTMLElement | null = corner('corner-bottom-left');
                    expect(scout?.querySelector('img')?.src, `${level}`).toContain(`scout_lv${level}.gif`);
                    expect(scout?.textContent?.trim()).toBe('');
                }
            });

            it('renders nothing for a zone no scout has reported', (): void => {
                setInputs(newCell({ scout_zone_level: null }), withCorners({ bottom_left: 'scout_level' }));
                fixture.detectChanges();

                expect(corner('corner-bottom-left')).toBeNull();
            });
        });

        it('marks a fresher scout estimation of the zombies as approximate', (): void => {
            const cell_update: UpdateInfo = new UpdateInfo();
            cell_update.update_time = moment().subtract(2, 'hours');
            const estimation_update: UpdateInfo = new UpdateInfo();
            estimation_update.update_time = moment().subtract(1, 'hours');
            setInputs(newCell({ nb_zombie: 1, update_info: cell_update, scout_estimation_zombie: 4, scout_estimation_min: 2,
                                scout_estimation_max: 6, scout_estimation_update_info: estimation_update }),
                      withCorners({ bottom_right: 'zombies' }));
            fixture.detectChanges();

            const value: HTMLElement | null | undefined = corner('corner-bottom-right')?.querySelector('.detail-value');
            expect(value?.textContent?.trim()).toBe('≈4');
            expect(value?.classList).toContain('estimation');
        });
    });

    it('shows the dried marker when the cell is dryed', (): void => {
        setInputs(newCell({ is_dryed: true }));
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('.dried')).not.toBeNull();
    });

    it('emits currentHoveredCellChange with the cell on mouseenter and undefined on mouseleave', (): void => {
        const cell: Cell = newCell();
        setInputs(cell);
        fixture.detectChanges();

        const emitted: (Cell | undefined)[] = [];
        fixture.componentInstance.currentHoveredCellChange.subscribe((value: Cell | undefined) => emitted.push(value));

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        cell_element.dispatchEvent(new MouseEvent('mouseenter'));
        cell_element.dispatchEvent(new MouseEvent('mouseleave'));

        expect(emitted).toEqual([cell, undefined]);
    });

    it('shows the tooltip on mouse hover and hides it on leave', (): void => {
        setInputs(newCell());
        fixture.detectChanges();

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        cell_element.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        expect(document.querySelector('mho-map-cell-tooltip')).not.toBeNull();

        cell_element.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
        expect(document.querySelector('mho-map-cell-tooltip')).toBeNull();
    });

    it('does not show the tooltip on a touch tap (the detail panel opens instead)', (): void => {
        setInputs(newCell());
        fixture.detectChanges();

        // Séquence d'un toucher : événements pointeur puis événements souris émulés.
        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        cell_element.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
        cell_element.dispatchEvent(new MouseEvent('mouseenter'));

        expect(document.querySelector('mho-map-cell-tooltip')).toBeNull();
    });

    it('emits cellSelected with the cell and its element on click', (): void => {
        const cell: Cell = newCell();
        setInputs(cell);
        fixture.detectChanges();

        const emitted: MapCellSelection[] = [];
        fixture.componentInstance.cellSelected.subscribe((value: MapCellSelection) => emitted.push(value));

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        cell_element.dispatchEvent(new MouseEvent('click'));

        expect(emitted.length).toBe(1);
        expect(emitted[0].cell).toBe(cell);
        expect(emitted[0].element).toBe(cell_element);
    });

    it('marks the selected cell and the cells crossing it', (): void => {
        setInputs(newCell());
        fixture.componentRef.setInput('selected', true);
        fixture.componentRef.setInput('crossed', true);
        fixture.detectChanges();

        const cell_element: HTMLElement = fixture.nativeElement.querySelector('.map-cell');
        expect(cell_element.classList).toContain('selected');
        expect(cell_element.classList).toContain('crossed');
    });

    describe('repérage d\'objets', (): void => {
        function cellWithItem(item_id: number, is_broken: boolean = false): Cell {
            const item: ItemCountShort = new ItemCountShort();
            item.item_id = item_id;
            item.count = 1;
            item.is_broken = is_broken;
            return newCell({ items: [item] });
        }

        function cellElement(): HTMLElement {
            return fixture.nativeElement.querySelector('.map-cell');
        }

        function itemCount(item_id: number, count: number): ItemCountShort {
            return Object.assign(new ItemCountShort(), { item_id, count, is_broken: false });
        }

        function spottedIcons(): string[] {
            return Array.from(fixture.nativeElement.querySelectorAll('.spotted-item img') as NodeListOf<HTMLImageElement>)
                .map((img: HTMLImageElement): string => img.getAttribute('src') ?? '');
        }

        it('met en valeur une case portant un des objets repérés, même cassé', (): void => {
            setInputs(cellWithItem(7, true));
            fixture.componentRef.setInput('spottedItems', new Set<number>([7]));
            fixture.detectChanges();

            expect(cellElement().classList).toContain('spotted');
            expect(fixture.nativeElement.querySelector('.spotted-ring')).not.toBeNull();
        });

        it('affiche l\'icône de l\'objet repéré, sans pastille quand il est seul', (): void => {
            setInputs(cellWithItem(7));
            fixture.componentRef.setInput('allItems', [Object.assign(new Item(), { id: 7, img: 'item/water.gif' })]);
            fixture.componentRef.setInput('spottedItems', new Set<number>([7]));
            fixture.detectChanges();

            expect(spottedIcons()).toEqual([`${HORDES_IMG_REPO}item/water.gif`]);
        });

        it('affiche le plus nombreux des objets repérés, avec la pastille « plusieurs »', (): void => {
            setInputs(newCell({ items: [itemCount(7, 1), itemCount(8, 4), itemCount(9, 6)] }));
            fixture.componentRef.setInput('allItems', [
                Object.assign(new Item(), { id: 7, img: 'item/water.gif' }),
                Object.assign(new Item(), { id: 8, img: 'item/wood.gif' })
            ]);
            fixture.componentRef.setInput('spottedItems', new Set<number>([7, 8]));
            fixture.detectChanges();

            expect(spottedIcons()).toEqual([`${HORDES_IMG_REPO}item/wood.gif`, `${HORDES_IMG_REPO}icons/small_more2.gif`]);
        });

        it('laisse une case sans les objets repérés, ou sans repérage, telle quelle', (): void => {
            setInputs(cellWithItem(7));
            fixture.detectChanges();

            expect(cellElement().classList).not.toContain('spotted');

            fixture.componentRef.setInput('spottedItems', new Set<number>([8]));
            fixture.detectChanges();

            expect(cellElement().classList).not.toContain('spotted');
            expect(fixture.nativeElement.querySelector('.spotted-ring')).toBeNull();
            expect(fixture.nativeElement.querySelector('.spotted-item')).toBeNull();
        });

        it('met en valeur une case repérée pour elle-même (bâtiment, citoyen), sans icône d\'objet', (): void => {
            setInputs(newCell({ cell_id: 5 }));
            fixture.componentRef.setInput('spottedCells', new Set<number>([5]));
            fixture.detectChanges();

            expect(cellElement().classList).toContain('spotted');
            expect(fixture.nativeElement.querySelector('.spotted-ring')).not.toBeNull();
            expect(fixture.nativeElement.querySelector('.spotted-item')).toBeNull();
        });
    });
});
