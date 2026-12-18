import { describe, expect, it } from 'vitest';

import { tabs_list } from './tabs';

/** Icône d'un onglet, relative au dépôt d'images du jeu. */
function iconOf(group: 'wiki' | 'tools', id: string): string {
    return tabs_list[group].find((tab) => tab.id === id).icon.split('/').slice(-2).join('/');
}

describe('tabs_list', () => {
    it('reprend les icônes du site pour les mêmes pages', () => {
        expect(iconOf('wiki', 'items')).toBe('emotes/bag.gif');
        expect(iconOf('wiki', 'recipes')).toBe('emotes/refine.gif');
        expect(iconOf('wiki', 'ruins')).toBe('emotes/ruin.gif');
        expect(iconOf('tools', 'bank')).toBe('item/item_safe.gif');
        expect(iconOf('tools', 'camping')).toBe('emotes/camp.gif');
    });
});
