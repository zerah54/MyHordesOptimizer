import { lang, repo_img_hordes_url, supported_languages } from '../config/constants';
import { opener_relation_texts, status_texts, texts, wishlist_headers } from '../i18n/texts';
import { state } from '../state';
import type { I18nLabel, MhoRecipe, WishlistItem } from '../types';
import { getDisplayedRecipes } from '../utils/displayed-recipes';
import { getI18N } from '../utils/i18n';
import { getFixedImagePath, getTooltipItem } from '../utils/item-lookup';
import { getCatapultEffectElement } from './catapult-effect';
import { getItemExtraSections } from './item-action-effects';
import { getOpenedWithRowElement, getOpenerRelationElement } from './opener-relation';
import { getRecipeElement } from './recipes';
import { getBringBackLabel, getInstructionLabel, getWishlistForZone, isDoNotBringBack } from './wishlist';

/**
 * Nœuds de bulle déjà équipés du garde de clic. Le jeu réutilise le même nœud pour des
 * objets différents : sans ce suivi, chaque enrichissement rajoutait un listener anonyme,
 * jamais retirable, qui s'accumulait sur le nœud. Un `WeakSet` n'empêche pas la collecte
 * du nœud et ne laisse aucune trace dans le DOM.
 */
const click_guarded_tooltips: WeakSet<Element> = new WeakSet<Element>();

export function enhanceTooltip(tooltip_container) {
    if (!tooltip_container) return;

    // Identifier l'objet actuellement dans le tooltip natif
    let img: HTMLImageElement = tooltip_container.querySelector('h1 > img:last-child');
    const isStatus: boolean = !img;

    if (isStatus) {
        const label: string = tooltip_container.querySelector('h1')?.textContent.trim();
        img = document.querySelector(`li.status > img[alt="${label}"]`);
    }

    if (!img) return;

    const imgPath: string = getFixedImagePath(img.src);
    if (!imgPath) return;

    // Vérifier si le tooltip amélioré existant correspond déjà au bon objet
    const existing = tooltip_container.querySelector('.mho-advanced-tooltip');
    if (existing) {
        if (existing.getAttribute('x-icon-path') === imgPath) {
            // Déjà enrichi avec le bon objet, rien à faire
            return;
        }
        // Le tooltip a été réutilisé par MH pour un autre objet : on nettoie
        existing.remove();
        const existingHints = tooltip_container.querySelectorAll('.mho-shift-hint, .mho-close-hint');
        existingHints.forEach(el => el.remove());
    }

    /**
     * Un seul listener par nœud : `stopImmediatePropagation` arrête déjà les autres
     * listeners du même élément, donc une seule copie a toujours été effective — en
     * empiler d'autres à chaque enrichissement était sans effet, hormis la fuite.
     */
    if (!click_guarded_tooltips.has(tooltip_container)) {
        click_guarded_tooltips.add(tooltip_container);
        tooltip_container.addEventListener('click', (e) => e.stopImmediatePropagation());
    }

    const item_or_status = getTooltipItem(img, isStatus);
    const item = item_or_status.item;
    const status = item_or_status.status;

    if (!item && !status) return;

    const buildAdvancedTooltipContainer: () => HTMLDivElement = (): HTMLDivElement => {
        const c: HTMLDivElement = document.createElement('div');
        c.classList.add('mho-advanced-tooltip');
        c.setAttribute('x-icon-path', imgPath);
        return c;
    };

    let advanced_tooltip_container;

    if (item) {
        const item_deco = tooltip_container.getElementsByClassName('item-tag-deco')[0];
        const should_display = state.mho_parameters.enhanced_tooltips && state.mho_parameters.enhanced_tooltips_items && (
            (state.mho_parameters.enhanced_tooltips_item_quantities && tooltip_container) ||
            (state.mho_parameters.enhanced_tooltips_item_properties && item.properties) ||
            (state.mho_parameters.enhanced_tooltips_item_actions && item.actions) ||
            (state.mho_parameters.enhanced_tooltips_item_recipes && (item.recipes?.length ?? 0) > 0) ||
            state.mho_parameters.enhanced_tooltips_item_translations ||
            (item_deco && item.deco > 0));

        if (should_display) {
            advanced_tooltip_container = buildAdvancedTooltipContainer();
            createAdvancedProperties(advanced_tooltip_container, item, tooltip_container);
        }
    } else {
        const should_display: boolean = state.mho_parameters.enhanced_tooltips && state.mho_parameters.enhanced_tooltips_statuses && hasStatusDetails(status);

        if (should_display) {
            advanced_tooltip_container = buildAdvancedTooltipContainer();
            createAdvancedStatus(advanced_tooltip_container, status, tooltip_container);
        }
    }

    if (advanced_tooltip_container) {
        tooltip_container.appendChild(advanced_tooltip_container);
        addFreezeHintsToTooltip(tooltip_container);
    }
}


export function addFreezeHintsToTooltip(tooltip_container) {
    if (tooltip_container.querySelector('.mho-shift-hint')) return;

    const h1 = tooltip_container.querySelector('h1');
    if (!h1) return;

    if (!h1.classList.contains('flex')) {
        h1.classList.add('flex');
    }

    const shift = document.createElement('kbd');
    shift.classList.add('mho-shift-hint');
    shift.innerText = '⇧';

    const close: HTMLImageElement = document.createElement('img');
    close.classList.add('mho-close-hint');
    close.src = `${repo_img_hordes_url}icons/b_close.png`;
    close.alt = 'close';

    const separator: HTMLDivElement = document.createElement('div');
    separator.style.flex = '1';

    h1.prepend(shift, close, separator);
}


/** Le listener de survol n'est posé qu'une fois pour toute la durée de vie de la page */
let tooltip_hover_bound: boolean = false;

/**
 * Enrichit les bulles au survol de l'élément auquel elles sont rattachées, via le lien
 * `aria-describedby` (élément → `id` de sa bulle) que le jeu pose sur l'élément survolable.
 *
 * Remplace l'observation de l'attribut `style` de tout le conteneur de bulles, qui se
 * redéclenchait à chaque repositionnement, au moindre mouvement de souris. Ici on lit le
 * contenu de la bulle AU MOMENT du survol : l'objet est donc toujours à jour, y compris
 * quand le jeu a réutilisé un nœud pour un autre objet (réconciliation React), quelle que
 * soit la façon dont le contenu a été modifié.
 *
 * Phase capture : on passe avant les gestionnaires d'affichage du jeu (`mouseenter` /
 * `pointerdown`), l'enrichissement est donc déjà en place quand la bulle devient visible.
 */
function bindTooltipHoverEnrichment(): void {
    if (tooltip_hover_bound) return;
    tooltip_hover_bound = true;
    document.addEventListener('pointerover', enrichHoveredTooltip, true);
}

function enrichHoveredTooltip(event: PointerEvent): void {
    if (!state.mho_parameters.enhanced_tooltips || !state.items) return;

    const target: HTMLElement | null = event.target instanceof HTMLElement ? event.target : null;
    const described: HTMLElement | null = target?.closest?.('[aria-describedby]') ?? null;
    if (!described) return;

    const tooltip_container: HTMLElement | null = document.getElementById('tooltip_container');
    if (!tooltip_container) return;

    /** L'attribut peut lister plusieurs ids : on ne retient que la bulle d'objet du conteneur */
    for (const id of (described.getAttribute('aria-describedby') ?? '').split(/\s+/)) {
        if (!id) continue;
        const tooltip: HTMLElement | null = document.getElementById(id);
        if (tooltip && tooltip.classList.contains('item') && tooltip_container.contains(tooltip)) {
            enhanceTooltip(tooltip);
        }
    }
}

/** Affiche les tooltips avancés */

export function displayAdvancedTooltips() {
    if (state.mho_parameters.enhanced_tooltips && state.items) {
        initTooltipFreezeOnShift();
        // enrichissement au survol, via le lien aria-describedby élément → bulle
        bindTooltipHoverEnrichment();
        // bulles éventuellement déjà présentes (ex. une déjà affichée au chargement)
        document.querySelectorAll('#tooltip_container > .item').forEach(function (element) {
            enhanceTooltip(element);
        });
    }
}


export function initTooltipFreezeOnShift() {
    if ((initTooltipFreezeOnShift as any)._initialized) return;
    (initTooltipFreezeOnShift as any)._initialized = true;

    let frozenTooltip = null;
    let freezeObserver = null;
    let frozenStyle = null;

    function setHintFrozen(tooltip_container, frozen) {
        const close = tooltip_container?.querySelector('.mho-close-hint');
        if (!close) return;

        close.addEventListener('click', (e) => {
            e.stopPropagation();
            unfreeze();
        }, { once: true });
    }

    function unfreeze() {
        if (!frozenTooltip) return;
        setHintFrozen(frozenTooltip, false);
        freezeObserver?.disconnect();
        freezeObserver = null;
        const tooltip = frozenTooltip;
        frozenTooltip = null;
        frozenStyle = null;
        tooltip.removeAttribute('style');
        tooltip.classList.remove('mho-frozen');
    }

    function freezeCurrentTooltip() {
        const container = document.getElementById('tooltip_container');
        if (!container) return;

        const hint = container.querySelector('.mho-shift-hint');
        if (!hint) return;

        const visibleTooltip = [...container.querySelectorAll('.item')].find(el => el.style.display === 'block');
        if (!visibleTooltip) return;

        if (visibleTooltip === frozenTooltip) return;

        unfreeze();

        visibleTooltip.classList.add('mho-frozen');
        frozenTooltip = visibleTooltip;
        frozenStyle = frozenTooltip.getAttribute('style');

        setHintFrozen(frozenTooltip, true);

        freezeObserver = new MutationObserver(() => {
            if (frozenTooltip && frozenTooltip.style.display !== 'block') {
                frozenTooltip.setAttribute('style', frozenStyle);
            }
        });

        freezeObserver.observe(frozenTooltip, { attributes: true, attributeFilter: ['style'] });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Shift') {
            freezeCurrentTooltip();
        }
    });
}


/** Pastille de consigne : couleurs reprises des tags du jeu (`.brown-tag`, `.item-tag`) */
function createGoalPill(label: string, background_color: string): HTMLSpanElement {
    const pill: HTMLSpanElement = document.createElement('span');
    pill.innerText = label;
    pill.style.backgroundColor = background_color;
    pill.style.color = '#f0d79e';
    pill.style.borderRadius = '999px';
    pill.style.padding = '0.1em 0.6em';
    pill.style.fontSize = '0.85em';
    return pill;
}

/** Bandeau "Stock souhaité : X — [À ramener] [Consigne]" affiché quand l'objet est dans la wishlist de la zone. */
function createWishlistGoalRow(item_in_wishlist: WishlistItem, group_name?: string): HTMLDivElement {
    const goal_row: HTMLDivElement = document.createElement('div');
    goal_row.classList.add('mho-wishlist-goal');
    goal_row.style.display = 'flex';
    goal_row.style.alignItems = 'center';
    goal_row.style.justifyContent = 'space-between';
    goal_row.style.gap = '0.5em';
    goal_row.style.marginBottom = '0.35em';

    const wanted: HTMLSpanElement = document.createElement('span');
    wanted.innerText = getI18N(wishlist_headers.find((header: { label: I18nLabel; id: string }) => header.id === 'bank_needed').label) + ' : ' + (group_name ? group_name + ' · ' : '') + (item_in_wishlist.count < 0 ? '∞' : item_in_wishlist.count);
    goal_row.appendChild(wanted);

    const pills: HTMLSpanElement = document.createElement('span');
    pills.style.display = 'flex';
    pills.style.flexWrap = 'wrap';
    pills.style.justifyContent = 'flex-end';
    pills.style.gap = '0.25em';
    pills.appendChild(createGoalPill(getBringBackLabel(item_in_wishlist), isDoNotBringBack(item_in_wishlist) ? '#022142' : '#5c2b20'));
    const instruction: string | undefined = getInstructionLabel(item_in_wishlist);
    if (instruction) {
        pills.appendChild(createGoalPill(instruction, '#3b3249'));
    }
    goal_row.appendChild(pills);

    return goal_row;
}

/** Chip icône titrée + valeur, pour un emplacement de stock (banque, carte, sacs, coffres). */
function createStockChip(headerId: string, iconPath: string, value: number): HTMLSpanElement {
    const chip: HTMLSpanElement = document.createElement('span');
    chip.style.display = 'inline-flex';
    chip.style.alignItems = 'center';
    chip.style.gap = '0.25em';

    const icon: HTMLImageElement = document.createElement('img');
    icon.src = repo_img_hordes_url + iconPath;
    icon.width = 16;
    icon.height = 16;
    icon.title = getI18N(wishlist_headers.find((header: { label: I18nLabel; id: string }) => header.id === headerId).label);
    chip.appendChild(icon);

    const value_span: HTMLSpanElement = document.createElement('span');
    value_span.innerText = String(value);
    chip.appendChild(value_span);

    return chip;
}

/** Ligne compacte des 4 emplacements de stock (banque, carte, sacs, coffres). */
function createStockChipsRow(item): HTMLDivElement {
    const chips_row: HTMLDivElement = document.createElement('div');
    chips_row.classList.add('mho-stock-chips');
    chips_row.style.display = 'flex';
    chips_row.style.flexWrap = 'wrap';
    chips_row.style.gap = '0.6em';

    chips_row.appendChild(createStockChip('bank_count', 'item/item_safe.gif', item.bankCount ?? 0));
    chips_row.appendChild(createStockChip('map_cell_item_count', 'icons/item_map.gif', item.mapCellItemCount ?? 0));
    chips_row.appendChild(createStockChip('bag_count', 'item/item_bag.gif', item.bagCount ?? 0));
    chips_row.appendChild(createStockChip('chest_count', 'item/item_home_box.gif', item.chestCount ?? 0));

    return chips_row;
}

export function createAdvancedProperties(content, item, tooltip) {
    let item_deco;
    if (tooltip) {
        item_deco = tooltip.getElementsByClassName('item-tag-deco')[0];
    }
    content.innerHtml = '';

    const has_opener_relation: boolean = (item.openedWith !== undefined && item.openedWith !== null)
        || (item.opens && item.opens.length > 0);

    const extra_sections: HTMLDivElement[] = state.mho_parameters.enhanced_tooltips_item_properties ? getItemExtraSections(item) : [];
    const has_extra_data: boolean = extra_sections.length > 0;

    if (tooltip && state.mho_parameters.enhanced_tooltips_item_quantities) {
        const stock_div: HTMLDivElement = document.createElement('div');
        content.appendChild(stock_div);
        stock_div.style.marginTop = '0.35em';
        stock_div.style.borderBottom = '1px solid white';
        stock_div.style.paddingBottom = '0.35em';
        stock_div.style.marginBottom = '0.35em';

        const wishlist_for_zone: WishlistItem[] = getWishlistForZone();
        const item_in_wishlist: WishlistItem = wishlist_for_zone?.find((iwfz) => item.id === iwfz.item.id);

        if (item_in_wishlist !== undefined) {
            stock_div.appendChild(createWishlistGoalRow(item_in_wishlist, state.wishlist?.groups?.find((g) => g.uid === item_in_wishlist.groupUid)?.name));
        }

        stock_div.appendChild(createStockChipsRow(item));
    }

    if (state.mho_parameters.enhanced_tooltips_item_translations) {
        let translations: string = '';
        supported_languages.filter((language) => language.value !== lang).forEach((language) => {
            translations += `<div class="brown-tag"><span class="tooltip-translation-flag">${language.img}</span><span class="tooltip-translation-value">${item.label[language.value]}</span></div>`;
        });
        const item_translations: HTMLDivElement = document.createElement('div');
        item_translations.classList.add('mho-tooltip-translations');
        item_translations.innerHTML = translations;
        content.appendChild(item_translations);
    }

    /** `recipes` absent sur les objets que l'API ne détaille pas */
    const has_recipes: boolean = (item.recipes?.length ?? 0) > 0;
    if ((!item_deco || item.deco === 0) && !item.properties && !item.actions && !has_recipes && !has_opener_relation && !item.catapultEffect && !has_extra_data) return;

    if (item_deco && item.deco > 0) {
        const text = item_deco.innerText.replace(/ \(.*\)*/, '');
        item_deco.innerHTML = `<span>${text} <em>( +${item.deco} )</em></span>`;
    }

    if (!item.properties && !item.actions && !has_recipes && !has_opener_relation && !item.catapultEffect && !has_extra_data) return;

    const will_render_opener: boolean = state.mho_parameters.enhanced_tooltips_item_properties && has_opener_relation;
    const will_render_recipes: boolean = state.mho_parameters.enhanced_tooltips_item_recipes && has_recipes;

    let catapult_effect_element: HTMLDivElement | null = null;
    if (state.mho_parameters.enhanced_tooltips_item_properties && item.catapultEffect) {
        catapult_effect_element = getCatapultEffectElement(item);
    }

    let leading_section: HTMLElement | null = null;

    if (state.mho_parameters.enhanced_tooltips_item_properties && item.properties) {
        const item_properties: HTMLDivElement = document.createElement('div');
        content.appendChild(item_properties);
        createPropertyTileRows(item.properties).forEach((row: HTMLDivElement): void => {
            item_properties.appendChild(row);
        });
        item.properties.forEach((property) => {
            item_properties.appendChild(displayPropertiesOrActions(property, item));
        });
        leading_section = item_properties;
    }

    if (state.mho_parameters.enhanced_tooltips_item_actions && item.actions) {
        const item_actions: HTMLDivElement = document.createElement('div');
        content.appendChild(item_actions);
        item.actions.forEach((action) => {
            item_actions.appendChild(displayPropertiesOrActions(action, item));
        });
        leading_section = item_actions;
    }

    if (leading_section && (catapult_effect_element || has_extra_data || will_render_opener || will_render_recipes)) {
        leading_section.classList.add('mho-trailing-section-gap');
    }

    extra_sections.forEach((section: HTMLDivElement): void => {
        content.appendChild(section);
    });

    if (catapult_effect_element) {
        content.appendChild(catapult_effect_element);
    }

    if ((catapult_effect_element || has_extra_data) && (will_render_opener || will_render_recipes)) {
        content.appendChild(createSectionDivider());
    }

    if (state.mho_parameters.enhanced_tooltips_item_properties && item.openedWith !== undefined && item.openedWith !== null) {
        const isTechnician: boolean = state.mh_user?.jobDetails?.uid === 'tech';
        content.appendChild(getOpenedWithRowElement(item.openedWith, item.openApCost, item.openSuccessRate, item.technicianOpenCpCost, isTechnician));
    }

    if (state.mho_parameters.enhanced_tooltips_item_properties && item.opens && item.opens.length > 0) {
        const item_opens: HTMLDivElement = document.createElement('div');
        item_opens.classList.add('mho-opener-relation-row');
        content.appendChild(item_opens);
        const header: HTMLSpanElement = document.createElement('span');
        header.innerText = getI18N(opener_relation_texts.opens) + ' ';
        item_opens.appendChild(header);
        item_opens.appendChild(getOpenerRelationElement(item.opens));
    }

    if (will_render_opener && will_render_recipes) {
        content.appendChild(createSectionDivider());
    }

    if (will_render_recipes) {
        const item_recipes: HTMLTableElement = document.createElement('table');
        item_recipes.classList.add('recipes');
        content.appendChild(item_recipes);
        getDisplayedRecipes(item.recipes).forEach((recipe: MhoRecipe) => {
            item_recipes.appendChild(getRecipeElement(recipe));
        });
    }
}

/** Séparateur visuel entre deux sections d'informations avancées, même style que celui entre lignes de recette */
function createSectionDivider(): HTMLDivElement {
    const divider: HTMLDivElement = document.createElement('div');
    divider.classList.add('mho-section-divider');
    return divider;
}


/** Détails de statut affichables (cf. `status_list`) */
interface StatusDetails {
    pdc?: number;
    watch_def?: number;
    /** Pénalité de risque de mort en veille (`nw_death` côté jeu) : positive = plus de risque */
    watch_death?: number;
    searches?: string;
    terror?: number;
    fatal_infection?: number;
    prevent_infection?: number;
    properties?: string[];
}

/** Vrai si le statut a au moins une ligne de détail à afficher */
function hasStatusDetails(status: StatusDetails): boolean {
    return status.pdc !== undefined || status.watch_def !== undefined || status.watch_death !== undefined
        || status.searches !== undefined || status.terror !== undefined
        || status.fatal_infection !== undefined || status.prevent_infection !== undefined
        || (status.properties?.length ?? 0) > 0;
}

export function createAdvancedStatus(content, status, tooltip) {
    content.innerHtml = '';
    const status_details: HTMLDivElement = document.createElement('div');
    content.appendChild(status_details);

    const have_properties = status.properties?.length > 0;

    if (!hasStatusDetails(status)) return;

    if (status.pdc !== undefined) {
        const status_detail: HTMLDivElement = document.createElement('div');
        status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
        status_detail.innerHTML = `${getI18N(status_texts.extra_control_points)} : ${status.pdc > 0 ? '+' : ''}${status.pdc}`;
        status_details.appendChild(status_detail);
    }
    if (status.terror !== undefined) {
        const status_detail: HTMLDivElement = document.createElement('div');
        status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
        status_detail.innerHTML = `${getI18N(status_texts.terror)} : ${status.terror}%`;
        status_details.appendChild(status_detail);
    }
    if (status.prevent_infection !== undefined) {
        const status_detail: HTMLDivElement = document.createElement('div');
        status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
        status_detail.innerHTML = `${getI18N(status_texts.prevent_infection)} : ${status.prevent_infection * 100}%`;
        status_details.appendChild(status_detail);
    }
    if (status.fatal_infection !== undefined) {
        const status_detail: HTMLDivElement = document.createElement('div');
        status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
        status_detail.innerHTML = `${getI18N(status_texts.fatal_infection)} : ${status.fatal_infection < 0 ? status.fatal_infection * 100 : '+' + status.fatal_infection * 100}%`;
        status_details.appendChild(status_detail);
    }

    if (status.watch_def !== undefined || status.watch_death !== undefined) {
        if (status.watch_def !== undefined) {
            const status_detail: HTMLDivElement = document.createElement('div');
            status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
            status_detail.innerHTML = `${getI18N(status_texts.zombies_killed)} : ${status.watch_def}`;
            status_details.appendChild(status_detail);
        }
        if (status.watch_death !== undefined) {
            /** La chance de survie varie à l'opposé de la pénalité de risque de mort */
            const survival_change: number = Math.round(-status.watch_death * 100);
            const status_detail: HTMLDivElement = document.createElement('div');
            status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
            status_detail.innerHTML = `${getI18N(status_texts.watch_survival_chances)} : ${survival_change > 0 ? '+' : ''}${survival_change}%`;
            status_details.appendChild(status_detail);
        }
    }

    if (status.searches !== undefined) {
        const status_detail: HTMLDivElement = document.createElement('div');
        status_detail.classList.add('item-tag', 'mho-item-tag', 'mho-item-tag-no-img');
        status_detail.innerHTML = `${getI18N(status_texts.success_digs_changes)} : ${status.searches}`;
        status_details.appendChild(status_detail);
    }

    if (have_properties) {
        status.properties.forEach((property) => {
            status_details.appendChild(displayStatusProperties(property, status));
        });
    }
}

/** Texte de l'appareil photo avec chance et durée de fuite. */
function getFlashPhotoText(chance: number, seconds: number): string {
    return getI18N(texts.flash_photo).replace('{chance}', String(chance)).replace('{seconds}', String(seconds));
}

/** Icône et libellé d'une propriété affichée en tuile. */
interface PropertyTile {
    img: string;
    label: I18nLabel;
}

/** Propriétés affichées en tuile d'icône seule, libellé au survol. */
const ICON_ONLY_PROPERTIES: Record<string, PropertyTile> = {
    lock: { img: 'icons/lock.gif', label: texts.lock },
    hero_dog_fetch: { img: 'item/item_tamed_pet.gif', label: texts.hero_dog_fetch },
    is_water: { img: 'status/status_hydrated.gif', label: texts.is_water }
};

/** Chantiers qui multiplient la défense en veille de l'objet (BuildingQueryListener.php, entrées non nulles). */
const WATCH_BONUS_PROPERTIES: Record<string, PropertyTile> = {
    nw_armory: { img: 'building/small_grinder2.gif', label: texts.nw_armory },
    nw_ikea: { img: 'building/small_ikea.gif', label: texts.nw_ikea },
    nw_trebuchet: { img: 'building/small_animfence.gif', label: texts.nw_trebuchet },
    nw_shooting: { img: 'building/small_sewers.gif', label: texts.nw_shooting }
};

/** Tuile d'icône, libellé au survol de toute la tuile. */
function createIconTile(tile: PropertyTile): HTMLSpanElement {
    const element: HTMLSpanElement = document.createElement('span');
    element.classList.add('mho-item-tile');
    element.title = getI18N(tile.label);
    const icon: HTMLImageElement = document.createElement('img');
    icon.src = repo_img_hordes_url + tile.img;
    icon.alt = element.title;
    element.appendChild(icon);
    return element;
}

/** Ligne de tuiles des propriétés présentes dans `tiles`, précédée d'un titre ; `null` si aucune. */
function createTileRow(properties: string[], tiles: Record<string, PropertyTile>, title?: string): HTMLDivElement | null {
    const present: PropertyTile[] = properties.filter((property: string): boolean => property in tiles).map((property: string): PropertyTile => tiles[property]);
    if (present.length === 0) return null;
    const row: HTMLDivElement = document.createElement('div');
    row.classList.add('mho-item-tiles');
    if (title !== undefined) {
        const header: HTMLSpanElement = document.createElement('span');
        header.textContent = title;
        row.appendChild(header);
    }
    present.forEach((tile: PropertyTile): void => {
        row.appendChild(createIconTile(tile));
    });
    return row;
}

/** Lignes de tuiles des propriétés : icônes seules, puis chantiers du bonus de veille. */
function createPropertyTileRows(properties: string[]): HTMLDivElement[] {
    const watch_bonus: HTMLDivElement | null = createTileRow(properties, WATCH_BONUS_PROPERTIES, getI18N(texts.watch_bonus));
    watch_bonus?.classList.add('mho-watch-bonus');
    return [createTileRow(properties, ICON_ONLY_PROPERTIES), watch_bonus].filter((row: HTMLDivElement | null): row is HTMLDivElement => row !== null);
}

/** Affiche les propriétés ou les actions associées à l'objet survolé */
export function displayPropertiesOrActions(property_or_action, hovered_item) {
    const item_action: HTMLDivElement = document.createElement('div');
    // TODO MAPPING BACK
    item_action.classList.add('item-tag', 'mho-item-tag');
    switch (property_or_action) {
        case 'eat_6ap':
        case 'eat_7ap':
        case 'eat_4ap':
            item_action.classList.add('item-tag-food');
            item_action.innerHTML = `+${property_or_action.slice(4, 5)}<img src="${repo_img_hordes_url}emotes/ap.${lang}.gif">`;
            break;
        case 'coffee':
            item_action.classList.add('item-tag-coffee');
            item_action.innerHTML = `+4<img src="${repo_img_hordes_url}emotes/ap.${lang}.gif">`;
            break;
        case 'drug_6ap_1':
        case 'drug_8ap_1':
            item_action.classList.add('item-tag-drug');
            item_action.innerHTML = `+${property_or_action.slice(5, 6)}<img src="${repo_img_hordes_url}emotes/ap.${lang}.gif">`;
            break;
        case 'alcohol':
        case 'alcohol_dx':
            item_action.classList.add('item-tag-alcohol');
            item_action.innerHTML = `+6<img src="${repo_img_hordes_url}emotes/ap.${lang}.gif">`;
            break;
        case 'cyanide':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerHTML = `<img src="${repo_img_hordes_url}emotes/death.gif">`;
            break;
        case 'hero_find':
            item_action.classList.add('item-tag-hero');
            item_action.innerText = getI18N(texts.hero_find);
            break;
        case 'hero_find_lucky':
            if (!(hovered_item.properties && hovered_item.properties.some((property) => property === 'hero_find')) && !(hovered_item.actions && hovered_item.actions.some((property) => property === 'hero_find'))) {
                item_action.classList.add('item-tag-hero');
                item_action.innerText = getI18N(texts.hero_find_lucky);
            } else {
                item_action.classList.remove('item-tag', 'mho-item-tag');
            }
            break;
        case 'hero_find_lucky2':
            if (!(hovered_item.properties && hovered_item.properties.some((property) => property === 'hero_find_lucky')) && !(hovered_item.actions && hovered_item.actions.some((property) => property === 'hero_find_lucky'))) {
                item_action.classList.add('item-tag-hero');
                item_action.innerText = getI18N(texts.hero_find_lucky2);
            } else {
                item_action.classList.remove('item-tag', 'mho-item-tag');
            }
            break;
        case 'hero_find_lucky3':
            if (!(hovered_item.properties && hovered_item.properties.some((property) => property === 'hero_find_lucky2')) && !(hovered_item.actions && hovered_item.actions.some((property) => property === 'hero_find_lucky2'))) {
                item_action.classList.add('item-tag-hero');
                item_action.innerText = getI18N(texts.hero_find_lucky3);
            } else {
                item_action.classList.remove('item-tag', 'mho-item-tag');
            }
            break;
        // Valeurs : groupes des fixtures zone_escape_* (do_nothing 60/30/1/0 contre escape 33/66/100/100)
        case 'flash_photo_1':
            item_action.classList.add('mho-item-tag-large');
            item_action.innerText = getFlashPhotoText(35, 30);
            break;
        case 'flash_photo_2':
            item_action.classList.add('mho-item-tag-large');
            item_action.innerText = getFlashPhotoText(69, 60);
            break;
        case 'flash_photo_3':
            item_action.classList.add('mho-item-tag-large');
            item_action.innerText = getFlashPhotoText(99, 120);
            break;
        case 'flash_photo_4':
            item_action.classList.add('mho-item-tag-large');
            item_action.innerText = getFlashPhotoText(100, 120);
            break;
        case 'can_cook':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.can_cook);
            break;
        case 'nosteal':
        case 'inedible':
        case 'haunting_soul':
        case 'angry_soul':
        case 'defence_cp':
        case 'prevent_terror':
        case 'found_poisoned':
        case 'special_guitar':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts[property_or_action as keyof typeof texts]);
            break;
        case 'can_poison':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.can_poison);
            break;
        case 'camp_bonus':
            // 5 % par objet : CitizenHandler.php:736
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.camp_bonus);
            break;
        case 'smokebomb':
            item_action.classList.add('item-tag-smokebomb');
            item_action.classList.add('mho-item-tag-no-img');
            // -3 min : ProcessZoneEffect.php:184 ; +1 min : fixtures (chatSilence: 60)
            item_action.innerHTML = getI18N(texts.smokebomb);
            break;
        case 'improve':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.camp_improve_property);
            break;
        case 'defence':
            // déjà affichés par le jeu
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        case 'drug_6ap_2':
        case 'drug_8ap_2':
            // ne pas afficher
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        // Table : HeroicItemActionListener.php:130-139
        case 'hero_surv_1':
            if (state.mh_user?.townDetails) {
                const days = state.mh_user.townDetails.day;
                const devastated = state.mh_user.townDetails.isDevaste;
                let chances = 1;
                if (days >= 20) {
                    chances = 0.50;
                } else if (days >= 15) {
                    chances = 0.60;
                } else if (days >= 13) {
                    chances = 0.70;
                } else if (days >= 10) {
                    chances = 0.80;
                } else if (days >= 5) {
                    chances = 0.85;
                }
                if (devastated) chances = Math.max(0.1, chances - 0.2);
                const success = chances * 100;
                item_action.classList.add('mho-item-tag-no-img');
                item_action.innerText = getI18N(texts.manual_success).replace('{chance}', String(success));
            } else {
                item_action.classList.remove('item-tag', 'mho-item-tag');
            }
            break;
        case 'hero_surv_2':
            // ne pas afficher
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        case 'prevent_night':
            // ÷4 : CitizenChanceQueryListener.php:334
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.prevent_night);
            break;
        case 'no_post':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.no_post);
            break;
        case 'wagging_flag':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.wagging_flag);
            break;
        case 'esc_fixed':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.esc_fixed);
            break;
        case 'impoundable':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(texts.impoundable);
            break;
        // Portés par les tuiles et par la recette de recharge
        case 'lock':
        case 'hero_dog_fetch':
        case 'is_water':
        case 'nw_armory':
        case 'nw_ikea':
        case 'nw_trebuchet':
        case 'nw_shooting':
        case 'load_maglite':
        case 'load_lamp':
        case 'load_pilegun':
        case 'load_radio':
        case 'load_dildo':
        case 'load_lpointer':
        case 'load_mixergun':
        case 'load_taser':
        case 'load_chainsaw':
        case 'load_pilegun3':
        case 'load_pilegun2':
        case 'load_emt':
        case 'load_rmk2':
        case 'lure':
        case 'food':
        case 'drug':
        case 'ressource':
        case 'pet':
        case 'box_opener':
        case 'can_opener':
        case 'parcel_opener':
        case 'weapon':
        case 'slaughter_2xs':
        case 'throw_animal_cat':
        case 'throw_animal_cat_t1':
        case 'throw_animal_cat_t2':
        case 'throw_animal_tekel':
        case 'throw_animal_tekel_t1':
        case 'throw_animal_tekel_t2':
        case 'parcel_opener_h':
        case 'hero_tamer_3':
        case 'throw_b_chair_basic':
        case 'throw_b_machine_1':
        case 'throw_b_machine_2':
        case 'throw_b_machine_3':
        case 'cuddle_teddy_1':
        case 'cuddle_teddy_2':
        case 'home_store_plus2':
        case 'home_store_plus':
        case 'home_def_plus':
        case 'throw_b_pc':
        case 'slaughter_bmb':
        case 'throw_animal_angryc':
        case 'fire_pilegun':
        case 'fire_taser':
        case 'fill_asplash1':
        case 'fill_asplash2':
        case 'throw_b_screw':
        case 'throw_b_wrench':
        case 'throw_b_staff':
        case 'throw_b_knife':
        case 'throw_b_small_knife':
        case 'throw_b_cutter':
        case 'throw_b_can_opener':
        case 'fill_grenade1':
        case 'fill_grenade2':
        case 'fill_splash1':
        case 'fill_splash2':
        case 'fill_ksplash1':
        case 'fill_ksplash2':
        case 'fire_pilegun3':
        case 'throw_b_chain':
        case 'fire_splash3':
        case 'throw_b_torch_off':
        case 'throw_boomfruit':
        case 'throw_animal_dog':
        case 'throw_animal_dog_t1':
        case 'throw_animal_dog_t2':
        case 'throw_b_concrete_wall':
        case 'drug_xana1':
        case 'drug_xana2':
        case 'drug_xana3':
        case 'drug_xana4':
        case 'bandage':
        case 'drug_hyd_1':
        case 'drug_hyd_2':
        case 'drug_hyd_3':
        case 'drug_hyd_4':
        case 'drug_hyd_5':
        case 'drug_hyd_6':
        case 'drug_rand_1':
        case 'drug_rand_2':
        case 'drug_par_1':
        case 'drug_par_2':
        case 'drug_par_3':
        case 'drug_par_4':
        case 'read_rp_cover':
        case 'water_tl0':
        case 'water_tl1a':
        case 'water_tl1b':
        case 'water_tl2':
        case 'water_g':
        case 'can':
        case 'can_t1':
        case 'can_t2':
        case 'can_t3':
        case 'open_doggybag':
        case 'special_dice':
        case 'slaughter_2x':
        case 'throw_animal':
        case 'throw_animal_t1':
        case 'throw_animal_t2':
        case 'slaughter_4xs':
        case 'repair_2':
        case 'zonemarker_1':
        case 'nessquick':
        case 'bomb_2':
        case 'repair_1':
        case 'light_cig':
        case 'poison_1':
        case 'poison_2':
        case 'bp_bunker_2':
        case 'fire_mixergun':
        case 'fire_chainsaw':
        case 'throw_b_lawn':
        case 'throw_b_cutcut':
        case 'throw_b_swiss_knife':
        case 'fill_jsplash':
        case 'throw_grenade':
        case 'throw_projector':
        case 'throw_exgrenade':
        case 'fill_exgrenade1':
        case 'fill_exgrenade2':
        case 'fire_asplash3':
        case 'fire_asplash2':
        case 'fire_asplash1':
        case 'throw_jerrygun':
        case 'throw_b_bone':
        case 'fire_splash2':
        case 'fire_splash1':
        case 'fire_asplash5':
        case 'fire_asplash4':
        case 'fire_pilegun2':
        case 'throw_phone':
        case 'fire_ksplash':
        case 'fire_lpointer4':
        case 'fire_lpointer3':
        case 'fire_lpointer2':
        case 'fire_lpointer1':
        case 'throw_hurling_stick':
        case 'open_metalbox':
        case 'open_metalbox_t1':
        case 'open_metalbox_t2':
        case 'open_metalbox2':
        case 'open_metalbox2_t1':
        case 'open_metalbox2_t2':
        case 'open_toolbox':
        case 'open_toolbox_t1':
        case 'open_toolbox_t2':
        case 'open_c_chest':
        case 'open_gamebox':
        case 'open_letterbox':
        case 'open_justbox':
        case 'open_matbox3':
        case 'open_matbox2':
        case 'open_matbox1':
        case 'open_h_chest':
        case 'open_postbox':
        case 'open_lunchbag':
        case 'open_drugkit':
        case 'open_safe':
        case 'open_abox':
        case 'open_asafe':
        case 'open_catbox':
        case 'open_catbox_t1':
        case 'open_catbox_t2':
        case 'open_xmasbox3':
        case 'open_xmasbox2':
        case 'open_xmasbox1':
        case 'open_postbox_xl':
        case 'throw_b_torch':
        case 'pumpkin':
        case 'drug_beta_bad_1':
        case 'drug_beta_bad_2':
        case 'drug_beta':
        case 'ghoul_serum':
        case 'drug_lsd_1':
        case 'drug_lsd_2':
        case 'drug_april_1':
        case 'drug_april_2':
        case 'eat_meat_1':
        case 'eat_meat_2':
        case 'open_foodbox':
        case 'open_foodbox_t1':
        case 'open_foodbox_t2':
        case 'eat_bone_1':
        case 'eat_bone_2':
        case 'fill_watercan1':
        case 'watercan1_tl0':
        case 'watercan1_tl1a':
        case 'watercan1_tl1b':
        case 'watercan1_tl2':
        case 'watercan1_g':
        case 'fill_watercan2':
        case 'watercan2_tl0':
        case 'watercan2_tl1a':
        case 'watercan2_tl1b':
        case 'watercan2_tl2':
        case 'watercan2_g':
        case 'watercan3_tl0':
        case 'watercan3_tl1a':
        case 'watercan3_tl1b':
        case 'watercan3_tl2':
        case 'watercan3_g':
        case 'eat_fleshroom_1':
        case 'eat_fleshroom_2':
        case 'eat_cadaver_1':
        case 'eat_cadaver_2':
        case 'water_no_effect':
        case 'potion_tl0a':
        case 'potion_tl0b':
        case 'potion_tl1a':
        case 'potion_tl1b':
        case 'potion_tl2':
        case 'potion_g':
        case 'potion_tl0a_immune':
        case 'potion_tl0b_immune':
        case 'potion_tl1a_immune':
        case 'potion_tl1b_immune':
        case 'potion_tl2_immune':
        case 'potion_g_immune':
        case 'drug_rand_xmas':
        case 'read_rp':
        case 'slaughter_4x':
        case 'vibrator':
        case 'jerrycan_1':
        case 'jerrycan_1b':
        case 'jerrycan_2':
        case 'jerrycan_3':
        case 'emt':
        case 'special_card':
        case 'flare':
        case 'zonemarker_2':
        case 'fill_watercan0':
        case 'bomb_1':
        case 'watercup_1':
        case 'watercup_1b':
        case 'watercup_2':
        case 'watercup_3':
        case 'read_banned_note':
        case 'throw_sandball':
        case 'bp_generic_1':
        case 'bp_generic_2':
        case 'bp_generic_3':
        case 'bp_generic_4':
        case 'open_cbox':
        case 'bp_hotel_2':
        case 'bp_hotel_3':
        case 'bp_hotel_4':
        case 'bp_bunker_3':
        case 'bp_bunker_4':
        case 'bp_hospital_2':
        case 'bp_hospital_3':
        case 'bp_hospital_4':
        case 'purify_soul':
        case 'clean_clothes':
        case 'hero_hunter_1':
        case 'hero_hunter_2':
        case 'hero_tamer_1':
        case 'hero_tamer_1b':
        case 'hero_tamer_2':
        case 'hero_tamer_2b':
        case 'alarm_clock':
        case 'equip_shoe_first':
        case 'nw_impact_cumul':
        case 'eat_apple':
        case 'drink_quantum_1':
        case 'drink_quantum_2':
        case 'drink_quantum_3':
        case 'play_soccer_1':
        case 'play_soccer_2':
        case 'install_garland':
        case 'uninstall_garland':
        case 'open_cellobox':
        case 'flash_photo_4_ruin_bp':
        case 'flash_photo_4_ruin_bp_free':
        case 'flash_photo_4_ruin_no_bp':
        case 'repair_hero':
        case 'equip_bike_first':
        case 'unequip_bike_first':
        case 'pet_doggo':
        case 'jerrycan_4':
        case 'jerrycan_4b':
        case 'hero_tamer_4':
        case 'hero_tamer_4b':
        case 'hero_tamer_5':
        case 'hero_tamer_5b':
        case 'hero_tamer_6':
        case 'hero_tamer_6b':
        case 'hero_tamer_7':
        case 'hero_tamer_7b':
        case 'hero_tamer_8':
        case 'hero_tamer_8b':
        case 'hero_tamer_9':
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        case 'deco':
        case 'single_use':
            /** Déjà géré par MH */
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        case null:
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        default:
            console.warn('missing property or action', property_or_action);
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
    }
    return item_action;
}


export function displayStatusProperties(status_properties, hovered_item) {
    const item_action = document.createElement('div');
    item_action.classList.add('item-tag', 'mho-item-tag');
    switch (status_properties) {
        case 'head_wounded':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(status_texts.head_wounded);
            break;
        case 'hand_wounded':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(status_texts.hand_wounded);
            break;
        case 'arm_wounded':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(status_texts.arm_wounded);
            break;
        case 'leg_wounded':
            item_action.classList.add('mho-item-tag-no-img');
            item_action.innerText = getI18N(status_texts.leg_wounded);
            break;
        case 'wounded':
        case null:
            item_action.classList.remove('item-tag', 'mho-item-tag');
            break;
        default:
            console.log(status_properties);
            break;
    }
    return item_action;
}
