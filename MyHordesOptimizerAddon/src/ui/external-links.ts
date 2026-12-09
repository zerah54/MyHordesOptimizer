import {
    big_broth_hordes_url,
    fata_morgana_url,
    gest_hordes_url,
    mh_optimizer_icon,
    mh_optimizer_icon_16x16,
    mh_optimizer_site_url,
    mho_town_external_links_id,
    repo_img_hordes_url,
    repo_img_url
} from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import { ensureDashedSeparatorAfter } from '../utils/dom';
import { getI18N } from '../utils/i18n';
import { pageIsTownHistory, pageIsWelcome } from '../utils/page';
import { areTownKeysMigrated, getViewTownKey, isImportedTownPage } from '../utils/town-page-key';

export function addExternalLinksToProfiles() {
    const mho_link_block = document.querySelector('.mho-link-blocks');
    if (state.mho_parameters.display_external_links && !mho_link_block) {
        const user_tooltip = document.querySelector('#user-tooltip');
        if (user_tooltip) {
            /** Le tooltip peut aussi contenir un lien « Voir la maison » avant celui-ci (même ville, même zone) : son x-ajax-href porte l'id du Citizen, pas celui du User. */
            const user_id = user_tooltip.querySelector('[x-ajax-href*="/soul/"]')?.getAttribute('x-ajax-href')?.replace(/\D/g, '');
            if (!user_id) return;
            const link_color = window.getComputedStyle(user_tooltip.querySelector('.link')).getPropertyValue('color');

            const new_part = document.createElement('div');
            new_part.classList.add('link-blocks', 'mho-link-blocks');

            /**
             * La note globale s'affiche toujours après les liens. Comme displayUserGlobalNote()
             * s'exécute avant addExternalLinksToProfiles() (cf. initOptionsWithLoginNeeded), le
             * bloc note peut déjà être présent : on insère alors les liens juste avant lui plutôt
             * qu'à la fin du tooltip.
             */
            const note_block = user_tooltip.querySelector('.mho-user-note-block');
            if (note_block) {
                note_block.insertAdjacentElement('beforebegin', new_part);
            } else {
                const dash_separators = user_tooltip.querySelectorAll('hr.dashed');
                const last_separator = Array.from(dash_separators).pop();
                const separator = ensureDashedSeparatorAfter(last_separator);
                separator.insertAdjacentElement('afterend', new_part);
            }
            ensureDashedSeparatorAfter(new_part);

            const new_part_title = document.createElement('div');
            new_part_title.innerHTML = `<img src="${mh_optimizer_icon}" style="width: 16px; margin-right: 0.5em;">${getI18N(texts.external_profiles)}`;
            new_part_title.style.marginBottom = '0.5em';
            new_part_title.style.textAlign = 'left';
            new_part_title.style.color = link_color;
            new_part.appendChild(new_part_title);

            const mho_profile_link = document.createElement('a');
            mho_profile_link.classList.add('link-block');
            mho_profile_link.href = `${mh_optimizer_site_url}/profile/${user_id}`;
            new_part.appendChild(mho_profile_link);

            mho_profile_link.addEventListener('click', () => user_tooltip.remove());

            const mho_profile_img = document.createElement('img');
            mho_profile_img.src = mh_optimizer_icon_16x16;
            mho_profile_link.appendChild(mho_profile_img);

            const mho_profile_br = document.createElement('br');
            mho_profile_link.appendChild(mho_profile_br);

            const mho_profile_title = document.createElement('text');
            mho_profile_title.innerText = 'MyHordes\nOptimizer';
            mho_profile_link.appendChild(mho_profile_title);

            new_part.appendChild(document.createTextNode(' '));

            const bbh_link = document.createElement('a');
            bbh_link.classList.add('link-block');
            bbh_link.href = `${big_broth_hordes_url}/?pg=user&uid=5-${user_id}`;
            new_part.appendChild(bbh_link);

            bbh_link.addEventListener('click', () => user_tooltip.remove());

            const bbh_img = document.createElement('img');
            bbh_img.src = `${repo_img_url}external-tools/bbh.gif`;
            bbh_link.appendChild(bbh_img);

            const bbh_br = document.createElement('br');
            bbh_link.appendChild(bbh_br);

            const bbh_title = document.createElement('text');
            bbh_title.innerText = 'BigBroth\'\nHordes';
            bbh_link.appendChild(bbh_title);

            new_part.appendChild(document.createTextNode('\u00A0'));

            const gh_link = document.createElement('a');
            gh_link.classList.add('link-block');
            gh_link.href = `${gest_hordes_url}/ame/${user_id}`;
            new_part.appendChild(gh_link);

            gh_link.addEventListener('click', () => user_tooltip.remove());

            const gh_img = document.createElement('img');
            gh_img.src = `${repo_img_url}external-tools/gh.gif`;
            gh_link.appendChild(gh_img);

            const gh_br = document.createElement('br');
            gh_link.appendChild(gh_br);

            const gh_title = document.createElement('text');
            gh_title.innerText = 'Gest\'Hordes';
            gh_link.appendChild(gh_title);

            new_part.appendChild(document.createTextNode('\u00A0'));

            // const empty_link = document.createElement('div');
            // empty_link.classList.add('link-block', 'empty');
            // new_part.appendChild(empty_link);
        }
    } else if (!state.mho_parameters.display_external_links && mho_link_block) {
        /** Le séparateur juste après le bloc est toujours le nôtre (créé par ensureDashedSeparatorAfter à la construction) */
        const trailing_separator: Element | null = mho_link_block.nextElementSibling;
        if (trailing_separator?.tagName === 'HR') trailing_separator.remove();
        mho_link_block.remove();
    }
}


export function addExternalLinksToTowns(): void {
    if (!pageIsTownHistory()) {
        return;
    }

    const view_town: HTMLElement | null = document.querySelector('.view-town');
    if (!view_town) return;

    const btns_row: HTMLElement | null | undefined = view_town.querySelector('button')?.parentElement;
    if (!btns_row) return;

    let mho_block: HTMLDivElement | null = btns_row.querySelector<HTMLDivElement>('#' + mho_town_external_links_id);

    if (!state.mho_parameters.display_external_links) {
        mho_block?.remove();
        return;
    }

    if (mho_block) return;

    const town_key: number | null = getViewTownKey(view_town, document.URL, areTownKeysMigrated());
    const game_town_id: string | null = isImportedTownPage(view_town)
        ? /\/town\/(\d+)/.exec(document.URL)?.[1] ?? null
        : view_town.getAttribute('data-town-id');
    if (!game_town_id) return;

    mho_block = document.createElement('div');
    mho_block.id = mho_town_external_links_id;
    mho_block.style.marginTop = '0.5em';
    mho_block.style.padding = '0.25em';
    mho_block.style.border = '1px solid #ddab76';
    btns_row.appendChild(mho_block);

    const updater_title: HTMLHeadingElement = document.createElement('h5');
    updater_title.style.margin = '0 0 0.5em';

    const btns_title_mho_img: HTMLImageElement = document.createElement('img');
    btns_title_mho_img.src = mh_optimizer_icon;
    btns_title_mho_img.style.height = '24px';
    btns_title_mho_img.style.marginRight = '0.5em';
    updater_title.appendChild(btns_title_mho_img);

    const btns_title_text: HTMLElement = document.createElement('text');
    btns_title_text.innerText = getI18N(texts.external_links) ?? '';
    updater_title.appendChild(btns_title_text);

    mho_block.appendChild(updater_title);

    const mho_btns_block: HTMLDivElement = document.createElement('div');
    mho_block.appendChild(mho_btns_block);
    mho_btns_block.style.display = 'flex';
    mho_btns_block.style.gap = '0.5em';
    mho_btns_block.style.justifyContent = 'space-between';
    mho_btns_block.style.alignItems = 'center';

    createExternalLinksButtons(game_town_id, town_key).forEach((link: HTMLButtonElement): void => {
        mho_btns_block.appendChild(link);
    });
}

interface ExternalToolLinkDefinition {
    readonly icon_src: string;
    readonly label: string;
    /** Vrai si le lien exige la clé MHO de la ville */
    readonly needs_town_key: boolean;
    /** @param town_key Clé MHO de la ville (négative si importée) ; @param town_id Id de la ville dans le jeu */
    readonly build_url: (town_key: string, town_id: string) => string;
}

const external_tool_links: readonly ExternalToolLinkDefinition[] = [
    {
        icon_src: mh_optimizer_icon_16x16,
        label: 'MyHordes\nOptimizer',
        needs_town_key: true,
        build_url: (town_key: string): string => `${mh_optimizer_site_url}/town/${town_key}`,
    },
    // {
    //     icon_src: `${repo_img_url}external-tools/bbh.gif`,
    //     label: `BigBroth'\nHordes`,
    //     build_url: (town_id: string): string => `${big_broth_hordes_url}/?cid=5-${town_id}`,
    // },
    {
        icon_src: `${repo_img_url}external-tools/gh.gif`,
        label: 'Gest\'\nHordes',
        needs_town_key: false,
        build_url: (town_id: string): string => `${gest_hordes_url}/carte/${town_id}`,
    },
    {
        icon_src: `${repo_img_url}external-tools/fata.gif`,
        label: 'Fata\nMorgana',
        needs_town_key: false,
        build_url: (town_id: string): string => `${fata_morgana_url}/spy/town/${town_id}`,
    },
];

/** Boutons des outils externes pour l'id du jeu d'une ville ; sans clé MHO (`null`), le lien MHO est omis */
function createExternalLinksButtons(town_id: string, town_key: number | null): HTMLButtonElement[] {
    return external_tool_links
        .filter((tool_link: ExternalToolLinkDefinition): boolean => town_key !== null || !tool_link.needs_town_key)
        .map((tool_link: ExternalToolLinkDefinition): HTMLButtonElement => {
            const link: HTMLButtonElement = document.createElement('button');
            link.classList.add('small');
            link.style.display = 'flex';
            link.style.alignItems = 'center';
            link.style.gap = '0.5em';
            link.onclick = (): Window | null => window.open(tool_link.build_url(String(town_key), town_id), '_blank');

            const img: HTMLImageElement = document.createElement('img');
            img.src = tool_link.icon_src;
            link.appendChild(img);

            const title: HTMLElement = document.createElement('text');
            title.innerText = tool_link.label;
            link.appendChild(title);

            return link;
        });
}

const mho_welcome_link_cell_class: string = 'mho-town-list-link-cell';
const mho_welcome_link_header_class: string = 'mho-town-list-link-header-cell';
const mho_welcome_link_panel_class: string = 'mho-town-list-link-panel';
let mho_welcome_outside_click_bound: boolean = false;
let mho_welcome_observed_element: HTMLElement | null = null;
let mho_welcome_observer: MutationObserver | null = null;

export function addExternalLinksColumnToWelcomeTowns(): void {
    if (!pageIsWelcome()) {
        disconnectWelcomeObserver();
        return;
    }

    const onboarding: HTMLElement | null = document.querySelector('hordes-game-onboarding');
    if (!onboarding) return;

    if (!state.mho_parameters.display_external_links) {
        removeExternalLinksColumnFromWelcomeTowns();
        disconnectWelcomeObserver();
        return;
    }

    ensureWelcomeObserver(onboarding);
    bindWelcomeOutsideClickOnce();

    const header_rows: NodeListOf<HTMLElement> = onboarding.querySelectorAll('.row-flex.header');
    header_rows.forEach((header_row: HTMLElement): void => {
        if (header_row.querySelector('.' + mho_welcome_link_header_class)) return;

        const header_cell: HTMLDivElement = document.createElement('div');
        header_cell.classList.add('padded', 'cell', 'rw-1', 'hide-sm', mho_welcome_link_header_class);

        const header_icon: HTMLImageElement = document.createElement('img');
        header_icon.src = mh_optimizer_icon;
        header_icon.alt = 'MHO';
        header_icon.style.width = '16px';
        header_cell.appendChild(header_icon);

        header_row.appendChild(header_cell);
    });

    const town_rows: NodeListOf<HTMLElement> = onboarding.querySelectorAll('.town-row');
    town_rows.forEach((town_row: HTMLElement): void => {
        if (town_row.querySelector('.' + mho_welcome_link_cell_class)) return;

        const town_id: string | null = town_row.getAttribute('data-town-id');
        if (!town_id) return;

        const link_cell: HTMLDivElement = document.createElement('div');
        link_cell.classList.add('padded', 'cell', 'rw-1', 'rw-sm-2', mho_welcome_link_cell_class);

        const map_icon: HTMLImageElement = document.createElement('img');
        map_icon.src = repo_img_hordes_url + 'icons/item_map.gif';
        map_icon.alt = 'Carte';
        link_cell.appendChild(map_icon);

        const panel: HTMLDivElement = document.createElement('div');
        panel.classList.add(mho_welcome_link_panel_class);
        createExternalLinksButtons(town_id, +town_id).forEach((link: HTMLButtonElement): void => {
            panel.appendChild(link);
        });
        link_cell.appendChild(panel);

        link_cell.addEventListener('click', (event: MouseEvent): void => {
            event.stopPropagation();
            const was_open: boolean = panel.classList.contains('mho-open');
            closeAllWelcomeLinkPanels();
            if (!was_open) {
                panel.classList.add('mho-open');
                positionWelcomeLinkPanel(panel);
            }
        });

        town_row.appendChild(link_cell);
    });
}

function ensureWelcomeObserver(onboarding: HTMLElement): void {
    if (mho_welcome_observed_element === onboarding && mho_welcome_observer) return;

    disconnectWelcomeObserver();

    mho_welcome_observed_element = onboarding;
    mho_welcome_observer = new MutationObserver((): void => {
        addExternalLinksColumnToWelcomeTowns();
    });
    mho_welcome_observer.observe(onboarding, { childList: true, subtree: true });
}

function disconnectWelcomeObserver(): void {
    mho_welcome_observer?.disconnect();
    mho_welcome_observer = null;
    mho_welcome_observed_element = null;
}

function removeExternalLinksColumnFromWelcomeTowns(): void {
    document.querySelectorAll('.' + mho_welcome_link_cell_class + ', .' + mho_welcome_link_header_class)
        .forEach((element: Element): void => element.remove());
}

function closeAllWelcomeLinkPanels(): void {
    document.querySelectorAll('.' + mho_welcome_link_panel_class + '.mho-open')
        .forEach((panel: Element): void => panel.classList.remove('mho-open'));
}

function bindWelcomeOutsideClickOnce(): void {
    if (mho_welcome_outside_click_bound) return;
    mho_welcome_outside_click_bound = true;
    document.addEventListener('click', closeAllWelcomeLinkPanels);
}

function positionWelcomeLinkPanel(panel: HTMLElement): void {
    panel.classList.remove('mho-align-right');

    const panel_rect: DOMRect = panel.getBoundingClientRect();
    const overflows_right: boolean = panel_rect.right > window.innerWidth;

    if (overflows_right) {
        panel.classList.add('mho-align-right');
    }
}
