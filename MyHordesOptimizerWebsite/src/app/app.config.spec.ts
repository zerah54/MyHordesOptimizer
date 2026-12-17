import { ClassProvider, ValueProvider } from '@angular/core';
import { MAT_ICON_DEFAULT_OPTIONS, MatIconDefaultOptions } from '@angular/material/icon';
import { TitleStrategy } from '@angular/router';

import { SeoTitleStrategy } from './_core/services/seo-title-strategy';
import { appConfig } from './app.config';

describe('appConfig', (): void => {
    it('defaults mat-icon to material-symbols-rounded, the only icon font loaded by the app', (): void => {
        const provider: ValueProvider | undefined = appConfig.providers
            .find((p: unknown): p is ValueProvider => typeof p === 'object' && p !== null && 'provide' in p && p.provide === MAT_ICON_DEFAULT_OPTIONS) as ValueProvider | undefined;

        expect((provider?.useValue as MatIconDefaultOptions | undefined)?.fontSet).toBe('material-symbols-rounded');
    });

    it('uses SeoTitleStrategy to set title, description, Open Graph and canonical on each navigation', (): void => {
        const provider: ClassProvider | undefined = appConfig.providers
            .find((p: unknown): p is ClassProvider => typeof p === 'object' && p !== null && 'provide' in p && p.provide === TitleStrategy) as ClassProvider | undefined;

        expect(provider?.useClass).toBe(SeoTitleStrategy);
    });
});
