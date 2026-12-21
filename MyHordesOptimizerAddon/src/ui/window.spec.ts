import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWindow } from './window';

/** `texts.ts` appelle `getScriptInfo()` au chargement du module (cf. camping-predict.spec.ts) */
vi.mock('../utils/version', () => ({
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true
}));

describe('createWindow', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div id="post-office"></div>';
        document.body.removeAttribute('style');
    });

    afterEach(() => {
        document.onmouseup = null;
        document.onmousemove = null;
    });

    it('se déplace au glisser sans écraser les gestionnaires souris du document', () => {
        const game_mouseup = (): void => undefined;
        document.onmouseup = game_mouseup;
        createWindow('mho-test-window', false);
        const handle: HTMLElement = document.getElementById('mho-test-window-drag-handle') as HTMLElement;
        const window_element: HTMLElement = document.getElementById('mho-test-window') as HTMLElement;

        handle.dispatchEvent(new MouseEvent('mousedown', { clientX: 10, clientY: 10, bubbles: true }));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 30, clientY: 25 }));
        document.dispatchEvent(new MouseEvent('mouseup'));
        document.dispatchEvent(new MouseEvent('mousemove', { clientX: 100, clientY: 100 }));

        expect(window_element.style.left).toBe('20px');
        expect(window_element.style.top).toBe('15px');
        expect(document.onmouseup).toBe(game_mouseup);
    });

    it('à la fermeture, ne retire que le blocage du défilement', () => {
        createWindow('mho-test-window', false);
        document.body.style.overflow = 'hidden';
        document.body.style.color = 'red';

        (document.querySelector('#mho-test-window-overlay img') as HTMLElement).click();

        expect(document.body.style.overflow).toBe('');
        expect(document.body.style.color).toBe('red');
    });
});
