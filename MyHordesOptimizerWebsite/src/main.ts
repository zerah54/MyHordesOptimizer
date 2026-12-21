// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference types="@angular/localize" />

import 'moment/locale/de';
import 'moment/locale/en-gb';
import 'moment/locale/es';
import 'moment/locale/fr';

import { registerLocaleData } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import localeDE from '@angular/common/locales/de';
import localeEN from '@angular/common/locales/en';
import localeES from '@angular/common/locales/es';
import localeFR from '@angular/common/locales/fr';
import { ApplicationRef, enableProdMode } from '@angular/core';
import { loadTranslations } from '@angular/localize';
import { bootstrapApplication } from '@angular/platform-browser';
import * as Sentry from '@sentry/angular';

import { environment } from './environments/environment';
import { release } from './environments/release';

Sentry.init({
    enabled: environment.sentry_enabled,
    release: release !== '' ? release : undefined,
    dsn: 'https://61d309773a068eb1aeaaae0e3fe39f23@o4506962035539968.ingest.us.sentry.io/4506962042224640',
    // Comportement de la v10 : la v11 collecte tout, joint des stack traces synthétiques et ne renouvelle plus la session par navigation.
    attachStacktrace: false,
    dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: {
            request: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
            response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
        },
        httpBodies: [],
        urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
        genAI: { inputs: false, outputs: false },
        databaseQueryData: false,
        graphQL: { document: false, variables: false },
    },
    integrations: [Sentry.browserSessionIntegration({ lifecycle: 'route' })],
    // Erreur HTTP sans gestionnaire chez l'abonné : déjà affichée par l'intercepteur, et son message contient l'URL (clé du joueur comprise).
    beforeSend: (event: Sentry.ErrorEvent, hint: Sentry.EventHint): Sentry.ErrorEvent | null => hint.originalException instanceof HttpErrorResponse ? null : event,
});

registerLocaleData(localeDE);
registerLocaleData(localeEN);
registerLocaleData(localeES);
registerLocaleData(localeFR);

if (environment.production) {
    enableProdMode();
}

/** Traductions par langue, générées depuis les XLF par `npm run i18n:json` ; chacune est un chunk du build, mis en cache. */
const TRANSLATIONS: Readonly<Record<string, () => Promise<{ default: Record<string, string> }>>> = {
    en: () => import('./i18n/generated/messages.en.json'),
    es: () => import('./i18n/generated/messages.es.json'),
    de: () => import('./i18n/generated/messages.de.json'),
};

/** Langues traduites (le français est la langue source) ; même liste que le sélecteur de langue du menu. */
const TRANSLATED_LOCALES: readonly string[] = Object.keys(TRANSLATIONS);

const stored_lang: string | null = localStorage.getItem('mho-locale');
if (stored_lang !== null && stored_lang !== 'fr' && !TRANSLATED_LOCALES.includes(stored_lang)) {
    /** Valeur inconnue : retirée, sinon LOCALE_ID la reprend et les formats de date échouent */
    localStorage.removeItem('mho-locale');
}
const lang: string = stored_lang !== null && TRANSLATED_LOCALES.includes(stored_lang) ? stored_lang : 'fr';

/**
 * L'application n'est importée qu'une fois les traductions chargées : un `$localize` évalué au chargement d'un module
 * (libellés des enums, constantes) resterait sinon en français.
 */
initLanguage(lang)
    .then((): Promise<[typeof import('./app/app.component'), typeof import('./app/app.config')]> =>
        Promise.all([import('./app/app.component'), import('./app/app.config')]))
    .then(([{ AppComponent }, { appConfig }]: [typeof import('./app/app.component'), typeof import('./app/app.config')]): Promise<ApplicationRef> =>
        bootstrapApplication(AppComponent, appConfig))
    .catch((err: unknown): void => console.error(err));

/**
 * Charge les traductions de la langue ; en cas d'échec (réseau), le site démarre en français.
 * @param {string} locale Langue choisie.
 * @returns {Promise<void>} Résolue une fois les traductions chargées, ou abandonnées.
 */
async function initLanguage(locale: string): Promise<void> {
    const load: (() => Promise<{ default: Record<string, string> }>) | undefined = TRANSLATIONS[locale];
    if (load === undefined) {
        return;
    }

    try {
        loadTranslations((await load()).default);
        $localize.locale = locale;
    } catch (error: unknown) {
        console.error(error);
    }
}
