import type { ExternalToolsUpdateJobState, ExternalToolUpdateError, ExternalToolUpdateState } from '../api/update';
import { updateExternalTools } from '../api/update';
import {
    gm_bbh_updated_key,
    gm_fata_updated_key,
    gm_gh_updated_key,
    gm_mho_updated_key,
    mh_optimizer_icon,
    mh_optimizer_icon_16x16,
    mh_update_external_tools_id,
    mho_warn_missing_logs_id,
    repo_img_hordes_url,
    repo_img_url
} from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { I18nLabel } from '../types';
import { cancelWaitForElement, waitForElement } from '../utils/dom-wait';
import { getI18N } from '../utils/i18n';
import { pageIsAmelio, pageIsDoors, pageIsHouse } from '../utils/page';
import { isShaman } from '../utils/soul-areas';
import { setStorageItem } from '../utils/storage';
import { isDayDigLogComplete } from '../utils/successful-digs-page';
import { getScriptInfo } from '../utils/version';
import { createHelpButton } from './params';

/** Clé d'attente : une seule attente en vol, quel que soit le nombre de rejeux */
const wait_key_anchor: string = 'update-button:anchor';

/**
 * Le registre de la case affiche « Afficher toutes les entrées » dès son montage, avant d'avoir
 * chargé, puis le retire (chargement complet, clic) sans évènement du jeu : on l'observe.
 */
let beyond_log_observer: MutationObserver | undefined;

/**
 * Zones d'ancrage possibles du bouton. Toutes sont rendues par le jeu APRÈS
 * `mh-navigation-complete` : on attend leur apparition au lieu d'enchaîner des essais.
 */
const anchor_selector: string = '#zone-marker, hordes-inventory, #upgrade_home_level, #door_opener, #door_exit';

export function createUpdateExternalToolsButton() {
    const tools_to_update = {
        isBigBrothHordes: /* mho_parameters && !is_mh_beta ? mho_parameters.update_bbh : */ false,
        isFataMorgana: state.mho_parameters ? state.mho_parameters.update_fata : false,
        isGestHordes: state.mho_parameters ? state.mho_parameters.update_gh : false,
        isMyHordesOptimizer: state.mho_parameters ? state.mho_parameters.update_mho : false,
        isZenHordes: state.mho_parameters ? state.mho_parameters.update_zen : false
    };

    const nb_tools_to_update = Object.keys(tools_to_update).map((key) => tools_to_update[key]).filter((tool) => tool).length;

    beyond_log_observer?.disconnect();
    beyond_log_observer = undefined;

    const zone_marker = document.querySelector('#zone-marker');
    const compact_actions_zone = document.querySelector('.actions-box .mdg');

    const update_external_tools_btn = document.getElementById(mh_update_external_tools_id);
    const external_display_zone = zone_marker ? (window.innerWidth < 480 && compact_actions_zone ? compact_actions_zone : zone_marker) : undefined;
    const chest = document.querySelector('hordes-inventory');
    const amelios = document.querySelector('#upgrade_home_level')?.parentElement?.parentElement;
    const map_actions = document.querySelector('#door_opener')?.parentElement ?? document.querySelector('#door_exit')?.parentElement;

    /**
     * L'avertissement « journal incomplet » est traité à part : au tour où le bouton
     * vient d'être créé, la variable locale lue plus haut vaut encore null. On relit
     * donc le bouton dans le DOM, ce qui évite le tour de rattrapage d'origine.
     */
    const handleMissingLogsWarning = (): void => {
        const btn: HTMLElement | null = document.getElementById(mh_update_external_tools_id);
        let warn_missing_logs = document.getElementById(mho_warn_missing_logs_id);
        // Pas de registre sur la case de la ville
        const beyond_log: Element | null = document.querySelector('#beyond-log');
        const day_log_incomplete: boolean = !!beyond_log && !isDayDigLogComplete(beyond_log);

        if (!warn_missing_logs && day_log_incomplete && external_display_zone && btn && state.mho_parameters.update_mho_digs) {
            if (window.innerWidth < 480 && compact_actions_zone) {
                const external_tools_btn_tooltip = document.querySelector('#external-tools-btn-tooltip');
                if (!external_tools_btn_tooltip) return;
                warn_missing_logs = document.createElement('div');
                warn_missing_logs.id = mho_warn_missing_logs_id;
                warn_missing_logs.classList.add('note', 'note-important');
                warn_missing_logs.style.fontSize = '10px';
                warn_missing_logs.innerHTML = getI18N(texts.warn_missing_logs_title) + '<br /><br />' + getI18N(texts.warn_missing_logs_help);

                external_tools_btn_tooltip.appendChild(warn_missing_logs);
            } else {
                warn_missing_logs = document.createElement('div');
                warn_missing_logs.id = mho_warn_missing_logs_id;
                warn_missing_logs.classList.add('note', 'note-important');
                warn_missing_logs.innerText = getI18N(texts.warn_missing_logs_title);
                const warn_help = createHelpButton(getI18N(texts.warn_missing_logs_help));
                warn_missing_logs.appendChild(warn_help);

                btn.parentElement.appendChild(warn_missing_logs);
            }
        } else if (warn_missing_logs && (!day_log_incomplete || !state.mho_parameters.update_mho_digs)) {
            warn_missing_logs.remove();
        }
    };

    if (nb_tools_to_update <= 0 || !state.external_app_id) {
        cancelWaitForElement(wait_key_anchor);
        if (update_external_tools_btn) {
            update_external_tools_btn.parentElement.remove();
        }
    } else {
        if (external_display_zone || (chest && pageIsHouse()) || (amelios && pageIsAmelio()) || (map_actions && pageIsDoors() && state.mho_parameters.update_mho && state.mho_parameters.update_mho_souls && isShaman(state.mh_user?.jobDetails?.uid, document))) {
            if (!update_external_tools_btn) {
                if (window.innerWidth < 480 && compact_actions_zone) {
                    const el = external_display_zone ?? chest?.parentElement ?? amelios ?? map_actions;
                    const updater_bloc = createSmallUpdateExternalToolsButton(update_external_tools_btn);
                    if (amelios) {
                        el.parentElement.insertBefore(updater_bloc, el.nextElementSibling);
                    } else {
                        el.appendChild(updater_bloc);
                    }
                } else {
                    const el = external_display_zone?.parentElement.parentElement.parentElement ?? chest?.parentElement ?? amelios ?? map_actions;
                    const updater_bloc = createLargeUpdateExternalToolsButton(update_external_tools_btn);
                    if (amelios) {
                        el.parentElement.insertBefore(updater_bloc, el.nextElementSibling);
                    } else {
                        el.appendChild(updater_bloc);
                    }
                }
            }

            cancelWaitForElement(wait_key_anchor);
            handleMissingLogsWarning();

            const beyond_log: Element | null = document.querySelector('#beyond-log');
            if (beyond_log && state.mho_parameters.update_mho_digs) {
                beyond_log_observer = new MutationObserver((): void => handleMissingLogsWarning());
                beyond_log_observer.observe(beyond_log, { childList: true, subtree: true });
            }
        } else if (update_external_tools_btn && (!(external_display_zone && pageIsHouse()) || !(amelios && pageIsAmelio()))) {
            cancelWaitForElement(wait_key_anchor);
            update_external_tools_btn.parentElement.remove();
        } else if (!update_external_tools_btn && !document.querySelector(anchor_selector)) {
            /**
             * Aucune zone d'ancrage n'est encore rendue : on se met en attente de la
             * première qui apparaîtra. La branche de repli d'origine exigeait
             * `external_display_zone`, dont l'absence est justement la condition pour
             * l'atteindre : elle était morte, et le bouton n'apparaissait donc qu'au
             * rejeu suivant, déclenché par une action de l'utilisateur.
             *
             * L'attente n'est posée que si aucune ancre n'est présente : le sélecteur
             * couvre plus de cas que les conditions de placement ci-dessus, et un
             * rappel immédiat sur une ancre déjà là bouclerait indéfiniment.
             */
            waitForElement(wait_key_anchor, anchor_selector, () => createUpdateExternalToolsButton());
        }
    }
}


interface ToolDisplay {
    id: string;
    /** Nom propre : jamais traduit */
    name: string;
    icon: string;
    storage_key?: string;
}

const external_tools: ToolDisplay[] = [
    { id: 'myHordesOptimizer', name: 'MyHordes Optimizer', icon: mh_optimizer_icon_16x16, storage_key: gm_mho_updated_key },
    { id: 'gestHordes', name: 'Gest\'Hordes', icon: `${repo_img_url}external-tools/gh.gif`, storage_key: gm_gh_updated_key },
    { id: 'fataMorgana', name: 'Fata Morgana', icon: `${repo_img_url}external-tools/fata.gif`, storage_key: gm_fata_updated_key },
    { id: 'bigBrothHordes', name: 'BigBroth\'Hordes', icon: `${repo_img_url}external-tools/bbh.gif`, storage_key: gm_bbh_updated_key },
    { id: 'zenHordes', name: 'Zen Hordes', icon: `${repo_img_url}external-tools/zen.png` }
];

/**
 * Remplace le contenu du bouton par une icône par outil sollicité, badgée de son état. Partagée
 * par les deux boutons : leur logique de résultat était dupliquée, et celle du grand était cassée.
 */
function renderToolsProgress(container: HTMLElement, job_state: ExternalToolsUpdateJobState, icon_size: number): void {
    container.innerHTML = '';
    container.style.textAlign = 'center';
    job_state.tools.forEach((tool_state: ExternalToolUpdateState) => {
        const display: ToolDisplay | undefined = external_tools.find((tool: ToolDisplay) => tool.id === tool_state.tool);
        if (!display) {
            return;
        }

        const wrapper: HTMLElement = document.createElement('span');
        wrapper.style.position = 'relative';
        wrapper.style.display = 'inline-block';
        wrapper.style.marginRight = '0.7em';
        wrapper.title = buildToolTitle(display.name, tool_state);

        const icon: HTMLImageElement = document.createElement('img');
        icon.src = display.icon;
        icon.height = icon_size;
        icon.width = icon_size;
        wrapper.appendChild(icon);

        const badge: HTMLElement = document.createElement('span');
        badge.style.position = 'absolute';
        badge.style.right = '-0.3em';
        badge.style.bottom = '-0.3em';
        badge.style.fontSize = `${Math.round(icon_size * 0.6)}px`;
        badge.style.lineHeight = '1';
        if (tool_state.status === 'pending') {
            badge.innerText = '…';
        } else if (tool_state.status === 'success') {
            badge.innerText = '✔';
        } else {
            badge.innerText = '✖';
        }
        wrapper.appendChild(badge);

        container.appendChild(wrapper);
    });
}

/** Une erreur d'outil, précédée de l'élément concerné ; l'échec global (« job ») n'en a pas */
function buildErrorLine(error: ExternalToolUpdateError): string {
    const unit_labels: Record<string, I18nLabel> = {
        map: texts.update_external_tools_unit_map,
        bags: texts.update_external_tools_unit_bags,
        citizen: texts.update_external_tools_unit_citizen,
        digs: texts.update_external_tools_unit_digs
    };
    const label: string | undefined = getI18N(unit_labels[error.unit]);
    return label ? `${label} : ${error.message}` : error.message;
}

function buildToolTitle(name: string, tool_state: ExternalToolUpdateState): string {
    if (tool_state.status === 'pending') {
        return `${name} : ${getI18N(texts.update_external_tools_tool_pending)}`;
    }
    if (tool_state.status === 'success') {
        return `${name} : ${getI18N(texts.update_external_tools_tool_success)}`;
    }
    const messages: string = tool_state.errors.map(buildErrorLine).join('\n');
    return `${name} : ${getI18N(texts.update_external_tools_tool_error)}\n${messages}`;
}

/** Pose le drapeau « à jour » de chaque outil dès qu'il passe au vert, sans attendre la fin */
function storeUpdatedTools(job_state: ExternalToolsUpdateJobState): void {
    job_state.tools
        .filter((tool_state: ExternalToolUpdateState) => tool_state.status === 'success')
        .forEach((tool_state: ExternalToolUpdateState) => {
            const display: ToolDisplay | undefined = external_tools.find((tool: ToolDisplay) => tool.id === tool_state.tool);
            if (display?.storage_key) {
                setStorageItem(display.storage_key, true);
            }
        });
}

/** Les outils encore en cours quand le suivi s'arrête sont présentés comme dépassés */
function markPendingAsTimedOut(job_state: ExternalToolsUpdateJobState): ExternalToolsUpdateJobState {
    if (!job_state.isRunning) {
        return job_state;
    }
    return {
        ...job_state,
        isRunning: false,
        tools: job_state.tools.map((tool_state: ExternalToolUpdateState) => tool_state.status === 'pending'
            ? { ...tool_state, status: 'error' as const, errors: [{ unit: 'job', message: getI18N(texts.update_external_tools_timeout) }] }
            : tool_state)
    };
}

export function createLargeUpdateExternalToolsButton(update_external_tools_btn) {
    const updater_bloc = document.createElement('div');
    updater_bloc.style.marginTop = '1em';
    updater_bloc.style.padding = '0.25em';
    updater_bloc.style.border = '1px solid #ddab76';
    const updater_title = document.createElement('h5');
    updater_title.style.margin = '0 0 0.5em';
    const updater_title_mho_img = document.createElement('img');
    updater_title_mho_img.src = mh_optimizer_icon;
    updater_title_mho_img.style.height = '24px';
    updater_title_mho_img.style.marginRight = '0.5em';
    updater_title.appendChild(updater_title_mho_img);

    const updater_title_text = document.createElement('text');
    updater_title_text.innerText = getScriptInfo().name;
    updater_title.appendChild(updater_title_text);

    updater_bloc.appendChild(updater_title);

    update_external_tools_btn = document.createElement('button');

    update_external_tools_btn.innerHTML = `<img src="${repo_img_hordes_url}emotes/arrowright.gif">` + getI18N(texts.update_external_tools_needed_btn_label);
    update_external_tools_btn.id = mh_update_external_tools_id;

    /** Un second clic pendant la mise à jour relancerait tout le job en parallèle */
    let is_updating: boolean = false;
    update_external_tools_btn.addEventListener('click', () => {
        if (is_updating) return;
        is_updating = true;
        update_external_tools_btn.innerHTML = `<img src="${repo_img_hordes_url}emotes/middot.gif">` + getI18N(texts.update_external_tools_pending_btn_label);

        updateExternalTools((job_state: ExternalToolsUpdateJobState) => {
            storeUpdatedTools(job_state);
            renderToolsProgress(update_external_tools_btn, job_state, 16);
        })
            .then((final_state: ExternalToolsUpdateJobState) => {
                const displayed_state: ExternalToolsUpdateJobState = markPendingAsTimedOut(final_state);
                storeUpdatedTools(displayed_state);
                renderToolsProgress(update_external_tools_btn, displayed_state, 16);
                const failed: ExternalToolUpdateState[] = displayed_state.tools.filter((tool: ExternalToolUpdateState) => tool.status === 'error');
                if (failed.length > 0) {
                    console.error('Erreur lors de la mise à jour de l\'un des outils', displayed_state);
                }
            })
            .catch(() => {
                update_external_tools_btn.innerText = '';

                const icon = document.createElement('img');
                icon.src = `${repo_img_hordes_url}professions/death.gif`;
                update_external_tools_btn.appendChild(icon);

                const text = document.createElement('text');
                text.innerText = getI18N(texts.update_external_tools_fail_btn_label);
                update_external_tools_btn.appendChild(text);
            })
            .finally(() => {
                is_updating = false;
            });
    });

    updater_bloc.appendChild(update_external_tools_btn);

    return updater_bloc;
}


/** Options du petit bouton : sans elles, c'est le bouton unique des pages du jeu. */
export interface SmallUpdateButtonOptions {
    /** Id du bouton, `null` pour n'en poser aucun */
    readonly id?: string | null;
    readonly tooltip_id?: string;
    /** Appelé une fois la mise à jour finie (succès ou erreurs d'outils), pas sur rejet */
    readonly on_done?: () => void;
}

/** Petit bouton de mise à jour des outils externes, avec son infobulle d'état. */
export function createSmallUpdateExternalToolsButton(update_external_tools_btn, options: SmallUpdateButtonOptions = {}) {
    const button_id: string | null = options.id === undefined ? mh_update_external_tools_id : options.id;
    const tooltip_id: string = options.tooltip_id ?? 'external-tools-btn-tooltip';
    update_external_tools_btn = document.createElement('button');

    update_external_tools_btn.innerHTML = `<img src="${mh_optimizer_icon}" height="16" width="16"><img src="${repo_img_hordes_url}emotes/arrowright.gif" height="16">`;
    if (button_id !== null) {
        update_external_tools_btn.id = button_id;
    }


    /** Sans conteneur d'infobulles (page sans React), l'infobulle reste détachée : le bouton marche quand même */
    const tooltips_container: Element | null = document.querySelector('#tooltip_container');
    let external_tools_btn_tooltip: HTMLElement | null = tooltips_container?.querySelector<HTMLElement>(`#${tooltip_id}`) ?? null;
    if (!external_tools_btn_tooltip) {
        external_tools_btn_tooltip = document.createElement('div');
        external_tools_btn_tooltip.id = tooltip_id;
        external_tools_btn_tooltip.classList.add('tooltip', 'help', 'mho');
        tooltips_container?.appendChild(external_tools_btn_tooltip);
    } else {
        external_tools_btn_tooltip.replaceChildren();
    }

    const title = document.createElement('div');
    title.classList.add('title');
    title.innerHTML = `<h5 style="margin-top: 0; font-size: 10px;">${getScriptInfo().name}</h5>`;
    external_tools_btn_tooltip.appendChild(title);

    const status_div = document.createElement('div');
    status_div.classList.add('status');
    status_div.style.whiteSpace = 'pre-line';
    status_div.innerText = getI18N(texts.update_external_tools_needed_btn_label);
    external_tools_btn_tooltip.appendChild(status_div);

    update_external_tools_btn.addEventListener('pointerover', () => {
        external_tools_btn_tooltip.style.display = 'block';
        external_tools_btn_tooltip.style.top = update_external_tools_btn.getBoundingClientRect().bottom - 20 + 'px';
        external_tools_btn_tooltip.style.right = (window.innerWidth - update_external_tools_btn.getBoundingClientRect().right - 20) + 'px';
    });

    update_external_tools_btn.addEventListener('pointerout', () => {
        external_tools_btn_tooltip.style.display = 'none';
    });

    /** Pas de `disabled` : un bouton désactivé ne reçoit plus le survol qui montre l'avancement dans l'infobulle */
    let is_updating: boolean = false;
    update_external_tools_btn.addEventListener('click', () => {
        if (is_updating) return;
        is_updating = true;
        update_external_tools_btn.innerHTML = `<img src="${mh_optimizer_icon}" height="16" width="16"><img src="${repo_img_hordes_url}emotes/middot.gif" height="16">`;
        status_div.innerText = getI18N(texts.update_external_tools_pending_btn_label);

        const render = (job_state: ExternalToolsUpdateJobState): void => {
            storeUpdatedTools(job_state);
            renderToolsProgress(update_external_tools_btn, job_state, 16);
            status_div.innerHTML = '';
            job_state.tools.forEach((tool_state: ExternalToolUpdateState) => {
                const line: HTMLElement = document.createElement('div');
                const display: ToolDisplay | undefined = external_tools.find((tool: ToolDisplay) => tool.id === tool_state.tool);
                line.innerText = buildToolTitle(display ? display.name : tool_state.tool, tool_state);
                status_div.appendChild(line);
            });
        };

        updateExternalTools(render)
            .then((final_state: ExternalToolsUpdateJobState) => {
                const displayed_state: ExternalToolsUpdateJobState = markPendingAsTimedOut(final_state);
                render(displayed_state);
                if (displayed_state.tools.some((tool: ExternalToolUpdateState) => tool.status === 'error')) {
                    console.error('Erreur lors de la mise à jour de l\'un des outils', displayed_state);
                }
                options.on_done?.();
            })
            .catch((error) => {
                console.error('Erreur lors de la mise à jour de l\'un des outils', error);
                update_external_tools_btn.innerHTML = `<img src="${mh_optimizer_icon}" height="16" width="16"><img src="${repo_img_hordes_url}professions/death.gif" height="16">`;
                status_div.innerText = getI18N(texts.update_external_tools_fail_btn_label);
            })
            .finally(() => {
                is_updating = false;
            });
    });

    return update_external_tools_btn;
}
