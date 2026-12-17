import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ThemeFamily, ThemeMode, ThemeService } from './theme.service';

describe('ThemeService', (): void => {
    let service: ThemeService;

    beforeEach((): void => {
        localStorage.removeItem('theme');
        localStorage.removeItem('theme-mode');
        service = TestBed.inject(ThemeService);
    });

    afterEach((): void => {
        localStorage.removeItem('theme');
        localStorage.removeItem('theme-mode');
    });

    const cases: [ThemeFamily, ThemeMode, boolean][] = [
        ['noel', 'dark', true],
        ['noel', 'light', false],
        ['halloween', 'light', false],
        ['halloween', 'dark', true],
    ];
    for (const [family, mode, expected_dark] of cases) {
        it(`follows the chosen mode for ${family} in ${mode}`, (): void => {
            service.setPreference(family);
            service.setMode(mode);
            TestBed.tick();

            expect(service.is_dark()).toBe(expected_dark);
            expect(document.documentElement.dataset['scheme']).toBe(expected_dark ? 'dark' : 'light');
            expect(document.documentElement.classList.contains(`mode-${mode}`)).toBe(true);
        });
    }
});

describe('ThemeService (prérendu)', (): void => {
    it('leaves the document untouched: the theme depends on the user and is applied by the client', (): void => {
        document.documentElement.className = '';
        TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });

        TestBed.inject(ThemeService);
        TestBed.tick();

        expect(document.documentElement.className).toBe('');
    });
});
