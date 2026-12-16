import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ANIMATION_MODULE_TYPE, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { provideRouter, Routes } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import moment from 'moment';
import { Observable, of, Subject, throwError } from 'rxjs';
import type { MockedObject } from 'vitest';

import { TownGazetteDayDTO } from '../../../_abstract_model/dto/town-gazette-day.dto';
import { ApiService } from '../../../_abstract_model/services/api.service';
import { TownStatisticsService } from '../../../_abstract_model/services/town-statistics.service';
import { Building } from '../../../_abstract_model/types/building.class';
import { GazetteComponent } from './gazette.component';

@Component({ template: '' })
class DummyPageComponent {}

function makeDay(day: number, overrides: Partial<TownGazetteDayDTO> = {}): TownGazetteDayDTO {
    return {
        day, attack: 412, defense: 455, waterLost: 0, captured: true, evolutions: [], evolutionsSinceDay: null, built: null, destroyed: null,
        regenDirection: null, regenLevel: null, regenRate: null, deaths: [], ...overrides
    };
}

function makeBuilding(uid: string, label: string): Building {
    const building: Building = new Building();
    building.uid = uid;
    building.label = { fr: label, en: label, de: label, es: label };
    return building;
}

describe('GazetteComponent', (): void => {
    let townStatisticsService: MockedObject<TownStatisticsService>;
    const apiService: { getBuildings: () => Observable<Building[]> } = { getBuildings: (): Observable<Building[]> => of([makeBuilding('pump', 'Pompe')]) };

    async function mount(days: TownGazetteDayDTO[] | Observable<TownGazetteDayDTO[]>, url: string = 'my-town/stats/gazette'): Promise<RouterTestingHarness> {
        townStatisticsService.getGazette.mockReturnValue(Array.isArray(days) ? of(days) : days);
        const harness: RouterTestingHarness = await RouterTestingHarness.create();
        await harness.navigateByUrl(url, GazetteComponent);
        harness.detectChanges();
        return harness;
    }

    function rows(harness: RouterTestingHarness): HTMLTableRowElement[] {
        return Array.from(harness.routeNativeElement?.querySelectorAll('tr.mat-mdc-row:not(.detail-row)') ?? []) as HTMLTableRowElement[];
    }

    function cell(row: HTMLTableRowElement, column: string): HTMLElement {
        return row.querySelector(`td.${column}`) as HTMLElement;
    }

    afterEach((): void => {
        vi.restoreAllMocks();
    });

    beforeEach(async (): Promise<void> => {
        // jsdom n'a pas de contexte 2D : les graphiques, affichés dès le chargement, en reçoivent un factice.
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement): unknown {
            return new Proxy({ canvas: this }, {
                get: (target: { canvas: HTMLCanvasElement }, prop: string | symbol): unknown =>
                    prop in target ? target[prop as keyof typeof target] : ((): undefined => undefined)
            });
        } as unknown as typeof HTMLCanvasElement.prototype.getContext);
        apiService.getBuildings = (): Observable<Building[]> => of([makeBuilding('pump', 'Pompe')]);
        townStatisticsService = { getGazette: vi.fn().mockName('getGazette') } as unknown as MockedObject<TownStatisticsService>;
        const observerAndOwnRoutes: Routes = [
            { path: 'stats', children: [{ path: 'gazette', component: GazetteComponent }] },
            { path: 'bank', component: DummyPageComponent },
            { path: 'map', component: DummyPageComponent }
        ];
        await TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    { path: 'town/:mapId', children: observerAndOwnRoutes },
                    { path: 'my-town', children: observerAndOwnRoutes }
                ]),
                { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
                { provide: TownStatisticsService, useValue: townStatisticsService },
                { provide: ApiService, useValue: apiService }
            ]
        }).compileComponents();
    });

    it('renders the column headers', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([]);

        const headers: string[] = Array.from(harness.routeNativeElement?.querySelectorAll('th') ?? [])
            .map((th: Element): string => th.textContent?.trim() ?? '');
        expect(headers).toEqual(['Jour', 'Attaque', 'Défense', 'Eau perdue', 'Morts', 'Votes', 'Régénération', '']);
    });

    it('unfolds a day to show the buildings built and destroyed since the previous capture', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { built: ['pump'], destroyed: ['wall'] })]);
        const toggle: HTMLButtonElement = rows(harness)[0].querySelector('button[data-action="toggle-buildings"]') as HTMLButtonElement;
        expect(harness.routeNativeElement?.querySelector('.buildings-detail')).toBeNull();
        expect(toggle.getAttribute('aria-expanded')).toBe('false');

        toggle.click();
        harness.detectChanges();

        const detail: HTMLElement = harness.routeNativeElement?.querySelector('.buildings-detail') as HTMLElement;
        expect(detail.querySelector('.built')?.textContent).toContain('Pompe');
        expect(detail.querySelector('.destroyed')?.textContent).toContain('wall');
        expect(toggle.getAttribute('aria-expanded')).toBe('true');

        toggle.click();
        harness.detectChanges();
        expect(harness.routeNativeElement?.querySelector('.buildings-detail')).toBeNull();
    });

    it('cannot unfold a day without known building changes', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6), makeDay(5, { built: [], destroyed: [] })]);

        expect(harness.routeNativeElement?.querySelector('button[data-action="toggle-buildings"]')).toBeNull();
    });

    it('lists days from the most recent to the oldest', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(4), makeDay(6), makeDay(5)]);

        expect(rows(harness).map((row: HTMLTableRowElement): string => cell(row, 'day').textContent?.trim() ?? '')).toEqual(['6', '5', '4']);
    });

    it('shows a dash for a day that was not captured, and for a day without deaths or evolution', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(4, { captured: false, attack: null, defense: null, waterLost: null })]);

        const row: HTMLTableRowElement = rows(harness)[0];
        ['attack', 'defense', 'waterLost', 'deaths', 'evolutions'].forEach((column: string): void => {
            expect(cell(row, column).textContent?.trim()).toBe('—');
        });
    });

    it('shows each death with the small cause icon and the cause in a tooltip', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, {
            deaths: [{ userId: 1, name: 'Zerah', causeOfDeath: { dtype: 1, ref: 'thirst', icon: 'thirst', label: { fr: 'Déshydratation', en: 'Déshydratation', de: 'Déshydratation', es: 'Déshydratation' } } }]
        })]);

        const death: HTMLElement = cell(rows(harness)[0], 'deaths');
        expect(death.textContent).toContain('Zerah');
        expect(death.querySelector('img')?.getAttribute('src')?.endsWith('pictos/r_dwater.gif')).toBe(true);
        const tooltip: MatTooltipHarness = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(MatTooltipHarness.with({ selector: '.dead' }));
        await tooltip.show();
        expect(await tooltip.getTooltipText()).toBe('Déshydratation');
    });

    it('shows the evolution with the building label and level, and its day range when it spans several days', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { evolutions: [{ buildingUid: 'pump', level: 2 }], evolutionsSinceDay: 3 })]);

        const text: string = cell(rows(harness)[0], 'evolutions').textContent ?? '';
        expect(text).toContain('Pompe niv. 2');
        expect(text).toContain('entre le jour 3 et le jour 6');
    });

    it('shows the regeneration direction on a compass rose with its rate', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { regenDirection: 'Nordosten', regenLevel: 2, regenRate: 25 })]);

        const regen: HTMLElement = cell(rows(harness)[0], 'regen');
        expect(regen.querySelector('.northeast-pointer')?.classList.contains('selected')).toBe(true);
        expect(regen.querySelector('.north-pointer')?.classList.contains('selected')).toBe(false);
        expect(regen.textContent).toContain('25 %');
    });

    it('names the regeneration direction in a tooltip over the rose', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { regenDirection: 'Nordosten', regenLevel: 2, regenRate: 25 })]);

        const tooltip: MatTooltipHarness = await TestbedHarnessEnvironment.loader(harness.fixture).getHarness(MatTooltipHarness.with({ selector: 'td.regen .rose' }));
        await tooltip.show();
        expect(await tooltip.getTooltipText()).toBe('Nord-Est');
    });

    it('draws the regeneration rose small', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { regenDirection: 'Nordosten', regenLevel: 2, regenRate: 25 })]);

        expect((cell(rows(harness)[0], 'regen').querySelector('.mho-compass-rose') as HTMLElement).style.width).toBe('44px');
    });

    it('shows a question mark instead of the rose when the direction is unknown', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(4, { regenDirection: null, regenRate: 20 })]);

        const regen: HTMLElement = cell(rows(harness)[0], 'regen');
        expect(regen.querySelector('mho-compass-rose')).toBeNull();
        expect(regen.textContent).toContain('?');
        expect(regen.textContent).toContain('20 %');
    });

    it('links to the bank and the map of the day in observer mode', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6)], 'town/123/stats/gazette');

        const hrefs: string[] = Array.from(cell(rows(harness)[0], 'links').querySelectorAll('a')).map((a: HTMLAnchorElement): string => a.getAttribute('href') ?? '');
        expect(hrefs).toEqual(['/town/123/bank?day=6', '/town/123/map?day=6']);
    });

    it('names the bank and map icon links', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6)]);

        const labels: (string | null)[] = Array.from(cell(rows(harness)[0], 'links').querySelectorAll('a')).map((a: HTMLAnchorElement): string | null => a.getAttribute('aria-label'));
        expect(labels).toEqual(['Banque', 'Carte']);
    });

    it('links to the bank and the map of the day in the own town', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6)]);

        const hrefs: string[] = Array.from(cell(rows(harness)[0], 'links').querySelectorAll('a')).map((a: HTMLAnchorElement): string => a.getAttribute('href') ?? '');
        expect(hrefs).toEqual(['/my-town/bank?day=6', '/my-town/map?day=6']);
    });

    it('shows the charts beside the table once the gazette is loaded', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount([makeDay(6, { regenDirection: 'Norden', regenRate: 25 })]);

        expect(harness.routeNativeElement?.querySelectorAll('aside.stats canvas').length).toBe(2);
    });

    it('falls back to the raw building uid when the buildings cannot be loaded', async (): Promise<void> => {
        apiService.getBuildings = (): Observable<Building[]> => throwError((): Error => new Error('boom'));
        const harness: RouterTestingHarness = await mount([makeDay(6, { evolutions: [{ buildingUid: 'pump', level: 2 }] })]);

        expect(cell(rows(harness)[0], 'evolutions').textContent).toContain('pump niv. 2');
    });

    describe('building labels', (): void => {
        const previous_locale: string = moment.locale();

        afterEach((): void => {
            moment.locale(previous_locale);
        });

        async function evolutionText(label: Building['label'], locale: string): Promise<string> {
            moment.locale(locale);
            const building: Building = makeBuilding('pump', '');
            building.label = label;
            apiService.getBuildings = (): Observable<Building[]> => of([building]);
            const harness: RouterTestingHarness = await mount([makeDay(6, { evolutions: [{ buildingUid: 'pump', level: 2 }] })]);
            return cell(rows(harness)[0], 'evolutions').textContent ?? '';
        }

        it('picks the label of the current locale', async (): Promise<void> => {
            expect(await evolutionText({ fr: 'Pompe', en: 'Pump', de: 'Pumpe', es: 'Bomba' }, 'en')).toContain('Pump niv. 2');
        });

        it('falls back to another language when the current one is empty', async (): Promise<void> => {
            expect(await evolutionText({ fr: 'Pompe', en: '', de: '', es: '' }, 'en')).toContain('Pompe niv. 2');
        });

        it('falls back to the uid when every label is empty', async (): Promise<void> => {
            expect(await evolutionText({ fr: '', en: '', de: '', es: '' }, 'en')).toContain('pump niv. 2');
        });
    });

    it('does not break when the gazette cannot be loaded', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount(throwError((): Error => new Error('boom')));

        expect(rows(harness).length).toBe(0);
        expect(harness.routeNativeElement?.querySelector('mho-gazette-regen-charts')).toBeNull();
    });

    it('does not draw the charts before the gazette is loaded', async (): Promise<void> => {
        const harness: RouterTestingHarness = await mount(new Subject<TownGazetteDayDTO[]>());

        expect(harness.routeNativeElement?.querySelector('mho-gazette-regen-charts')).toBeNull();
    });
});
