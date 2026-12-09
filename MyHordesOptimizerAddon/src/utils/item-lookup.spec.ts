import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../state';
import { countInventoryObjects, getItemFromImg, readFloorObjects, resolveInventoryObjects } from './item-lookup';

const known_item = { id: 42, img: 'item/known.png', label: { fr: 'Objet connu' } } as any;

beforeEach(() => {
    state.items = [known_item];
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('getItemFromImg', () => {
    it('journalise le chemin d\'image quand aucun objet du référentiel ne correspond', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        const result = getItemFromImg('https://cdn.example/build/images/item/unknown.abc123.png');

        expect(result).toBeUndefined();
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0].join(' ')).toContain('item/unknown.png');
    });

    it('ne journalise rien quand l\'objet est résolu', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        const result = getItemFromImg('https://cdn.example/build/images/item/known.abc123.png');

        expect(result).toBe(known_item);
        expect(warnSpy).not.toHaveBeenCalled();
    });

    it('ne journalise rien tant que le référentiel local n\'est pas chargé', () => {
        state.items = undefined;
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        const result = getItemFromImg('https://cdn.example/build/images/item/unknown.abc123.png');

        expect(result).toBeUndefined();
        expect(warnSpy).not.toHaveBeenCalled();
    });
});

describe('resolveInventoryObjects', () => {
    function itemElement(src: string, broken = false): HTMLLIElement {
        const li = document.createElement('li');
        if (broken) li.classList.add('broken');
        const img = document.createElement('img');
        img.src = src;
        li.appendChild(img);
        return li;
    }

    it('écarte les éléments dont l\'icône est absente du référentiel, en gardant les autres', () => {
        const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const elements = [
            itemElement('https://cdn.example/build/images/item/known.abc123.png', true),
            itemElement('https://cdn.example/build/images/item/unknown.abc123.png')
        ];

        const result = resolveInventoryObjects(elements);

        expect(result).toEqual([{ id: 42, isBroken: true }]);
        expect(warnSpy).toHaveBeenCalledTimes(1);
    });
});

describe('countInventoryObjects', () => {
    it('regroupe les objets identiques selon leur identifiant et leur état cassé', () => {
        const result = countInventoryObjects([
            { id: 42, isBroken: false },
            { id: 42, isBroken: true },
            { id: 42, isBroken: false },
            { id: 7, isBroken: false }
        ]);

        expect(result).toEqual([
            { id: 42, isBroken: false, count: 2 },
            { id: 42, isBroken: true, count: 1 },
            { id: 7, isBroken: false, count: 1 }
        ]);
    });

    it('rend une liste vide pour un sol vide', () => {
        expect(countInventoryObjects([])).toEqual([]);
    });
});

describe('readFloorObjects', () => {
    function floor(...srcs: string[]): HTMLElement {
        const ul = document.createElement('ul');
        ul.className = 'inventory desert';
        for (const src of srcs) {
            const li = document.createElement('li');
            li.className = 'item';
            const img = document.createElement('img');
            img.src = src;
            li.appendChild(img);
            ul.appendChild(li);
        }
        return ul;
    }

    it('compte les objets du sol quand tous sont reconnus', () => {
        const result = readFloorObjects(floor('https://cdn.example/build/images/item/known.abc123.png', 'https://cdn.example/build/images/item/known.abc123.png'));

        expect(result).toEqual([{ id: 42, isBroken: false, count: 2 }]);
    });

    it('renvoie un sol vide connu quand l\'inventaire est vide', () => {
        expect(readFloorObjects(floor())).toEqual([]);
    });

    it('ne renvoie rien si un objet du sol n\'est pas reconnu, pour ne pas dater un sol incomplet', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);

        const result = readFloorObjects(floor('https://cdn.example/build/images/item/known.abc123.png', 'https://cdn.example/build/images/item/unknown.abc123.png'));

        expect(result).toBeUndefined();
    });

    it('ne renvoie rien si l\'inventaire du sol est absent de la page', () => {
        expect(readFloorObjects(null)).toBeUndefined();
    });
});
