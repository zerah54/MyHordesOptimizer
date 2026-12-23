import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { btn_id } from '../config/constants';
import { state } from '../state';
import { getErrorFromApi, isScriptVersionLastVersion, toggleNewChangelog } from './version';

afterEach(() => {
    vi.unstubAllGlobals();
    state.parameters = undefined;
});

describe('isScriptVersionLastVersion', () => {
    it('compares versions on Chrome origin instead of always returning true', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '1.0.0', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '2.0.0' }];

        expect(isScriptVersionLastVersion()).toBe(false);
    });

    it('returns true on Chrome origin when the running version is current', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '2.0.0', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '2.0.0' }];

        expect(isScriptVersionLastVersion()).toBe(true);
    });

    it('compares version parts numerically, not lexicographically', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '1.1.9', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '1.1.54' }];

        expect(isScriptVersionLastVersion()).toBe(false);
    });

    it('returns true when a higher major version compensates a lower minor version', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '2.0.0', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '1.9.9' }];

        expect(isScriptVersionLastVersion()).toBe(true);
    });

    it('returns true when a higher minor version compensates a reset patch', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '1.6.0', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '1.5.23' }];

        expect(isScriptVersionLastVersion()).toBe(true);
    });

    it('still returns false when the running version is genuinely behind', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '1.5.23', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '1.6.0' }];

        expect(isScriptVersionLastVersion()).toBe(false);
    });
});

describe('getScriptInfo', () => {
    beforeEach((): void => {
        vi.resetModules();
    });

    it('falls back to a default name when no origin ever resolved script info', async (): Promise<void> => {
        const fresh: typeof import('./version') = await import('./version');

        expect(fresh.getScriptInfo()).toEqual({ name: 'MHO Addon' });
    });

    it('garde la dernière version lue quand l\'extension est mise à jour sous la page', async (): Promise<void> => {
        const fresh: typeof import('./version') = await import('./version');
        vi.stubGlobal('chrome', { runtime: { getManifest: (): unknown => ({ version: '1.1.72', name: 'MyHordes Optimizer' }) } });
        fresh.getScriptInfo();
        vi.stubGlobal('chrome', { runtime: { getManifest: (): never => { throw new Error('Extension context invalidated.'); } } });

        expect(fresh.getScriptInfo().version).toBe('1.1.72');
    });
});

describe('getErrorFromApi', () => {
    it('links directly to updateURL on script origin when the version is outdated', () => {
        vi.stubGlobal('GM_info', { script: { version: '1.0.0', name: 'MyHordes Optimizer', updateURL: 'https://example.test/script.user.js' } });
        state.parameters = [{ name: 'ScriptVersion', value: '2.0.0' }];

        const html: string = getErrorFromApi({ name: 'Error', status: 500 } as unknown as Error);

        expect(html).toContain('https://example.test/script.user.js');
    });

    it('never renders an "undefined" link on chrome origin when the version is outdated', () => {
        vi.stubGlobal('chrome', {
            runtime: { getManifest: () => ({ version: '1.0.0', name: 'MyHordes Optimizer' }) }
        });
        state.parameters = [{ name: 'ScriptVersion', value: '2.0.0' }];

        const html: string = getErrorFromApi({ name: 'Error', status: 500 } as unknown as Error);

        expect(html).not.toContain('href="undefined"');
    });

    it('shows reload guidance instead of an undefined version when script info is unavailable', async (): Promise<void> => {
        vi.resetModules();
        const fresh: typeof import('./version') = await import('./version');
        const html: string = fresh.getErrorFromApi({ name: 'Error', status: 500 } as unknown as Error);

        expect(html).not.toContain('undefined');
    });

    it('affiche le message générique sans lever quand l\'erreur manque (rejet sans motif)', () => {
        const html: string | undefined = getErrorFromApi(undefined);

        expect(html).toBeDefined();
        expect(html).not.toContain('undefined');
    });

    it('n\'affiche pas « undefined » quand l\'erreur n\'a ni message ni nom', () => {
        const html: string = getErrorFromApi({ status: 400 } as unknown as Error);

        expect(html).toContain('400');
        expect(html).not.toContain('undefined');
    });

    it('escapes the server message instead of injecting it as HTML', () => {
        const html: string = getErrorFromApi({ name: 'Error', status: 400, message: '<img src=x onerror="alert(1)">' } as unknown as Error);

        expect(html).not.toContain('<img');
        expect(html).toContain('&lt;img');
    });
});

describe('toggleNewChangelog', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('garde la pastille quand on la remet à true', () => {
        document.body.innerHTML = `<div id="${btn_id}" class="mho-new-changelog"><div id="version" class="mho-new-changelog"></div></div>`;

        toggleNewChangelog(true);

        expect(document.getElementById(btn_id)?.classList.contains('mho-new-changelog')).toBe(true);
        expect(document.getElementById('version')?.classList.contains('mho-new-changelog')).toBe(true);
    });

    it('retire la pastille à false', () => {
        document.body.innerHTML = `<div id="${btn_id}" class="mho-new-changelog"><div id="version" class="mho-new-changelog"></div></div>`;

        toggleNewChangelog(false);

        expect(document.querySelector('.mho-new-changelog')).toBeNull();
    });
});
