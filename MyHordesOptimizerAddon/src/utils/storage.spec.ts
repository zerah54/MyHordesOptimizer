import { afterEach, describe, expect, it, vi } from 'vitest';

import { onStorageItemChange } from './storage';

describe('onStorageItemChange', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('relaie la nouvelle valeur via GM_addValueChangeListener quand il est disponible', () => {
        let registered: ((name: string, old_value: unknown, new_value: unknown, remote: boolean) => void) | undefined;
        vi.stubGlobal('GM_addValueChangeListener', (_key: string, cb: typeof registered): number => {
            registered = cb;
            return 1;
        });
        const listener: (value: unknown) => void = vi.fn();

        onStorageItemChange('k', listener);
        registered!('k', false, true, true);

        expect(listener).toHaveBeenCalledWith(true);
    });

    it('se rabat sur storage.onChanged et ne relaie que la clé écoutée en stockage local', () => {
        let registered: ((changes: Record<string, { newValue?: unknown }>, area: string) => void) | undefined;
        vi.stubGlobal('chrome', { storage: { onChanged: { addListener: (cb: typeof registered): void => { registered = cb; } } } });
        const listener: (value: unknown) => void = vi.fn();

        onStorageItemChange('k', listener);
        registered!({ autre: { newValue: true } }, 'local');
        registered!({ k: { newValue: true } }, 'sync');
        registered!({ k: { newValue: true } }, 'local');

        expect(listener).toHaveBeenCalledTimes(1);
        expect(listener).toHaveBeenCalledWith(true);
    });

    it('ne lève rien quand aucun backend ne propose d\'écoute', () => {
        expect(() => onStorageItemChange('k', vi.fn())).not.toThrow();
    });
});
