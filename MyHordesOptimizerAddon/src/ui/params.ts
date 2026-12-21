import { mho_parameters_key } from '../config/constants';
import { params_categories } from '../data/params';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { I18nLabel, MhoParameters, ParamCategory, ParamDefinition } from '../types';
import { initOptionsWithLoginNeeded, initOptionsWithoutLoginNeeded } from '../utils/fetch';
import { getI18N } from '../utils/i18n';
import { isTouchScreen } from '../utils/misc';
import { setStorageItem } from '../utils/storage';
import { openForumThreadStylesModal } from './forum-styles-modal';
import { createParamSetsBar, refreshParamSetsStatus } from './param-sets';

/**
 * Les actions déclenchables depuis une ligne de paramètre : un paramètre qui
 * déclare `action: '<clé>'` affiche un bouton, visible tant qu'il est coché.
 */
const param_actions: Record<string, { label: I18nLabel; handler: () => void }> = {
    forum_thread_styles: {
        label: texts.forum_styles_configure,
        handler: openForumThreadStylesModal
    }
};

export function createParams(content) {
    const categories_container = document.createElement('div');
    categories_container.style.maxHeight = '75vh';
    categories_container.style.overflow = 'auto';
    categories_container.id = 'categories';
    content.appendChild(categories_container);

    const params_title = document.createElement('h5');
    params_title.style.display = 'flex';
    params_title.style.justifyContent = 'space-between';
    categories_container.appendChild(params_title);

    const params_title_text = document.createElement('span');
    params_title_text.innerText = getI18N(texts.parameters_section_label);
    params_title.appendChild(params_title_text);

    const params_title_select_all = document.createElement('a');
    params_title_select_all.innerText = getI18N(texts.check_all);
    params_title_select_all.style.cursor = 'pointer';
    params_title.appendChild(params_title_select_all);

    params_title_select_all.addEventListener('click', () => {
        // Ne pas figer un snapshot des cases non cochées : cocher un parent coche déjà
        // ses enfants (cascade dans le handler 'change'), donc on revérifie .checked à
        // chaque itération pour ne pas re-cliquer (donc décocher) une case déjà cochée.
        const checkboxes = Array.from(categories_container.querySelectorAll('input.mho-param[type=checkbox]')) as HTMLInputElement[];
        checkboxes.forEach((checkbox) => {
            if (!checkbox.checked) checkbox.click();
        });
    });

    createParamSetsBar(categories_container, applyParameters);

    const categories_list = document.createElement('ul');
    categories_container.appendChild(categories_list);

    params_categories.forEach((category) => {
        const category_container = document.createElement('li');
        categories_list.appendChild(category_container);

        const category_title = document.createElement('h1');
        category_title.innerText = getI18N(category.label);
        category_container.appendChild(category_title);

        const category_content = document.createElement('ul');
        category_content.classList.add('parameters');
        category_container.appendChild(category_content);

        category.params.forEach((param) => {
            createParamItem(param, category_content, 0);
        });
    });

    refreshAllParentParams();
}


/**
 * Crée récursivement un élément de paramètre et ses enfants
 * @param {object} param        Le paramètre à afficher
 * @param {HTMLElement} parent  Le conteneur parent (ul)
 * @param {number} depth        La profondeur actuelle (0 = premier niveau)
 */

export function createParamItem(param, parent, depth) {
    const has_children = param.children && param.children.length > 0;
    const is_touch = isTouchScreen();

    const param_container = document.createElement('li');
    param_container.id = param.id;
    parent.appendChild(param_container);

    // Ligne principale : checkbox + label + help
    const param_row = document.createElement('div');
    param_row.style.display = 'flex';
    param_row.style.alignItems = 'center';
    param_row.style.justifyContent = 'space-between';
    param_container.appendChild(param_row);

    const param_input_div = document.createElement('div');
    param_input_div.style.display = 'flex';
    param_input_div.style.alignItems = 'center';
    param_input_div.style.flex = '1';
    param_row.appendChild(param_input_div);

    const param_input = document.createElement('input');
    param_input.type = 'checkbox';
    param_input.id = param.id + '_input';
    param_input.classList.add('mho-input', 'mho-param');
    param_input.checked = state.mho_parameters?.[param.id] ?? false;
    param_input_div.appendChild(param_input);

    const param_label = document.createElement('label');
    param_label.classList.add('small');
    // Sur mobile on ne lie pas le label à l'input (le clic label = toggle expand, pas check)
    param_label.htmlFor = (!is_touch && window.innerWidth > 1000) ? param.id + '_input' : '';
    param_label.innerText = getI18N(param.label);
    param_label.style.flex = '1';
    param_input_div.appendChild(param_label);

    // Flèche indicateur enfants (mobile uniquement, la version bureau passe par .param-has-children)
    let arrow_indicator = null;
    if (has_children && is_touch) {
        arrow_indicator = document.createElement('span');
        arrow_indicator.classList.add('mho-param-arrow');
        arrow_indicator.style.marginLeft = '0.5em';
        arrow_indicator.style.transition = 'transform 0.2s';
        arrow_indicator.innerText = '▶';
        param_input_div.appendChild(arrow_indicator);
    }

    if (param.action && param_actions[param.action]) {
        param_row.appendChild(createParamActionButton(param_actions[param.action], param_input));
    }

    if (param.help) {
        param_row.appendChild(createHelpButton(getI18N(param.help)));
    }

    if (!has_children) {
        param_input.addEventListener('change', (event) => {
            updateParam(param.id, event.target.checked);
            refreshAllParentParams();
            initOptionsWithLoginNeeded();
            initOptionsWithoutLoginNeeded();
        });
        return;
    }

    // Conteneur enfants
    const children_container = document.createElement('ul');
    children_container.style.listStyle = 'none';
    children_container.style.display = 'none';
    param_container.appendChild(children_container);

    param.children.forEach((child) => {
        createParamItem(child, children_container, depth + 1);
    });

    // ── MOBILE ──────────────────────────────────────────────────────────────
    if (is_touch) {
        children_container.style.paddingLeft = '1em';
        children_container.style.paddingRight = '0';

        let is_expanded = false;

        const expand = () => {
            is_expanded = true;
            children_container.style.display = 'block';
            if (arrow_indicator) {
                arrow_indicator.style.transform = 'rotate(90deg)';
            }
        };

        const collapse = () => {
            is_expanded = false;
            children_container.style.display = 'none';
            if (arrow_indicator) {
                arrow_indicator.style.transform = 'rotate(0deg)';
            }
        };

        // Clic sur le label : toggle expand
        param_label.style.cursor = 'pointer';
        param_label.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (is_expanded) {
                collapse();
            } else {
                expand();
            }
        });

        param_input.addEventListener('change', (event) => {
            const checked = event.target.checked;
            updateParam(param.id, checked);
            setParamChildrenChecked(param, checked);
            syncChildInputs(param, checked);
            refreshAllParentParams();

            initOptionsWithLoginNeeded();
            initOptionsWithoutLoginNeeded();
        });

        // ── DESKTOP ─────────────────────────────────────────────────────────────
    } else {
        children_container.style.zIndex = String(10 + depth);
        children_container.style.width = '300px';
        children_container.style.padding = '0.25em';
        children_container.style.backgroundColor = '#5c2b20';
        children_container.style.border = '1px solid #f0d79e';
        children_container.style.outline = '1px solid #000';

        param_container.classList.add('param-has-children');

        const showTooltip = () => {
            positionTooltip();
            children_container.style.display = 'block';
        };

        const hideTooltip = () => {
            children_container.style.display = 'none';
        };

        const positionTooltip = () => {
            const rect = param_container.getBoundingClientRect();
            const children_width = 300;
            const space_right = window.innerWidth - rect.right;

            children_container.style.position = 'fixed';

            if (space_right >= children_width) {
                // Assez de place à droite → tooltip flottant
                children_container.style.position = 'fixed';
                children_container.style.left = rect.right + 'px';
                children_container.style.top = rect.top - 5 + 'px';
                children_container.style.paddingLeft = '0.25em';
                children_container.style.width = '300px';
            } else {
                // Pas assez de place → comportement mobile inline
                children_container.style.position = 'relative';
                children_container.style.left = '';
                children_container.style.top = '';
                children_container.style.paddingLeft = '1em';
                children_container.style.width = '100%';
            }
        };

        let mousein = false;

        const onMouseEnter = () => {
            mousein = true;
            showTooltip();
        };

        const onMouseLeave = () => {
            mousein = false;
            setTimeout(() => {
                if (!mousein) hideTooltip();
            }, 250); // délai augmenté
        };

        param_container.addEventListener('mouseenter', onMouseEnter);
        param_container.addEventListener('mouseleave', onMouseLeave);
        children_container.addEventListener('mouseenter', onMouseEnter);
        children_container.addEventListener('mouseleave', onMouseLeave);

        param_input.addEventListener('change', (event) => {
            const checked = event.target.checked;
            updateParam(param.id, checked);
            setParamChildrenChecked(param, checked);
            syncChildInputs(param, checked);
            refreshAllParentParams();

            initOptionsWithLoginNeeded();
            initOptionsWithoutLoginNeeded();
        });
    }
}

/** Synchronise visuellement les checkboxes enfants dans le DOM */

export function syncChildInputs(param, checked) {
    if (!param.children) return;
    param.children.forEach((child) => {
        const input = document.querySelector(`#${child.id}_input`);
        if (input) input.checked = checked;
        syncChildInputs(child, checked);
    });
}

/**
 * Met à jour un paramètre en storage
 * @param {string} id
 * @param {boolean} value
 */

export function updateParam(id: string, value: boolean): void {
    if (!state.mho_parameters) state.mho_parameters = {};
    state.mho_parameters[id] = value;
    /** Pas de relecture du stockage : elle remplaçait l'état par une copie antérieure au recalcul des parents */
    setStorageItem(mho_parameters_key, state.mho_parameters);
}

/**
 * Coche/décoche récursivement tous les descendants d'un paramètre
 * @param {object} param
 * @param {boolean} checked
 */

export function setParamChildrenChecked(param, checked) {
    if (!param.children) return;
    param.children.forEach((child) => {
        updateParam(child.id, checked);
        const child_input = document.querySelector(`#${child.id}_input`);
        if (child_input) child_input.checked = checked;
        setParamChildrenChecked(child, checked);
    });
}

export type ParamState = 'checked' | 'indeterminate' | 'unchecked';

/** État d'un paramètre : valeur stockée pour une feuille, dérivé des enfants pour un parent. */
export function getParamState(param: ParamDefinition, values: MhoParameters): ParamState {
    if (!param.children?.length) return values[param.id] ? 'checked' : 'unchecked';
    if (param.active_without_children && !values[param.id]) return 'unchecked';
    const states: ParamState[] = param.children.map((child: ParamDefinition) => getParamState(child, values));
    if (states.every((child_state: ParamState) => child_state === 'checked')) return 'checked';
    if (states.every((child_state: ParamState) => child_state === 'unchecked') && !param.active_without_children) return 'unchecked';
    return 'indeterminate';
}

/** Recalcule la case tri-état des parents ; un parent est actif dès qu'un de ses enfants l'est. */
export function refreshParentInputs(params: ParamDefinition[], values: MhoParameters): void {
    params.forEach((param: ParamDefinition) => {
        if (!param.children?.length) return;
        refreshParentInputs(param.children, values);
        if (param.active_without_children && param.children.some((child: ParamDefinition) => getParamState(child, values) !== 'unchecked')) {
            values[param.id] = true;
        }
        const param_state: ParamState = getParamState(param, values);
        values[param.id] = param_state !== 'unchecked';
        const input: HTMLInputElement | null = document.getElementById(`${param.id}_input`) as HTMLInputElement | null;
        if (input) {
            input.checked = param_state === 'checked';
            input.indeterminate = param_state === 'indeterminate';
        }
    });
}

/** Recalcule tous les parents de l'écran des paramètres et enregistre le résultat. */
function refreshAllParentParams(): void {
    if (!state.mho_parameters) state.mho_parameters = {};
    refreshParentInputs(params_categories.flatMap((category: ParamCategory) => category.params), state.mho_parameters);
    setStorageItem(mho_parameters_key, state.mho_parameters);
    refreshParamSetsStatus();
}

/** Remplace toutes les valeurs d'options (application d'un set) : cases, stockage et fonctionnalités. */
function applyParameters(parameters: MhoParameters): void {
    state.mho_parameters = parameters;
    const visit = (definitions: ParamDefinition[] | undefined): void => {
        definitions?.forEach((definition: ParamDefinition) => {
            const input: HTMLInputElement | null = document.getElementById(`${definition.id}_input`) as HTMLInputElement | null;
            if (input) {
                input.checked = !!parameters[definition.id];
                input.dispatchEvent(new Event('mho-param-synced'));
            }
            visit(definition.children);
        });
    };
    params_categories.forEach((category: ParamCategory) => visit(category.params));
    refreshAllParentParams();
    initOptionsWithLoginNeeded();
    initOptionsWithoutLoginNeeded();
}


/**
 * Crée le bouton d'action d'un paramètre. Il n'a de sens que si le paramètre
 * est actif : sa visibilité suit donc l'état de la case à cocher.
 * @param {object} action                   L'action à déclencher
 * @param {HTMLInputElement} param_input    La case à cocher du paramètre
 */
function createParamActionButton(action: { label: I18nLabel; handler: () => void }, param_input: HTMLInputElement): HTMLElement {
    const action_button: HTMLElement = document.createElement('a');
    action_button.classList.add('mho-param-action');
    action_button.innerText = getI18N(action.label);
    action_button.style.display = param_input.checked ? 'inline-block' : 'none';

    action_button.addEventListener('click', (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        action.handler();
    });

    const syncVisibility = (): void => {
        action_button.style.display = param_input.checked ? 'inline-block' : 'none';
    };
    param_input.addEventListener('change', syncVisibility);
    /** Émis quand un set d'options change la case sans clic */
    param_input.addEventListener('mho-param-synced', syncVisibility);

    return action_button;
}


export function createHelpButton(text_to_display) {

    const help_button = document.createElement('a');
    help_button.innerText = getI18N(texts.external_app_id_help_label);
    help_button.classList.add('help-button');

    const help_tooltip = document.createElement('div');
    help_tooltip.classList.add('tooltip', 'help', 'hidden', 'mho');
    help_tooltip.setAttribute('style', 'text-transform: initial; display: block; position: absolute; width: 250px;');
    help_tooltip.innerHTML = text_to_display;
    help_button.appendChild(help_tooltip);

    /** Bulle en `absolute` dans le bouton : sa position statique suffit (des coordonnées d'écran la décaleraient) */
    help_button.addEventListener('mouseenter', function () {
        help_tooltip.classList.remove('hidden');
    });
    help_button.addEventListener('mouseleave', function () {
        help_tooltip.classList.add('hidden');
    });

    return help_button;
}

/** Enregistre les paramètres de l'extension */

export function saveParameters() {
    const parameters = document.getElementsByClassName('parameter');
}

/** Affiche le bouton de mise à jour des outils externes */
