import { getToken, isTokenRequestInFlight } from '../api/token';
import { lang } from '../config/constants';
import { state } from '../state';
import { displayAntiAbuseCounter } from '../ui/anti-abuse';
import { freezeAvatarsAnimations } from '../ui/avatars';
import { automaticallyOpenBag } from '../ui/bag';
import { displayBuildingListSort } from '../ui/building-list-sort';
import { displayCampingPredict } from '../ui/camping-predict';
import { displayCellDetailsOnPage } from '../ui/cell-details';
import { displayCitizenHomesTab } from '../ui/citizen-homes-tab';
import { alertIfInactiveAndNoEscort, changeDefaultEscortOptions, preventFromLeaving } from '../ui/desert';
import { displayExpeditionRouteOnPage } from '../ui/expedition-route';
import { createExpeditionsBtn } from '../ui/expeditions';
import { addExternalLinksColumnToWelcomeTowns, addExternalLinksToProfiles, addExternalLinksToTowns } from '../ui/external-links';
import { createForeignHomeUpdateButton } from '../ui/foreign-home-update';
import {
    autoExpandForumCollapseSections,
    displayCountCharacters,
    displayForumLinkImages,
    displayForumLinkVideos,
    fillItemsMessages,
    pinForumSpoilersOnClick
} from '../ui/forum';
import { styleForumThreadTitles } from '../ui/forum-styles';
import { displayGhoulVoracityPercent } from '../ui/ghoul';
import { createHeroSkillsUpdateButtons } from '../ui/hero-skills-update';
import { displayCitizenNoteIcons, displayTownNote, displayUserGlobalNote } from '../ui/notes';
import { addCopyRegistryButton } from '../ui/registry';
import { displayMinApOnBuildings, displaySearchFields } from '../ui/search-fields';
import { sortCitizenList, sortDumpList, sortNightwatchList, sortOmniscienceList, sortTrapList } from '../ui/sort-lists';
import { createStoreNotificationsBtn } from '../ui/store-notifications';
import { displayAdvancedTooltips } from '../ui/tooltips';
import { displayTranslateTool } from '../ui/translate';
import { createUpdateExternalToolsButton } from '../ui/update-button';
import { displayEstimationsOnWatchtower } from '../ui/watchtower';
import { createWikiToolsWindow } from '../ui/window';
import { displayPriorityOnItems, displayWishlistInApp } from '../ui/wishlist';
import { displayNbDeadZombies, notifyOnSearchEnd } from '../ui/zombie-counter';
import { hasUnexpiredToken, isValidToken } from './misc';
import { getScriptInfo } from './version';

/**
 * Exécute une initialisation en isolant ses erreurs : une fonctionnalité qui
 * casse (état incomplet, DOM inattendu, backend injoignable) ne doit jamais
 * empêcher les suivantes de s'afficher.
 */
function runSafely(init: () => void): void {
    try {
        init();
    } catch (error) {
        console.error(`MHO - initialisation en échec : ${init.name || 'anonyme'}`, error);
    }
}


export function initOptionsWithLoginNeeded(): void {
    [
        displayWishlistInApp,
        displayPriorityOnItems,
        createUpdateExternalToolsButton,
        createForeignHomeUpdateButton,
        createHeroSkillsUpdateButtons,
        createExpeditionsBtn,
        displayEstimationsOnWatchtower,
        /** Se cale elle-même sur le rendu de la carte : plus besoin de la retarder */
        displayCellDetailsOnPage,
        /** Tracé et consignes de mon expédition, sous le bloc précédent (`GET expeditions/me` exige le bearer) */
        displayExpeditionRouteOnPage,
        /** Nécessitent le bearer (endpoints /Note [Authorize]), contrairement au reste des options sans connexion */
        displayTownNote,
        displayCitizenNoteIcons,
        displayUserGlobalNote
    ].forEach(runSafely);
}


export function initOptionsWithoutLoginNeeded(): void {
    [
        createWikiToolsWindow,
        preventFromLeaving,
        alertIfInactiveAndNoEscort,
        displaySearchFields,
        displayCitizenHomesTab,
        displayMinApOnBuildings,
        displayAdvancedTooltips,
        displayTranslateTool,
        displayCampingPredict,
        displayAntiAbuseCounter,
        automaticallyOpenBag,
        addCopyRegistryButton,
        changeDefaultEscortOptions,
        displayGhoulVoracityPercent,
        freezeAvatarsAnimations,
        addExternalLinksToProfiles,
        // createDisplayMapButton,
        fillItemsMessages,
        displayCountCharacters,
        autoExpandForumCollapseSections,
        pinForumSpoilersOnClick,
        displayForumLinkImages,
        displayForumLinkVideos,
        createStoreNotificationsBtn,
        addExternalLinksToTowns,
        addExternalLinksColumnToWelcomeTowns,
        sortCitizenList,
        sortOmniscienceList,
        sortNightwatchList,
        sortTrapList,
        sortDumpList,
        displayBuildingListSort,
        styleForumThreadTitles,
        // blockUsersPosts
        /** Se cale elle-même sur le rendu de la carte : plus besoin de la retarder */
        displayNbDeadZombies,
        /** Idempotente : elle reprogramme son réveil à chaque navigation, au lieu de s'auto-relancer sans fin */
        notifyOnSearchEnd
    ].forEach(runSafely);
}


/**
 * `isValidToken()` redevient faux à chaque changement de jour/ville (`shouldRefreshMe()`), pas
 * seulement à l'expiration du JWT : un cas routinier, pas un cas limite. Il faut donc attendre
 * `getToken()` avant de construire les headers, sinon `fetch()` capture un objet `headers` sans
 * `Authorization` avant que la promesse de renouvellement ne se résolve.
 *
 * `isTokenRequestInFlight()` évite un blocage circulaire : `getToken()` charge lui-même objets/
 * liste de courses/carte/ruines une fois le token reçu (`tokenReceived()`, `api/token.ts`), et ces
 * chargements passent par `fetcher()`. Si `isValidToken()` reste faux juste après ce renouvellement
 * (ville ou jour du jeton en retard sur l'horloge, cf. `shouldRefreshMe()`), un appel imbriqué qui attendrait
 * `getToken()` réattendrait la même promesse en cours — qui ne se résout qu'une fois ces
 * chargements terminés. Un appel imbriqué part donc sans Bearer plutôt que de bloquer
 * indéfiniment.
 * `fetcher_options.wait_for_token` force l'attente du jeton (routes réservées aux citoyens connectés).
 */
export async function updateFetchRequestOptions(options?: any, fetcher_options?: FetcherOptions): Promise<any> {
    if (!isValidToken() && (fetcher_options?.wait_for_token === true || !isTokenRequestInFlight())) {
        await getToken();
    }
    return updateFetchRequestOptionsWithCurrentToken(options, fetcher_options);
}


/** Le jeton du moment convient à la requête : jamais celui d'une autre ville pour une route qui dépend de la ville. */
function canSendCurrentToken(fetcher_options?: FetcherOptions): boolean {
    return fetcher_options?.town_independent === true ? hasUnexpiredToken() : isValidToken();
}


/** Ajoute le jeton du moment s'il convient, sans chercher à le renouveler. */
function updateFetchRequestOptionsWithCurrentToken(options?: any, fetcher_options?: FetcherOptions): any {
    const update: any = updateFetchRequestOptionsWithoutBearer(options);
    if (canSendCurrentToken(fetcher_options)) {
        update.headers.Authorization = `Bearer ${state.token.token.accessToken?.toString()}`;
    }
    return update;
}


export function updateFetchRequestOptionsWithoutBearer(options?: any) {
    const update = { ...options };
    update.headers = {
        ...update.headers,
        'Accept-Language': lang,
        'Mho-Origin': 'mho-addon',
        'Mho-Addon-Version': getScriptInfo().version,
    };
    return update;
}


/**
 * Délai au-delà duquel une requête sans réponse est abandonnée plutôt que laissée en attente pour
 * toujours. Sans lui, une requête qui ne répond jamais (lenteur serveur, connexion qui traîne) fige
 * indéfiniment tout code qui l'attend — y compris une boucle de polling bornée en apparence, dont le
 * plafond n'est vérifié qu'entre deux itérations, jamais à l'intérieur d'un `await` qui ne se résout
 * jamais (bouton MHO resté bloqué sur "…", signalé sur Discord le 2026-09-09).
 */
export const fetch_timeout_ms: number = 30000;

function fetchWithTimeout(url: string, options?: any): Promise<Response> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), fetch_timeout_ms);
    return fetch(url, { ...options, signal: controller.signal })
        .finally(() => clearTimeout(timeout));
}

/**
 * Options de `fetcher()`. `wait_for_token` : attend un jeton valide même si une authentification est déjà en
 * cours — réservé aux appels hors de la chaîne `tokenReceived()` (sinon elle s'attendrait elle-même), requis
 * par les routes réservées aux citoyens connectés. `town_independent` : route liée au compte et non à la ville,
 * un jeton non expiré suffit.
 */
export interface FetcherOptions {
    wait_for_token?: boolean;
    town_independent?: boolean;
}

/**
 * Envoie la requête ; sur 401 de l'API MHO, renouvelle le jeton (forcé) et rejoue une seule fois, sauf si un
 * renouvellement était déjà en cours à l'envoi (`tokenReceived()` s'attendrait lui-même).
 */
export async function fetcher(url: string, options?: any, fetcher_options?: FetcherOptions): Promise<Response> {
    const renewal_in_flight: boolean = isTokenRequestInFlight();
    const response: Response = await fetchWithTimeout(url, await updateFetchRequestOptions(options, fetcher_options));
    if (response.status !== 401 || renewal_in_flight || !url.startsWith(state.api_url)) {
        return response;
    }
    await getToken(true);
    if (!canSendCurrentToken(fetcher_options)) {
        return response;
    }
    return fetchWithTimeout(url, updateFetchRequestOptionsWithCurrentToken(options, fetcher_options));
}


export function fetcherWithoutBearer(url: string, options?: any) {
    return fetchWithTimeout(url, updateFetchRequestOptionsWithoutBearer(options));
}

/**
 * Copie un texte
 * @param {string} le texte à copier
 */
