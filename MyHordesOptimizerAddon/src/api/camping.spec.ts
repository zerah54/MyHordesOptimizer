import { describe, expect, it, type Mock, vi } from 'vitest';

import { texts } from '../i18n/texts';
import type { I18nLabel } from '../types';
import { fetcher } from '../utils/fetch';
import { getI18N } from '../utils/i18n';
import { type CampingOdds, type CampingParameters, createCampingResultUpdater, formatCampingResult } from './camping';

vi.mock('../utils/fetch', () => ({ fetcher: vi.fn() }));

/**
 * `texts.ts` appelle `getScriptInfo()` au chargement du module : en jsdom (Vitest),
 * `GM_info`/`browser`/`chrome` n'existent pas (cf. camping-predict.spec.ts).
 */
vi.mock('../utils/version', () => ({
    convertResponsePromiseToError: (): Promise<never> => Promise.reject(new Error('mock: not used by this spec')),
    getErrorFromApi: (error: unknown): unknown => error,
    isScriptVersionLastVersion: (): boolean => true,
    isNewVersion: (): boolean => false,
    toggleNewChangelog: (): undefined => undefined,
    toggleNewVersion: (): undefined => undefined,
    getOrigin: (): string => 'script',
    isScript: (): boolean => true,
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getChangelog: (): string => ''
}));

const LABEL: I18nLabel = { en: 'Label', fr: 'Libellé', de: 'Label', es: 'Etiqueta' };

describe('formatCampingResult', () => {
    it('shows only the real chance when neither the cap nor the floor changed it', () => {
        expect(formatCampingResult({ probability: 42, boundedProbability: 42, label: LABEL }))
            .toBe(`${getI18N(LABEL)} - 42%`);
    });

    it('adds the raw chance when the cap lowered it', () => {
        expect(formatCampingResult({ probability: 130, boundedProbability: 90, label: LABEL }))
            .toBe(`${getI18N(LABEL)} - 90% (${getI18N(texts.camping_raw_probability)} 130%)`);
    });

    it('adds the raw chance when the floor raised it', () => {
        expect(formatCampingResult({ probability: -80, boundedProbability: 0, label: LABEL }))
            .toBe(`${getI18N(LABEL)} - 0% (${getI18N(texts.camping_raw_probability)} -80%)`);
    });
});

describe('createCampingResultUpdater', () => {
    const jsonResponse = (odds: CampingOdds): Response => ({ status: 200, json: (): Promise<CampingOdds> => Promise.resolve(odds) }) as Response;

    it('affiche la dernière demande même quand la précédente répond après elle', async () => {
        const fetcher_mock: Mock = fetcher as unknown as Mock;
        let resolveFirst: (response: Response) => void = (): void => undefined;
        fetcher_mock
            .mockImplementationOnce((): Promise<Response> => new Promise<Response>((resolve: (response: Response) => void): void => {
                resolveFirst = resolve;
            }))
            .mockImplementationOnce((): Promise<Response> => Promise.resolve(jsonResponse({ probability: 60, boundedProbability: 60, label: LABEL })));
        const target: HTMLDivElement = document.createElement('div');
        const update: (camping_parameters: CampingParameters) => void = createCampingResultUpdater(target);

        update({ campings: 0 } as CampingParameters);
        update({ campings: 1 } as CampingParameters);
        await new Promise<void>((resolve: () => void): void => {
            setTimeout(resolve);
        });
        resolveFirst(jsonResponse({ probability: 20, boundedProbability: 20, label: LABEL }));
        await new Promise<void>((resolve: () => void): void => {
            setTimeout(resolve);
        });

        expect(target.textContent).toBe(`${getI18N(LABEL)} - 60%`);
    });
});
