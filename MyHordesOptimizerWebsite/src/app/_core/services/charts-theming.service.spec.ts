import { TestBed } from '@angular/core/testing';
import type Chart from 'chart.js/auto';

import { ChartsThemingService } from './charts-theming.service';

describe('ChartsThemingService', (): void => {
    it('n\'applique les couleurs à Chart.js qu\'une fois confié par une page, puis à chaque changement de thème', (): void => {
        const service: ChartsThemingService = TestBed.inject(ChartsThemingService);
        const chart: { defaults: { color: unknown, borderColor: unknown } } = { defaults: { color: 'initial', borderColor: 'initial' } };

        expect((): void => service.defineColorsWithTheme()).not.toThrow();

        service.useChart(chart as unknown as typeof Chart);
        expect(chart.defaults.color).toBe(service.color('text'));
        expect(chart.defaults.borderColor).toBe(service.color('grid'));

        chart.defaults.color = 'changé';
        service.defineColorsWithTheme();
        expect(chart.defaults.color).toBe(service.color('text'));
    });
});
