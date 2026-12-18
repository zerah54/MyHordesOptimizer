import { afterEach, describe, expect, it, vi } from 'vitest';

import { mho_display_map_id, mho_header_space_id } from '../config/constants';
import { state } from '../state';
import { mho_header_inner_class } from './header-space';
import { createDisplayMapButton } from './map';

vi.mock('./window', () => ({ createMapWindow: vi.fn() }));

describe('createDisplayMapButton', () => {
    afterEach(() => {
        document.body.innerHTML = '';
    });

    it('affiche l\'icône de la carte du site sur le bouton', () => {
        state.mho_parameters = { display_map: true };
        document.body.innerHTML = `<div id="${mho_header_space_id}"><div class="${mho_header_inner_class}"></div></div>`;

        createDisplayMapButton();

        const src: string = document.querySelector(`#${mho_display_map_id} img`).getAttribute('src');
        expect(src.endsWith('icons/item_map.gif')).toBe(true);
    });
});
