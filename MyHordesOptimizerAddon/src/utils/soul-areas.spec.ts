import { describe, expect, it } from 'vitest';

import { isShaman, readSoulAnchors } from './soul-areas';

/** Fragment de la page des portes : un marqueur d'âme dans une cellule `.zone` de la grille `.zone-grid` (Overview.tsx). */
function doorsPage(column: number, row: number): HTMLElement {
    const root: HTMLElement = document.createElement('div');
    root.innerHTML = `<div class="zone-grid"><div class="zone" style="grid-column-start: ${column}; grid-row-start: ${row}"><div class="soul-area"></div></div></div>`;
    return root;
}

describe('readSoulAnchors()', () => {
    it('convertit la position de grille en coordonnées relatives à la ville', () => {
        expect(readSoulAnchors(doorsPage(8, 3), 7, 6)).toEqual([{ x: 0, y: 4 }]);
    });

    it('ignore un marqueur dont la cellule n\'a pas de position de grille', () => {
        const root: HTMLElement = document.createElement('div');
        root.innerHTML = '<div class="zone-grid"><div class="zone"><div class="soul-area"></div></div></div>';

        expect(readSoulAnchors(root, 7, 6)).toEqual([]);
    });

    it('renvoie une liste vide si la grille est rendue sans marqueur', () => {
        const root: HTMLElement = document.createElement('div');
        root.innerHTML = '<div class="zone-grid"><div class="zone"></div></div>';

        expect(readSoulAnchors(root, 7, 6)).toEqual([]);
    });

    it('renvoie null tant que la grille de la carte n\'est pas rendue', () => {
        expect(readSoulAnchors(document.createElement('div'), 7, 6)).toBeNull();
    });
});

describe('isShaman()', () => {
    it('reconnaît le métier chaman', () => {
        expect(isShaman('shaman', document.createElement('div'))).toBe(true);
    });

    it('refuse un autre métier sans marqueur', () => {
        expect(isShaman('dig', document.createElement('div'))).toBe(false);
        expect(isShaman(undefined, document.createElement('div'))).toBe(false);
    });

    it('reconnaît un chaman de rôle à la présence d\'un marqueur', () => {
        expect(isShaman('dig', doorsPage(8, 3))).toBe(true);
    });
});
