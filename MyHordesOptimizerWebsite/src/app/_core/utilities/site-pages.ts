/** Identifiant d'une page (ou d'une rubrique) du site. */
export type SitePageId =
    | 'town' | 'townReturn' | 'townMap' | 'townBank' | 'townCitizens' | 'townWishlist' | 'townStats' | 'townExpeditions'
    | 'townBuildings' | 'townNightwatch' | 'townCampings' | 'townProgram' | 'townGroupCity' | 'townGroupOrganization'
    | 'tools' | 'toolsCamping' | 'toolsProbabilities' | 'toolsOverflow' | 'toolsStateManager'
    | 'directory' | 'directoryCitizens' | 'directoryTowns'
    | 'wiki' | 'wikiItems' | 'wikiRecipes' | 'wikiHeroSkills' | 'wikiRuins' | 'wikiBuildings' | 'wikiMiscellaneousInfo' | 'wikiPrivateTowns'
    | 'tutorials'
    | 'games' | 'games368Pictos' | 'gamesMinesweeper'
    | 'preTowns';

/** Libellé et icône d'une page, partagés par le menu, la recherche globale et l'en-tête de la page. */
export interface SitePage {
    readonly label: string;
    /** Chemin relatif à `HORDES_IMG_REPO` ; non défini = aucune icône affichée. */
    readonly icon: string | undefined;
}

/**
 * Libellé et icône d'une page du site.
 *
 * Les libellés sont construits à l'appel, jamais au chargement du module : `main.ts` importe l'application avant de
 * charger les traductions, une constante resterait en français.
 * @param {SitePageId} id Page voulue.
 * @returns {SitePage} Libellé traduit et icône de la page.
 */
export function sitePage(id: SitePageId): SitePage {
    return sitePages()[id];
}

/**
 * Registre des pages du site.
 * @returns {Record<SitePageId, SitePage>} Toutes les pages, par identifiant.
 */
function sitePages(): Record<SitePageId, SitePage> {
    return {
        town: { label: $localize`Ma ville`, icon: 'towntypes/remote.gif' },
        townReturn: { label: $localize`Revenir à ma ville`, icon: 'emotes/arrowleft.gif' },
        townMap: { label: $localize`Carte`, icon: 'icons/item_map.gif' },
        townBank: { label: $localize`Banque`, icon: 'item/item_safe.gif' },
        townCitizens: { label: $localize`Citoyens`, icon: 'icons/small_human.gif' },
        townWishlist: { label: $localize`Liste de courses`, icon: 'item/item_cart.gif' },
        townStats: { label: $localize`Statistiques`, icon: 'item/item_lens.gif' },
        townExpeditions: { label: $localize`Expéditions`, icon: 'emotes/explo.gif' },
        townBuildings: { label: $localize`Chantiers`, icon: 'emotes/build.gif' },
        townNightwatch: { label: $localize`Veilles`, icon: 'emotes/watch.gif' },
        townCampings: { label: $localize`Campings`, icon: 'emotes/camp.gif' },
        townProgram: { label: $localize`Mon programme`, icon: 'icons/planner.gif' },
        townGroupCity: { label: $localize`Ville`, icon: undefined },
        townGroupOrganization: { label: $localize`Organisation`, icon: undefined },
        tools: { label: $localize`Outils`, icon: 'item/item_wrench.gif' },
        toolsCamping: { label: $localize`Camping`, icon: 'emotes/camp.gif' },
        toolsProbabilities: { label: $localize`Chances de survie`, icon: 'forum/dice100.png' },
        toolsOverflow: { label: $localize`Simulateur de débordement`, icon: 'emotes/def.gif' },
        toolsStateManager: { label: $localize`Gestionnaire d'état`, icon: 'status/status_tired.gif' },
        directory: { label: $localize`Annuaire`, icon: 'icons/small_archive.gif' },
        directoryCitizens: { label: $localize`Citoyens`, icon: 'emotes/human.gif' },
        directoryTowns: { label: $localize`Villes`, icon: 'icons/small_world.gif' },
        wiki: { label: $localize`Wiki`, icon: 'item/item_rp_book.gif' },
        wikiItems: { label: $localize`Objets`, icon: 'emotes/bag.gif' },
        wikiRecipes: { label: $localize`Recettes`, icon: 'emotes/refine.gif' },
        wikiHeroSkills: { label: $localize`Pouvoirs`, icon: 'emotes/hero.gif' },
        // « Bâtiments » désigne les bâtiments d'EXTÉRIEUR (les ruines) ; les constructions en ville portent leur nom
        // du jeu, « Chantiers », pour que les deux pages ne soient pas homonymes.
        wikiRuins: { label: $localize`Bâtiments`, icon: 'emotes/ruin.gif' },
        wikiBuildings: { label: $localize`Chantiers`, icon: 'emotes/build.gif' },
        wikiMiscellaneousInfo: { label: $localize`Informations diverses`, icon: 'item/item_rp_sheets.gif' },
        wikiPrivateTowns: { label: $localize`Villes privées`, icon: 'item/item_chair.gif' },
        tutorials: { label: $localize`Tutoriels`, icon: 'item/item_rp_scroll.gif' },
        games: { label: $localize`Mini-Jeux`, icon: 'item/item_game_box.gif' },
        games368Pictos: { label: $localize`368 Pictos`, icon: 'pictos/r_cdhwin.gif' },
        gamesMinesweeper: { label: $localize`Démineur`, icon: 'emotes/death.gif' },
        preTowns: { label: $localize`Mes pré-villes`, icon: 'towntypes/custom.gif' }
    };
}
