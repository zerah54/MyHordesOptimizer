import { describe, expect, it } from 'vitest';

import type { MhoRecipe } from '../types';
import { buildRecipesList } from './recipes';

/** Recette minimale du type donné. */
function recipe(typeId: string): MhoRecipe {
    return { type: { id: typeId, label: { fr: typeId, en: typeId, de: typeId, es: typeId } }, components: [], result: [] };
}

describe('buildRecipesList', () => {
    it('range les recettes de chaque section dans leur propre tableau, une par ligne', () => {
        const list: HTMLElement = buildRecipesList([recipe('A'), recipe('A'), recipe('B')]);
        const tables: NodeListOf<HTMLTableElement> = list.querySelectorAll(':scope > table.recipes');
        expect(tables.length).toBe(2);
        expect(tables[0].querySelectorAll('tr.recipe').length).toBe(2);
        expect(tables[1].querySelectorAll('tr.recipe').length).toBe(1);
        expect(tables[0].previousElementSibling?.classList.contains('mho-header')).toBe(true);
    });
});
