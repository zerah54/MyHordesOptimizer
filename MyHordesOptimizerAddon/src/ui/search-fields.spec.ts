import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mho_hidden_class, mho_search_building_field_id, mho_search_dump_field_id } from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ApiMhUser } from '../types';
import { getI18N } from '../utils/i18n';
import { pageIsDump } from '../utils/page';
import { displayMinApOnBuildings, displaySearchFieldOnBuildings, displaySearchFieldOnDump, displaySearchFields, hideCompletedBuildings } from './search-fields';

/** `texts.ts` appelle `getScriptInfo()` au chargement du module (cf. camping-predict.spec.ts) */
vi.mock('../utils/version', () => ({
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getOrigin: (): string => 'script',
    isScript: (): boolean => true
}));

vi.mock('../utils/page', () => ({
    pageIsConstructions: (): boolean => true,
    pageIsCitizens: (): boolean => false,
    pageIsDump: vi.fn((): boolean => false),
    pageIsMsgReceived: (): boolean => false,
    pageIsOmniscience: (): boolean => false,
    pageIsTrap: (): boolean => false,
    trapItemsTableElement: (): null => null
}));

/** Éléments déjà rendus : l'attente répond tout de suite */
vi.mock('../utils/dom-wait', () => ({
    waitForElement: (_key: string, selector: string, callback: (element: Element) => void): void => {
        const element: Element | null = document.querySelector(selector);
        if (element) callback(element);
    },
    cancelWaitForElement: (): void => undefined
}));

describe('recherche de chantiers', () => {
    const row = (name: string): HTMLElement => {
        const building_name: HTMLElement = Array.from(document.querySelectorAll<HTMLElement>('.building_name'))
            .find((element: HTMLElement) => element.textContent === name) as HTMLElement;
        return building_name.parentElement as HTMLElement;
    };
    const isDisplayed = (element: HTMLElement): boolean => !['hidden', mho_hidden_class, 'mho-search-hidden']
        .some((class_name: string) => element.classList.contains(class_name));
    const search = (value: string): void => {
        const input: HTMLInputElement = document.querySelector(`#${mho_search_building_field_id} input`) as HTMLInputElement;
        input.value = value;
        /** `input` couvre aussi le collage à la souris et la saisie automatique, que `keyup` ratait */
        input.dispatchEvent(new Event('input'));
    };

    beforeEach(() => {
        document.body.innerHTML = '<div><ul class="buildings-tabs"></ul></div>'
            + '<div class="buildings">'
            + '<div class="building complete"><span class="building_name">Atelier</span></div>'
            + '<div class="building complete"><span class="building_name">Pompe</span><span class="to_repair"></span></div>'
            + '<div class="building"><span class="building_name">Muraille</span></div>'
            + '</div>';
        /** jsdom n'implémente pas `innerText` */
        document.querySelectorAll<HTMLElement>('.building_name').forEach((element: HTMLElement) => {
            element.innerText = element.textContent ?? '';
        });
        state.mho_parameters = { display_search_fields: true, display_search_field_buildings: true, hide_completed_buildings_field: true };
        hideCompletedBuildings();
        displaySearchFieldOnBuildings();
    });

    it('garde visible un chantier terminé à réparer qui correspond à la recherche', () => {
        search('pompe');

        expect(isDisplayed(row('Pompe'))).toBe(true);
        expect(isDisplayed(row('Muraille'))).toBe(false);
        expect(isDisplayed(row('Atelier'))).toBe(false);
        expect(isDisplayed(document.querySelector('.buildings') as HTMLElement)).toBe(true);
    });

    it('un rejeu du masquage des chantiers terminés ne lève pas le filtre en cours', () => {
        search('pompe');
        hideCompletedBuildings();

        expect(isDisplayed(row('Muraille'))).toBe(false);
        expect(isDisplayed(row('Pompe'))).toBe(true);
    });

    it('masque la catégorie quand aucune ligne ne reste affichée', () => {
        search('atelier');

        expect(isDisplayed(document.querySelector('.buildings') as HTMLElement)).toBe(false);
    });

    it('option parente décochée : retire le champ et réaffiche ce que le filtre masquait', () => {
        search('pompe');
        state.mho_parameters = { display_search_fields: false, display_search_field_buildings: true, hide_completed_buildings_field: true };

        displaySearchFields();

        expect(document.getElementById(mho_search_building_field_id)).toBeNull();
        expect(isDisplayed(row('Muraille'))).toBe(true);
        expect(isDisplayed(row('Atelier'))).toBe(true);
    });
});

describe('recherche de la décharge', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div class="town-main-content"><div class="row-table"></div></div>';
        vi.mocked(pageIsDump).mockReturnValue(true);
        state.mho_parameters = { display_search_fields: true, display_search_field_dump: true };
        displaySearchFieldOnDump();
    });

    it('décochée, ne retire que son champ, pas le contenu de la page', () => {
        expect(document.getElementById(mho_search_dump_field_id)).not.toBeNull();
        state.mho_parameters = { display_search_fields: true, display_search_field_dump: false };

        displaySearchFieldOnDump();

        expect(document.getElementById(mho_search_dump_field_id)).toBeNull();
        expect(document.querySelector('.town-main-content .row-table')).not.toBeNull();
        vi.mocked(pageIsDump).mockReturnValue(false);
    });
});

describe('PA manquants sur les chantiers endommagés', () => {
    /** Laisse passer le recalcul groupé par image */
    const nextFrame = (): Promise<void> => new Promise<void>((resolve: () => void): void => {
        requestAnimationFrame((): void => resolve());
    });
    const missingApText = (): string | null | undefined => document.querySelector('.mho-missing-ap')?.textContent;

    beforeEach(() => {
        document.body.innerHTML = '<div id="tooltip_container">'
            + '<div id="tooltip-other" class="tooltip" style="display: block">99/99</div>'
            + '<div id="tooltip-fireworks" class="tooltip help"><div><em>État</em>&nbsp;<span class="status">10/50</span></div>'
            + '<span>Chaque <div class="ap"></div> répare 5 PV</span></div>'
            + '</div>'
            + '<div class="building complete"><img class="building_icon" src="/build/images/building/small_fireworks.abc123.gif">'
            + '<div class="building_resources to_repair" aria-describedby="tooltip-fireworks"><div class="ap-bar"></div><div class="build-req"></div></div>'
            + '</div>';
        state.mho_parameters = { display_missing_ap_for_buildings_to_be_safe: true };
        state.mh_user = { townDetails: { townType: 'rne' } } as ApiMhUser;
    });

    it('lit la bulle du chantier dès l\'affichage, sans survol, et pas une autre bulle visible', () => {
        displayMinApOnBuildings();

        /** Feux d'artifice : 20 PV perdus chaque nuit, seuil 21 PV, 11 PV manquants à 5 PV par PA */
        expect(missingApText()).toBe(getI18N(texts.missing_ap_explanation).replace('%VAR%', '3'));
        expect(document.querySelector('.mho-safe-ap')).not.toBeNull();
    });

    it('suit la mise à jour de la bulle et retire le repère une fois le seuil atteint', async () => {
        displayMinApOnBuildings();
        expect(document.querySelector('.mho-missing-ap')).not.toBeNull();
        (document.querySelector('#tooltip-fireworks .status')?.firstChild as Text).data = '25/50';
        await nextFrame();
        await nextFrame();

        expect(document.querySelector('.mho-missing-ap')).toBeNull();
        expect(document.querySelector('.mho-safe-ap')).toBeNull();
    });
});
