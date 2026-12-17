import { sitePage, SitePageId } from './site-pages';

describe('sitePage', (): void => {
    it('donne le libellé d\'une page du site', (): void => {
        expect(sitePage('townBank').label).toBe('Banque');
        expect(sitePage('toolsOverflow').label).toBe('Simulateur de débordement');
    });

    it('distingue les bâtiments d\'extérieur des chantiers dans le wiki', (): void => {
        expect(sitePage('wikiRuins').label).toBe('Bâtiments');
        expect(sitePage('wikiBuildings').label).toBe('Chantiers');
    });

    it('donne l\'icône du jeu de chaque page', (): void => {
        const expected: Record<string, string | undefined> = {
            town: 'towntypes/remote.gif', townReturn: 'emotes/arrowleft.gif', townMap: 'icons/item_map.gif',
            townBank: 'item/item_safe.gif', townCitizens: 'icons/small_human.gif', townStats: 'item/item_lens.gif',
            townWishlist: 'item/item_cart.gif', townExpeditions: 'emotes/explo.gif', townBuildings: 'emotes/build.gif',
            townNightwatch: 'emotes/watch.gif', townCampings: 'emotes/camp.gif', townProgram: 'icons/planner.gif',
            townGroupCity: undefined, townGroupOrganization: undefined,
            tools: 'item/item_wrench.gif', toolsCamping: 'emotes/camp.gif', toolsProbabilities: 'forum/dice100.png',
            toolsOverflow: 'emotes/def.gif', toolsStateManager: 'status/status_tired.gif',
            directory: 'icons/small_archive.gif', directoryCitizens: 'emotes/human.gif', directoryTowns: 'icons/small_world.gif',
            wiki: 'item/item_rp_book.gif', wikiItems: 'emotes/bag.gif', wikiRecipes: 'emotes/refine.gif',
            wikiHeroSkills: 'emotes/hero.gif', wikiRuins: 'emotes/ruin.gif', wikiBuildings: 'emotes/build.gif',
            wikiMiscellaneousInfo: 'item/item_rp_sheets.gif', wikiPrivateTowns: 'item/item_chair.gif',
            tutorials: 'item/item_rp_scroll.gif', games: 'item/item_game_box.gif', games368Pictos: 'pictos/r_cdhwin.gif',
            gamesMinesweeper: 'emotes/death.gif', preTowns: 'towntypes/custom.gif'
        };
        const actual: Record<string, string | undefined> = Object.fromEntries(
            Object.keys(expected).map((id: string): [string, string | undefined] => [id, sitePage(id as SitePageId).icon]));
        expect(actual).toEqual(expected);
    });

    it('nomme les intertitres de « Ma ville »', (): void => {
        expect(sitePage('townGroupCity').label).toBe('Ville');
        expect(sitePage('townGroupOrganization').label).toBe('Organisation');
    });
});
