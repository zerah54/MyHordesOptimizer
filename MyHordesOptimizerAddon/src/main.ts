import { getApiKey } from './api/api-key';
import { getParameters } from './api/parameters';
import { authenticateOnScriptLoad, getToken } from './api/token';
import { bootstrap } from './config/bootstrap';
import {
    big_broth_hordes_url,
    fata_morgana_url,
    gest_hordes_old_url,
    gest_hordes_url,
    gm_bbh_updated_key,
    gm_fata_updated_key,
    gm_gh_updated_key,
    gm_mho_updated_key,
    mho_copy_map_id,
    mho_version_key
} from './config/constants';
import { createCopyButton } from './external/copy-button';
import { state } from './state';
import { createOptimizerBtn } from './ui/btn';
import { createMhoHeaderSpace } from './ui/header-space';
import { createStyles } from './ui/styles';
import { waitForElement } from './utils/dom-wait';
import { isDoubleInstall } from './utils/double-install-guard';
import { initOptionsWithLoginNeeded, initOptionsWithoutLoginNeeded } from './utils/fetch';
import { clickIfPresent, getTownClockSignature, isMhoWebsite, shouldRefreshMe } from './utils/page';
import { getStorageItem, onStorageItemChange, setStorageItem } from './utils/storage';
import { notifyJustUpdated } from './utils/update-notifications';
import { isNewVersion, toggleNewChangelog } from './utils/version';

///////////////////////////
//     MAIN FUNCTION     //
///////////////////////////
(async function () {
    /**
     * Détection en tout premier, avant tout accès réseau ou au stockage : si une autre
     * instance (script ou extension) est déjà active sur la page, celle-ci n'a rien
     * d'autre à faire que d'afficher son bandeau d'avertissement.
     */
    if (isDoubleInstall()) return;

    // Les URLs d'environnement et les paramètres persistés doivent être chargés
    // avant toute initialisation : la suite les lit de manière synchrone
    await bootstrap();

    const is_mho_website: boolean = isMhoWebsite(document.URL, state.website);

    if (document.URL.startsWith(big_broth_hordes_url) || document.URL.startsWith(gest_hordes_url) || document.URL.startsWith(gest_hordes_old_url) || document.URL.startsWith(fata_morgana_url) || is_mho_website) {
        let current_key;
        let map_block_id;
        let ruin_block_id;
        let block_copy_map_button;
        let block_copy_ruin_button;
        let source;

        if (document.URL.startsWith(big_broth_hordes_url)) {
            current_key = gm_bbh_updated_key;
            map_block_id = 'carte';
            ruin_block_id = 'plan';
            block_copy_map_button = 'ul_infos_1';
            block_copy_ruin_button = 'cl1';
            source = 'bbh';
        } else if (document.URL.startsWith(gest_hordes_url) || document.URL.startsWith(gest_hordes_old_url)) {
            current_key = gm_gh_updated_key;
            map_block_id = 'zoneCarte';
            ruin_block_id = 'carteRuine';
            block_copy_map_button = 'zoneInfoVilleAutre';
            block_copy_ruin_button = 'menuRuine';
            source = 'gh';
        } else if (document.URL.startsWith(fata_morgana_url)) {
            current_key = gm_fata_updated_key;
            map_block_id = 'map';
            ruin_block_id = 'ruinmap';
            block_copy_map_button = 'modeBar';
            block_copy_ruin_button = 'modeBar';
            source = 'fm';
        } else if (is_mho_website) {
            current_key = gm_mho_updated_key;
            source = 'mho';
        }

        /**
         * La page vient d'être chargée, elle affiche donc déjà les données à jour : un drapeau posé
         * avant son chargement la rechargerait sinon au premier retour sur l'onglet, sans raison et
         * en perdant une éventuelle saisie en cours.
         */
        setStorageItem(current_key, false);

        /**
         * Recharge la page si elle a été mise à jour depuis MyHordes et qu'elle est visible.
         * @param {unknown} updated    La valeur du drapeau de mise à jour
         */
        const refreshIfUpdated = (updated: unknown): void => {
            if (!updated || document.hidden) return;
            setStorageItem(current_key, false);
            if (current_key === gm_bbh_updated_key && state.mho_parameters.refresh_bbh_after_update) {
                location.reload();
            } else if (current_key === gm_gh_updated_key && state.mho_parameters.refresh_gh_after_update) {
                if (!clickIfPresent('#zoneRefresh')) location.reload();
            } else if (current_key === gm_fata_updated_key && state.mho_parameters.refresh_fm_after_update) {
                if (!clickIfPresent('#topbar-refresh-btn')) location.reload();
            } else if (current_key === gm_mho_updated_key && state.mho_parameters.refresh_mho_after_update) {
                location.reload();
            }
        };

        // Page visible (autre fenêtre, autre écran) : rechargée dès la mise à jour ; page cachée : au retour dessus
        onStorageItemChange(current_key, refreshIfUpdated);
        document.addEventListener('visibilitychange', function () {
            getStorageItem(current_key).then(refreshIfUpdated);
        });

        /**
         * Bouton « copier la carte » sur les sites externes. Ces sites n'émettent pas les
         * évènements de navigation du jeu : on attend l'apparition du bloc carte ou ruine.
         *
         * L'option `display_map` ne peut pas changer pendant la vie de la page : l'interface
         * de réglages n'est montée que sur le jeu, pas ici. Rien à faire donc si elle est
         * décochée, et pas besoin de surveiller un décochage.
         *
         * L'ancienne version sondait toutes les secondes et ne s'arrêtait jamais tant que le
         * bloc n'apparaissait pas — en particulier sur le site MHO où les identifiants de bloc
         * sont indéfinis, donc introuvables à chaque tick, indéfiniment.
         */
        if (state.mho_parameters.display_map) {
            const block_selector: string = [ruin_block_id, map_block_id]
                .filter((block_id) => !!block_id)
                .map((block_id) => `#${block_id}`)
                .join(', ');

            if (block_selector) {
                waitForElement('external-copy-map-button', block_selector, () => {
                    if (document.getElementById(mho_copy_map_id)) return;

                    /** La ruine prime sur la carte quand les deux sont présents */
                    if (ruin_block_id && document.getElementById(ruin_block_id)) {
                        createCopyButton(source, 'ruin', ruin_block_id, block_copy_ruin_button);
                    } else if (map_block_id && document.getElementById(map_block_id)) {
                        createCopyButton(source, 'map', map_block_id, block_copy_map_button);
                    }
                }, { timeout_ms: 30000 });
            }
        }
    } else {
        /** True dès qu'un token a pu être récupéré : conditionne les fonctionnalités nécessitant d'être connecté */
        const hasToken = (): boolean => !!state.token?.token?.accessToken;

        /** Horodatage du dernier rejeu complet des initialisations, base de la limitation de fréquence */
        let last_init_at: number = 0;

        /** Rejoue les initialisations disponibles, que le backend ait répondu ou non */
        const initAvailableOptions = (): void => {
            last_init_at = Date.now();
            if (hasToken()) {
                initOptionsWithLoginNeeded();
            }
            initOptionsWithoutLoginNeeded();
        };

        /** Vérifie si la version est nouvelle ou non */
        const version: string | undefined = await getStorageItem(mho_version_key);
        toggleNewChangelog(isNewVersion(version));
        notifyJustUpdated(version);

        createStyles();
        createOptimizerBtn();
        createMhoHeaderSpace();

        /** `notifyOnSearchEnd` fait désormais partie des initialisations rejouées ci-dessous */
        initOptionsWithoutLoginNeeded();

        /**
         * Les écouteurs de navigation sont posés immédiatement, avant tout appel réseau :
         * MyHordes étant une SPA, sans eux plus rien n'est réinjecté après une navigation.
         * Ils ne doivent donc dépendre d'aucun appel backend, qui peut échouer ou ne jamais répondre.
         */
        /**
         * MyHordes émet plusieurs de ces évènements à la suite pour une même action
         * (navigation, puis rafraîchissements du journal). Comme un rejeu complet des
         * initialisations parcourt tout le document, on regroupe les évènements reçus
         * dans une même fenêtre pour n'en déclencher qu'un seul.
         */
        const init_throttle_delay: number = 250;
        /** Évènements reçus depuis le dernier rejeu, uniquement pour la trace */
        let pending_event_names: string[] = [];
        /** Rejeu déjà programmé : tout évènement supplémentaire s'y agrège au lieu d'en programmer un autre */
        let pending_init_timeout: ReturnType<typeof setTimeout> | undefined;
        /** Un rafraîchissement de token est en cours : il rejouera lui-même les initialisations à son terme */
        let token_refresh_in_progress: boolean = false;
        /**
         * Ville + jour pour lesquels les données utilisateur ont déjà été chargées.
         * Reste undefined tant qu'aucun état n'a été observé : dans ce cas la chaîne de
         * démarrage a déjà récupéré le token, il n'y a donc rien à rafraîchir.
         */
        let last_refresh_signature: string | undefined;

        /**
         * Un rafraîchissement forcé recharge objets, liste de courses, et sur le désert carte
         * et ruines : il ne doit se déclencher que si la ville ou le jour ont réellement changé.
         * `shouldRefreshMe()` seul ne suffit pas — il renvoie vrai tant que l'horloge du jeu est
         * incomplète, ce qui reboucle à chaque évènement sans qu'un appel réseau n'y remédie.
         */
        const shouldForceRefresh = (): boolean => {
            if (!state.external_app_id || !shouldRefreshMe()) return false;

            const signature: string | undefined = getTownClockSignature();
            if (last_refresh_signature === undefined) {
                /** Premier état observé : on l'enregistre sans rien recharger */
                last_refresh_signature = signature;
                return false;
            }
            if (signature === last_refresh_signature) return false;

            last_refresh_signature = signature;
            return true;
        };

        const runPendingInit = (): void => {
            pending_init_timeout = undefined;

            const event_names: string[] = pending_event_names;
            pending_event_names = [];
            console.log('MHO - handled events', event_names.join(', '));

            /**
             * Le rafraîchissement en cours recharge déjà les données utilisateur et rejouera
             * les initialisations à son terme : en relancer un second dupliquerait ces appels.
             */
            if (token_refresh_in_progress) return;

            if (shouldForceRefresh()) {
                token_refresh_in_progress = true;
                getToken(true)
                    .then(() => initAvailableOptions())
                    .catch((error: unknown) => {
                        console.error('MHO - rafraîchissement du token en échec', error);
                        initOptionsWithoutLoginNeeded();
                    })
                    .finally(() => {
                        token_refresh_in_progress = false;
                    });
            } else {
                initAvailableOptions();
            }
        };

        /** Met l'évènement en file et programme le rejeu des initialisations */
        const queueInit = (event_name: string): void => {
            pending_event_names.push(event_name);
            if (pending_init_timeout !== undefined) return;

            /** Le premier évènement d'une salve n'est pas retardé ; les suivants attendent la fin de la fenêtre */
            const elapsed: number = Date.now() - last_init_at;
            const delay: number = Math.max(0, init_throttle_delay - elapsed);
            pending_init_timeout = setTimeout(runPendingInit, delay);
        };

        /**
         * Filet de sécurité si la promesse de rendu ne se résolvait jamais : le jeu
         * garantit le déblocage à 1250 ms, on laisse une marge au-delà.
         */
        const render_wait_timeout: number = 2500;

        const handleEvent = (event_name: string) => (event: Event): void => {
            /**
             * Lors d'un déplacement dans le désert, le jeu suspend le rendu le temps de son
             * animation (`push_renderblock`) : `mh-navigation-complete` est alors émis AVANT
             * que le nouveau contenu ne soit dans le document, et le rendu réel n'arrive
             * qu'au déblocage, plus d'une seconde après. Rejouer les initialisations tout de
             * suite reviendrait à travailler sur l'ancien DOM — d'où un sac qui ne s'ouvre pas
             * et un bouton d'outils externes absent après un déplacement.
             *
             * L'évènement porte une promesse résolue APRÈS l'exécution du rendu en attente
             * (`pop_renderblock` vide la file de rendu avant de résoudre) : on l'attend.
             * Hors blocage, elle est déjà résolue et le comportement ne change pas.
             */
            const render_promise: Promise<unknown> | undefined = (event as CustomEvent)?.detail?.render;
            if (!render_promise || typeof render_promise.then !== 'function') {
                queueInit(event_name);
                return;
            }

            /** Le premier des deux déclencheurs l'emporte, jamais les deux */
            let already_queued: boolean = false;
            const queueOnce = (): void => {
                if (already_queued) return;
                already_queued = true;
                queueInit(event_name);
            };

            render_promise.then(queueOnce, queueOnce);
            setTimeout(queueOnce, render_wait_timeout);
        };

        [
            {
                target: document,
                events: [/*'mh-navigation-begin', */ 'mh-navigation-complete', 'mh-current-log-update', 'mh-current-log-refresh'/*, 'tokenExchangeCompleted', 'load', 'tooltipAppear', 'tooltipDisappear', 'pop', 'load', 'popstate', 'error', 'push', 'tab-switch', '_react', 'x-react-degenerate', 'DOMContentLoaded', 'movement-reset', 'readystatechange'*/]
            },
            {
                target: document.documentElement,
                events: [/*'sig-inventory-bag-loaded', 'sig-inventory-changed', 'sig-inventory-changed-b', 'sig-inventory-changed-headless', 'sig-log-changed', 'sig-map-changed', 'sig-web-navigation'*/]
            },
        ].forEach(({ target, events }) => {
            events.forEach((event_name) => {
                target.addEventListener(event_name, handleEvent(event_name));
            });
        });

        /** Chaîne d'appels backend, en best effort : un échec ne doit dégrader que les fonctionnalités connectées */
        try {
            await getParameters();
            await getApiKey();
            await authenticateOnScriptLoad();
        } catch (error) {
            console.error('MHO - initialisation connectée en échec', error);
        }

        setTimeout(() => initAvailableOptions());
    }
})();
