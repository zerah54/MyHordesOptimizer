import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mho_copy_map_id } from '../config/constants';
import { getStorageItem, setStorageItem } from '../utils/storage';
import { createCopyButton } from './copy-button';

/** `texts.ts` appelle `getScriptInfo()` au chargement du module (cf. camping-predict.spec.ts) */
vi.mock('../utils/version', () => ({
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true
}));

vi.mock('../utils/storage', () => ({
    getStorageItem: vi.fn(),
    setStorageItem: vi.fn()
}));

describe('createCopyButton', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div id="buttons"></div><div id="map-block"></div>';
        vi.mocked(getStorageItem).mockResolvedValue(undefined);
    });

    it('reste désactivé jusqu\'à la fin de l\'écriture', async () => {
        let finishWrite: () => void = (): void => undefined;
        vi.mocked(setStorageItem).mockReturnValue(new Promise<void>((resolve: () => void): void => {
            finishWrite = resolve;
        }));
        createCopyButton('gh', 'map', 'map-block', 'buttons');
        const button: HTMLButtonElement = document.getElementById(mho_copy_map_id) as HTMLButtonElement;

        button.click();
        await Promise.resolve();

        expect(button.disabled).toBe(true);
        expect(setStorageItem).toHaveBeenCalledTimes(1);

        finishWrite();
        await new Promise<void>((resolve: () => void): void => {
            setTimeout(resolve);
        });

        expect(button.disabled).toBe(false);
    });
});
