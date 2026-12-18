import { describe, expect, it, vi } from 'vitest';

import type { ApiBuildingRef } from '../types/building-plan';
import { applyBuildingListOrder, buildTreeRanks, readBuildingRow } from './building-list-sort';

vi.mock('../utils/page', () => ({}));

/** Référentiel minimal : libellé identique dans toutes les langues. */
function ref(id: number, name: string, parentId: number | null, displayOrder: number | null): ApiBuildingRef {
    return { id, uid: name, label: { fr: name, en: name, de: name, es: name }, maxLife: 0, parentId, displayOrder };
}

/** Liste au format du jeu ; `defense` vaut `[barré, réel]` pour une défense réduite. */
function buildList(rows: { name: string; defense?: number | [number, number]; level?: number }[]): HTMLUListElement {
    document.body.innerHTML = `<ul>${rows.map((row: { name: string; defense?: number | [number, number]; level?: number }): string => {
        const level: string = row.level ? `<div class="hide-desktop hide-sm"><em>Niveau&nbsp;${row.level}</em></div>` : '';
        let defense: string = '';
        if (Array.isArray(row.defense)) defense = `<em>+&nbsp;<s>${row.defense[0]}</s>&nbsp;${row.defense[1]}&nbsp;en défense</em>`;
        else if (row.defense !== undefined) defense = `<em>+&nbsp;${row.defense}&nbsp;en défense</em>`;
        return `<li><div class="flex top gap"><div class="flex column data"><span>${row.name}</span>${level}${defense}</div></div></li>`;
    }).join('')}</ul>`;
    return document.querySelector('ul') as HTMLUListElement;
}

/** Noms dans l'ordre visuel (propriété CSS `order`, ordre DOM à égalité). */
function visualOrder(list: HTMLUListElement): string {
    return Array.from(list.querySelectorAll('li'))
        .map((li: HTMLLIElement, index: number): [number, number, string] => [Number(li.style.order || 0), index, li.querySelector('span')!.textContent!])
        .sort((a: [number, number, string], b: [number, number, string]): number => a[0] - b[0] || a[1] - b[1])
        .map((entry: [number, number, string]): string => entry[2])
        .join(',');
}

describe('readBuildingRow', () => {
    it('lit la défense réelle, pas la valeur barrée ni le niveau', () => {
        const list: HTMLUListElement = buildList([{ name: 'Lance-grenades', defense: [380, 40], level: 5 }, { name: 'Filtre' }]);
        const [first, second]: HTMLLIElement[] = Array.from(list.querySelectorAll('li'));
        expect(readBuildingRow(first)).toEqual({ name: 'Lance-grenades', defense: 40 });
        expect(readBuildingRow(second)).toEqual({ name: 'Filtre', defense: 0 });
    });

    it('lit une défense à 4 chiffres', () => {
        const list: HTMLUListElement = buildList([{ name: 'Décharge publique', defense: 8898, level: 2 }]);
        expect(readBuildingRow(list.querySelector('li')!).defense).toBe(8898);
    });
});

describe('buildTreeRanks', () => {
    it('parcourt l\'arbre en profondeur, rang du jeu puis nom', () => {
        const ranks: Map<string, number> = buildTreeRanks([
            ref(1, 'Muraille', null, 2),
            ref(2, 'Pompe', null, 1),
            ref(3, 'Grand fossé', 1, 0),
            ref(4, 'Barrières', 1, 0),
            ref(5, 'Douves', 3, 0)
        ]);
        expect(Array.from(ranks.keys())).toEqual(['Pompe', 'Muraille', 'Barrières', 'Grand fossé', 'Douves']);
    });
});

describe('applyBuildingListOrder', () => {
    const rows: { name: string; defense?: number | [number, number] }[] = [
        { name: 'Muraille', defense: 50 },
        { name: 'Pompe' },
        { name: 'Barrières', defense: 40 },
        { name: 'Grand fossé', defense: 30 }
    ];
    const ranks: Map<string, number> = buildTreeRanks([
        ref(1, 'Muraille', null, 2), ref(2, 'Pompe', null, 1), ref(3, 'Grand fossé', 1, 1), ref(4, 'Barrières', 1, 0)
    ]);

    it('alphabétique', () => {
        const list: HTMLUListElement = buildList(rows);
        applyBuildingListOrder(list, 'alpha', ranks);
        expect(visualOrder(list)).toBe('Barrières,Grand fossé,Muraille,Pompe');
    });

    it('défense décroissante, puis alphabétique', () => {
        const list: HTMLUListElement = buildList(rows);
        applyBuildingListOrder(list, 'defense', ranks);
        expect(visualOrder(list)).toBe('Muraille,Barrières,Grand fossé,Pompe');
    });

    it('ordre de l\'arbre, chantiers inconnus en fin', () => {
        const list: HTMLUListElement = buildList([...rows, { name: 'Inconnu' }]);
        applyBuildingListOrder(list, 'tree', ranks);
        expect(visualOrder(list)).toBe('Pompe,Muraille,Barrières,Grand fossé,Inconnu');
    });

    it('natif : retire l\'ordre posé', () => {
        const list: HTMLUListElement = buildList(rows);
        applyBuildingListOrder(list, 'alpha', ranks);
        applyBuildingListOrder(list, 'native', ranks);
        expect(visualOrder(list)).toBe('Muraille,Pompe,Barrières,Grand fossé');
        expect(list.querySelector('li')!.getAttribute('style') ?? '').toBe('');
    });
});
