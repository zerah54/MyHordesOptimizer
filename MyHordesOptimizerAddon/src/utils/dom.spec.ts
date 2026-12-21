import { describe, expect, it, vi } from 'vitest';

import { createCheckboxDropdown, ensureDashedSeparatorAfter, parseInertHtml } from './dom';

/** `texts.ts` appelle `getScriptInfo()` au chargement du module (cf. camping-predict.spec.ts) */
vi.mock('./version', () => ({
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true
}));

describe('ensureDashedSeparatorAfter', () => {
    it('creates a dashed hr right after the anchor when none exists', () => {
        document.body.innerHTML = '<div id="root"><span id="anchor"></span><span id="rest"></span></div>';
        const anchor: Element = document.getElementById('anchor') as Element;

        const separator: Element = ensureDashedSeparatorAfter(anchor);

        expect(separator.tagName).toBe('HR');
        expect(separator.classList.contains('dashed')).toBe(true);
        expect(anchor.nextElementSibling).toBe(separator);
        expect(separator.nextElementSibling?.id).toBe('rest');
    });

    it('reuses the existing dashed hr instead of adding a second one', () => {
        document.body.innerHTML = '<div id="root"><span id="anchor"></span><hr class="dashed" id="existing"><span id="rest"></span></div>';
        const anchor: Element = document.getElementById('anchor') as Element;
        const existing: Element = document.getElementById('existing') as Element;

        const separator: Element = ensureDashedSeparatorAfter(anchor);

        expect(separator).toBe(existing);
        expect(document.querySelectorAll('hr.dashed').length).toBe(1);
    });

    it('returns the anchor itself when it is already a dashed hr, without creating another one', () => {
        document.body.innerHTML = '<div id="root"><hr class="dashed" id="anchor"><span id="rest"></span></div>';
        const anchor: Element = document.getElementById('anchor') as Element;

        const separator: Element = ensureDashedSeparatorAfter(anchor);

        expect(separator).toBe(anchor);
        expect(document.querySelectorAll('hr.dashed').length).toBe(1);
    });
});

describe('parseInertHtml', () => {
    it('analyse dans un document à part, sans rien insérer dans la page', () => {
        const parsed: Document = parseInertHtml('<input id="app_ext" value="abc"><img src="https://example.invalid/x.png">');

        expect(parsed).not.toBe(document);
        expect((parsed.querySelector('#app_ext') as HTMLInputElement).value).toBe('abc');
        expect(document.querySelector('#app_ext')).toBeNull();
    });
});

describe('createCheckboxDropdown', () => {
    it('aligne la largeur du volet à l\'ouverture, sans `ResizeObserver`', () => {
        vi.stubGlobal('ResizeObserver', undefined);
        const dropdown: { container: HTMLDivElement } = createCheckboxDropdown('Label', 'mho-test-dropdown', [{ value: 'a', text: 'A' }], (): void => undefined);
        document.body.appendChild(dropdown.container);
        const toggle: HTMLSelectElement = dropdown.container.querySelector('select') as HTMLSelectElement;
        Object.defineProperty(toggle, 'offsetWidth', { configurable: true, get: (): number => 120 });

        toggle.click();

        const panel: HTMLElement = dropdown.container.querySelector('.mho-checkbox-dropdown-panel') as HTMLElement;
        expect(panel.style.display).toBe('block');
        expect(panel.style.width).toBe('120px');
        vi.unstubAllGlobals();
        dropdown.container.remove();
    });
});
