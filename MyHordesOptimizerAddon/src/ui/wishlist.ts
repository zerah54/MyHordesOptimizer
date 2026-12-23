import { getWishlist } from '../api/wishlist';
import { mh_optimizer_icon, repo_img_hordes_url } from '../config/constants';
import { texts, wishlist_bring_back, wishlist_do_not_bring_back, wishlist_headers, wishlist_instructions, wishlist_title } from '../i18n/texts';
import { state } from '../state';
import type { ApiWishlist, I18nLabel, MhoItem, WishlistGroup, WishlistItem } from '../types';
import { escapeHtml } from '../utils/dom';
import { getI18N } from '../utils/i18n';
import { getItemFromImg } from '../utils/item-lookup';
import { fixMhCompiledImg } from '../utils/misc';
import { pageIsDesert, pageIsWorkshop } from '../utils/page';
import { getCurrentPosition } from '../utils/position';
import { unwatchRendered, watchInventory } from '../utils/render-watch';

/**
 * État déplié de la section, conservé entre deux reconstructions.
 * Il ne peut pas vivre dans le DOM : la section est recréée dès que son contenu change.
 */
let wishlist_expanded: boolean = false;

/**
 * Signaux du jeu qui modifient le contenu de la case ou du sac, donc les lignes à afficher.
 * `inventory-changed-b` couvre le sol, `item-transfer` les ramassages et déposes.
 */
const wishlist_signals: string[] = ['sig-inventory-bag-loaded', 'sig-inventory-changed', 'sig-inventory-changed-b', 'sig-item-transfer'];

/** Les écouteurs de signaux ne doivent être posés qu'une fois pour toute la durée de vie de la page */
let wishlist_signals_bound: boolean = false;

/** Icônes du jeu associées aux en-têtes de la liste de courses (mêmes chemins que les chips de tooltip). */
const wishlist_header_icons: Record<string, string> = {
    bank_count: 'item/item_safe.gif',
    bag_count: 'item/item_bag.gif',
    chest_count: 'item/item_home_box.gif',
    map_cell_item_count: 'icons/item_map.gif',
};

/** Ligne affichée : ligne seule, ou ligne de groupe portant le nom et les objets présents du groupe */
export type WishlistDisplayRow = WishlistItem & { group_name?: string; group_items?: WishlistItem[] };

/** Valeur de `depot` d'un objet à laisser sur place */
const do_not_bring_back_depot: number = -1000;

export function isDoNotBringBack(item: WishlistItem): boolean {
    return item.depot === do_not_bring_back_depot;
}

/** Libellé de la consigne de la ligne, absent sans consigne ou si la clé est inconnue de cette version */
export function getInstructionLabel(item: WishlistItem): string | undefined {
    const label: I18nLabel | undefined = item.instruction ? wishlist_instructions[item.instruction] : undefined;
    return label ? getI18N(label) : undefined;
}

/** « À ramener » ou « Ne pas ramener » */
export function getBringBackLabel(item: WishlistItem): string {
    return getI18N(isDoNotBringBack(item) ? wishlist_do_not_bring_back : wishlist_bring_back);
}

/** Ce qu'il faut faire de l'objet ; dans un groupe, la consigne est propre à chaque objet */
function renderInstruction(item: WishlistDisplayRow): string {
    const lines: string[] = [getBringBackLabel(item)];
    (item.group_items ?? [item]).forEach((member: WishlistItem) => {
        const label: string | undefined = getInstructionLabel(member);
        if (!label) return;
        lines.push(item.group_items ? `<img src="${repo_img_hordes_url + member.item.img}" style="margin-right: 2px" />${label}` : label);
    });
    return `<span class="small">${lines.join('<br />')}</span>`;
}

/** Contenu de chaque colonne de données, indexé sur l'`id` de `wishlist_headers` */
const wishlist_cell_renderers: Record<string, (item: WishlistDisplayRow) => string> = {
    label: (item: WishlistDisplayRow): string => item.group_name !== undefined
        ? item.group_items.map((member: WishlistItem) => `<img src="${repo_img_hordes_url + member.item.img}" style="margin-right: 2px" />`).join('') + `<span class="small" style="margin-left: 3px">${escapeHtml(item.group_name)}</span>`
        : `<img src="${repo_img_hordes_url + item.item.img}" style="margin-right: 5px" /><span class="small">${getI18N(item.item.label)}</span>`,
    instruction: renderInstruction,
    bank_count: (item: WishlistDisplayRow): string => `<span class="small">${item.bankCount ?? 0}</span>`,
    bag_count: (item: WishlistDisplayRow): string => `<span class="small">${item.bagCount ?? 0}</span>`,
    chest_count: (item: WishlistDisplayRow): string => `<span class="small">${item.chestCount ?? 0}</span>`,
    map_cell_item_count: (item: WishlistDisplayRow): string => `<span class="small">${item.mapCellItemCount ?? 0}</span>`,
    bank_needed: (item: WishlistDisplayRow): string => `<span class="small">${item.count >= 0 ? item.count : '∞'}</span>`,
    diff: (item: WishlistDisplayRow): string =>
        `<span class="small">${item.count >= 0 ? (item.count - (item.bankCount ?? 0) - (item.bagCount ?? 0)) : '∞'}</span>`,
};

/**
 * Fusionne les lignes d'un même groupe en une seule : compteurs sommés sur tous les membres
 * du groupe de la liste complète, objets présents conservés pour les icônes.
 */
export function collapseGroupRows(list_to_display: WishlistItem[], wishlist: ApiWishlist): WishlistDisplayRow[] {
    const groups: WishlistGroup[] = wishlist.groups ?? [];
    const rows: WishlistDisplayRow[] = [];
    const collapsed: Map<string, WishlistDisplayRow> = new Map<string, WishlistDisplayRow>();

    list_to_display.forEach((item: WishlistItem) => {
        const group: WishlistGroup | undefined = item.groupUid ? groups.find((g: WishlistGroup) => g.uid === item.groupUid) : undefined;
        if (!group) {
            rows.push(item);
            return;
        }
        const existing: WishlistDisplayRow | undefined = collapsed.get(group.uid);
        if (existing) {
            existing.group_items.push(item);
            return;
        }
        const members: WishlistItem[] = (wishlist.wishList ?? []).filter((m: WishlistItem) => m.groupUid === group.uid);
        const sum = (key: 'bankCount' | 'bagCount' | 'chestCount' | 'mapCellItemCount'): number => members.reduce((total: number, m: WishlistItem) => total + (m[key] ?? 0), 0);
        const row: WishlistDisplayRow = {
            ...item,
            count: group.count,
            bankCount: sum('bankCount'),
            bagCount: sum('bagCount'),
            chestCount: sum('chestCount'),
            mapCellItemCount: sum('mapCellItemCount'),
            group_name: group.name,
            group_items: [item]
        };
        collapsed.set(group.uid, row);
        rows.push(row);
    });

    return rows;
}

/** Repose la section et les priorités */
function refreshWishlistDisplay(): void {
    displayWishlistInApp();
    displayPriorityOnItems();
}

/**
 * Met l'affichage sous surveillance : rendu de l'inventaire d'une part, signaux du jeu
 * d'autre part.
 *
 * IMPORTANT : ce branchement ne doit dépendre NI de `state.wishlist`, NI de la présence
 * de l'inventaire. La liste de courses arrive par le réseau et peut très bien être plus
 * lente que le rendu de la page ; si l'on n'observait qu'une fois les données présentes,
 * une arrivée tardive laisserait l'affichage vide sans que rien ne le rattrape — ce qui
 * se manifeste par des priorités absentes au chargement, de façon intermittente.
 */
function bindWishlistSignals(): void {
    watchInventory('wishlist', refreshWishlistDisplay);

    if (wishlist_signals_bound) return;
    wishlist_signals_bound = true;

    /**
     * Les signaux restent utiles pour ce qui ne se voit pas dans le DOM de l'inventaire,
     * en particulier les compteurs de banque mis à jour côté serveur.
     */
    wishlist_signals.forEach((signal_name: string) => {
        document.documentElement.addEventListener(signal_name, () => requestAnimationFrame(refreshWishlistDisplay));
    });
}

/**
 * Décrit les lignes affichées, compteurs compris : deux appels produisant la même
 * signature n'ont aucune raison de reconstruire la section.
 */
function buildContentSignature(is_workshop: boolean, list_to_display: WishlistDisplayRow[]): string {
    const rows: string[] = list_to_display
        .map((item: WishlistDisplayRow) => `${item.group_name ?? ''}/${(item.group_items ?? [item]).map((member: WishlistItem) => `${member.item.id}:${member.instruction ?? ''}`).join(',')}/${item.depot}/${item.bankCount}/${item.bagCount}/${item.chestCount}/${item.mapCellItemCount}/${item.count}`)
        .sort();

    return `${is_workshop ? 'w' : 'd'}|${rows.join(';')}`;
}

/**
 * Identifiants des objets non équipés présents sur la case. Un objet verrouillé (`.locked`,
 * donc équipé) est ignoré sauf s'il en existe aussi une version non équipée sur la case.
 */
export function getItemIdsInCell(): Set<number> {
    return new Set<number>(
        Array.from(document.querySelectorAll('.inventory li.item:not(.locked):not(.plus) img'))
            .map((item_element: HTMLImageElement) => getItemFromImg(item_element.src))
            .filter((item_in_cell: MhoItem | undefined) => !!item_in_cell)
            .map((item_in_cell: MhoItem) => item_in_cell.id)
    );
}

/** Affiche la liste de courses dans le désert et l'atelier */

export function displayWishlistInApp() {
    let wishlist_section = document.getElementById('wishlist-section');

    const is_desert: boolean = pageIsDesert();
    const is_workshop: boolean = pageIsWorkshop();

    /**
     * Posé avant toute autre condition : la liste de courses est chargée par le réseau
     * et peut arriver après ce passage. La surveillance doit être en place pour que
     * l'affichage soit rejoué le moment venu.
     */
    if (state.mho_parameters.display_wishlist && (is_workshop || is_desert)) {
        bindWishlistSignals();
    } else {
        /**
         * Ni désert ni atelier, ou option décochée : on arrête d'écouter les inventaires.
         * Sans risque pour les priorités, qui ne s'appliquent que dans le désert, donc
         * dans un sous-ensemble des cas couverts ici.
         */
        unwatchRendered('wishlist');
    }

    if (state.wishlist && state.mho_parameters.display_wishlist && (is_workshop || is_desert)) {
        let zone_to_insert;
        if (is_workshop) {
            zone_to_insert = document.getElementsByClassName('row-table')[0];
        } else {
            zone_to_insert = document.getElementsByClassName('actions-box')[0];
        }

        if (!zone_to_insert) return;

        const used_wishlist: WishlistItem[] = getWishlistForZone();

        if (!used_wishlist) return;

        /**
         * Le contenu de la case ne dépend pas de la ligne de liste de courses examinée :
         * on le résout une seule fois, sous forme d'ensemble d'identifiants, plutôt qu'à
         * chaque passage dans le prédicat de filtrage.
         */
        const item_ids_in_cell: Set<number> = is_workshop ? new Set<number>() : getItemIdsInCell();

        const filtered_list: WishlistItem[] = used_wishlist.filter((item: WishlistItem) => {
            if (is_workshop) {
                return item.isWorkshop;
            } else {
                return item_ids_in_cell.has(item.item.id);
            }
        });

        const list_to_display: WishlistDisplayRow[] = collapseGroupRows(filtered_list, state.wishlist);

        if (is_workshop && list_to_display.length === 0) return;

        /**
         * Le contenu du sol n'est pas rendu au moment où les initialisations sont rejouées :
         * la première construction sort donc une liste vide. Plutôt que de figer ce résultat,
         * on décrit le contenu affiché et on ne reconstruit que s'il a réellement changé —
         * ce qui rend la section idempotente tout en la gardant à jour au fil des ramassages.
         */
        const content_signature: string = buildContentSignature(is_workshop, list_to_display);
        if (wishlist_section) {
            if (wishlist_section.dataset.mhoSignature === content_signature) return;
            wishlist_section.remove();
            wishlist_section = undefined;
        }

        const refreshWishlist = () => {
            const update_section: HTMLDivElement = document.createElement('div');
            header.appendChild(update_section);

            const last_update: HTMLSpanElement = document.createElement('span');
            last_update.classList.add('small');
            last_update.setAttribute('style', 'margin-right: 0.5em;');
            if (state.wishlist.lastUpdateInfo) {
                last_update.innerText = new Intl.DateTimeFormat('default', {
                    dateStyle: 'medium',
                    timeStyle: 'medium'
                } as any).format(new Date(state.wishlist.lastUpdateInfo.updateTime)) + ' - ' + state.wishlist.lastUpdateInfo.userName;
            }
            update_section.appendChild(last_update);

            const update_btn: HTMLButtonElement = document.createElement('button');
            update_btn.classList.add('inline');
            update_btn.innerText = getI18N(texts.update);
            /** L'ancienne liste reste affichée pendant le chargement, et après un échec */
            update_btn.addEventListener('click', () => {
                const previous_wishlist: ApiWishlist | undefined = state.wishlist;
                update_btn.disabled = true;
                getWishlist()
                    .then(() => {
                        state.is_refresh_wishlist = true;
                        /** Reconstruction forcée : à contenu identique, la signature masquerait la nouvelle date de mise à jour */
                        document.getElementById('wishlist-section')?.remove();
                        refreshWishlistDisplay();
                    })
                    .catch(() => {
                        /** Erreur déjà signalée par `getWishlist`, qui vide aussi la liste */
                        state.wishlist = previous_wishlist;
                        update_btn.disabled = false;
                    });
            });
            update_section.appendChild(update_btn);

            const list: HTMLDivElement = document.createElement('div');
            list.classList.add('row-table');
            content.appendChild(list);

            const list_header: HTMLDivElement = document.createElement('div');
            list_header.classList.add('row-flex', 'mho-header', 'bottom');
            list.appendChild(list_header);

            wishlist_headers
                .forEach((header_cell_item) => {
                    const header_cell: HTMLDivElement = document.createElement('div');
                    header_cell.classList.add('padded', 'cell', header_cell_item.class_width);

                    const icon_path: string | undefined = wishlist_header_icons[header_cell_item.id];
                    if (icon_path) {
                        header_cell.innerHTML = `<img src="${repo_img_hordes_url + icon_path}" width="16" height="16" title="${getI18N(header_cell_item.label)}" />`;
                    } else {
                        header_cell.innerText = getI18N(header_cell_item.label);
                    }
                    list_header.appendChild(header_cell);
                });

            list_to_display
                .forEach((item: WishlistDisplayRow) => {
                    const list_item: HTMLDivElement = document.createElement('div');
                    list_item.classList.add('row-flex');
                    list.appendChild(list_item);

                    wishlist_headers
                        .forEach((header_cell_item) => {
                            const data_cell: HTMLDivElement = document.createElement('div');
                            data_cell.classList.add('padded', 'cell', header_cell_item.class_width);
                            data_cell.innerHTML = wishlist_cell_renderers[header_cell_item.id](item);
                            list_item.appendChild(data_cell);
                        });
                });


            /**
             * L'état déplié survit aux reconstructions : la section se reconstruisant
             * dès que le contenu de la case change, la replier à chaque fois reviendrait
             * à la refermer sous les doigts de l'utilisateur.
             */
            const expanded: boolean = wishlist_expanded || state.is_refresh_wishlist;
            hide_state.innerText = expanded ? '˅' : '>';
            header_title.show = expanded;
            if (!expanded) {
                list.classList.add('hidden');
                update_section.classList.add('hidden');
            }

            header_title.addEventListener('click', () => {
                if (header_title.show) {
                    hide_state.innerText = '>';
                } else {
                    hide_state.innerText = '˅';
                }
                list.classList.toggle('hidden');
                update_section.classList.toggle('hidden');
                header_title.show = !header_title.show;
                wishlist_expanded = header_title.show;
            });
            state.is_refresh_wishlist = false;
            displayWishlistInApp();
        };

        wishlist_section = document.createElement('div');
        wishlist_section.id = 'wishlist-section';
        wishlist_section.dataset.mhoSignature = content_signature;
        wishlist_section.classList.add('row');

        if (pageIsWorkshop()) {
            zone_to_insert.parentNode.insertBefore(wishlist_section, zone_to_insert.nextSibling);
        } else {
            const main_actions = zone_to_insert.parentNode;
            main_actions.parentNode.insertBefore(wishlist_section, main_actions.nextSibling);
        }

        const cell = document.createElement('div');
        wishlist_section.appendChild(cell);

        const header = document.createElement('h5');
        header.setAttribute('style', 'display: flex; justify-content: space-between;');
        cell.appendChild(header);

        const header_title = document.createElement('span');
        header_title.setAttribute('style', 'margin-top: 7px; cursor: pointer;');
        header.appendChild(header_title);

        const hide_state = document.createElement('span');
        hide_state.setAttribute('style', 'margin-right: 0.5em');
        header_title.appendChild(hide_state);

        const header_mho_img = document.createElement('img');
        header_mho_img.src = mh_optimizer_icon;
        header_mho_img.style.height = '24px';
        header_mho_img.style.marginRight = '0.5em';
        header_title.appendChild(header_mho_img);

        const header_label = document.createElement('span');
        header_label.innerText = getI18N(wishlist_title);
        header_title.appendChild(header_label);

        const content = document.createElement('div');
        cell.appendChild(content);

        refreshWishlist();
    } else if (wishlist_section) {
        wishlist_section.remove();
    }
}

/** Affiche la priorité directement sur les éléments si l'option associée est cochée */

/** Classes de priorité posées sur les objets ; retirées avant tout recalcul */
const priority_classes: string[] = ['priority_in', 'priority_out', 'priority_trash'];

/** Objet affiché dans un inventaire, avec son chemin d'image déjà résolu */
interface PresentItem {
    element: HTMLElement;
    img_path: string;
}

/** Retire les priorités posées sur les objets affichés */
function clearPriorityClasses(): void {
    document.querySelectorAll(priority_classes.map((priority_class: string) => `.inventory li.${priority_class}`).join(', '))
        .forEach((decorated_item: Element) => decorated_item.classList.remove(...priority_classes));
}

export function displayPriorityOnItems() {
    if (!pageIsDesert()) return;

    if (!state.mho_parameters.display_wishlist) {
        /** Option décochée sur place : les objets que le jeu n'a pas remplacés gardaient leur priorité */
        clearPriorityClasses();
        return;
    }

    bindWishlistSignals();

    if (state.wishlist) {
        /**
         * Les objets non remplacés par le jeu conservent leur classe : sans ce nettoyage,
         * un objet passé de « à prendre » à « à laisser » cumulerait les deux.
         */
        clearPriorityClasses();

        const present_items: PresentItem[] = [];
        const avalaible_slots = [];
        const inventories = document.querySelectorAll('.inventory');
        const rucksacks = document.querySelectorAll('.inventory.rucksack, .inventory.rucksack-escort');

        if (inventories) {
            for (const inventory of inventories) {
                /**
                 * Le chemin d'image est résolu UNE FOIS par objet affiché. Il l'était
                 * auparavant pour chaque couple (ligne de liste, objet), soit un
                 * `querySelector` et une expression régulière répétés autant de fois
                 * qu'il y a de lignes dans la liste de courses.
                 */
                for (const item_element of inventory?.querySelectorAll('li.item:not(.locked):not(.plus)') || []) {
                    const img_path: string | undefined = fixMhCompiledImg((item_element.querySelector('img') as HTMLImageElement)?.src);
                    /** Un objet sans image ne peut être rapproché d'aucune ligne : on l'ignore au lieu de faire échouer toute la passe */
                    if (!img_path) continue;

                    present_items.push({ element: item_element as HTMLElement, img_path });
                }
            }
        }

        if (rucksacks) {
            for (const rucksack of rucksacks) {
                avalaible_slots.push(...rucksack?.querySelectorAll('li.free, li.item:not(.locked):not(.plus)') || []);
            }
        }

        const used_wishlist = getWishlistForZone();
        const item_count = avalaible_slots.length;
        const heavy_slots = avalaible_slots.filter((slot) => slot.classList.contains('bg-heavy')).length;

        if (used_wishlist) {
            let count = 0;
            let heavy_count = 0;
            used_wishlist
                .forEach((wishlist_item) => {
                    present_items
                        /** Rapprochement par sous-chaîne, et non par égalité : conservé tel quel, le chemin du référentiel n'étant qu'une portion de l'URL rendue */
                        .filter((present_item: PresentItem) => present_item.img_path.indexOf(wishlist_item.item.img) > 0)
                        .map((present_item: PresentItem) => present_item.element)
                        .forEach((present_item: HTMLElement) => {
                            if (!isDoNotBringBack(wishlist_item)) {
                                let priority_in = false;

                                if (count < item_count) {
                                    if (wishlist_item.item.isHeaver) {
                                        if (heavy_count < heavy_slots) {
                                            priority_in = true;
                                        }
                                        heavy_count++;
                                    } else {
                                        priority_in = true;
                                    }
                                }

                                if (priority_in) {
                                    present_item.classList.add('priority_in');
                                    count++;
                                } else {
                                    present_item.classList.add('priority_out');
                                }
                            } else {
                                present_item.classList.add('priority_trash');
                            }
                        });
                });
        }
    }
}


/** Fin de zone comparable, 0 signifiant « sans limite » */
function getZoneEnd(item: WishlistItem): number {
    return item.zoneXPa > 0 ? item.zoneXPa : Infinity;
}

/** Négatif si la zone de `item_a` est la plus étroite ; entre deux zones sans limite, celle qui commence le plus loin */
function compareZoneWidth(item_a: WishlistItem, item_b: WishlistItem): number {
    const start_a: number = item_a.zoneMin ?? 0;
    const start_b: number = item_b.zoneMin ?? 0;
    const width_a: number = getZoneEnd(item_a) - start_a;
    const width_b: number = getZoneEnd(item_b) - start_b;
    return width_a === width_b ? start_b - start_a : width_a - width_b;
}

/**
 * Lignes applicables à la case, par priorité décroissante. Un objet présent dans plusieurs
 * zones qui se recouvrent ne garde que la plus étroite : une seule consigne par objet.
 */
export function getWishlistForZone(): WishlistItem[] {
    if (!state.wishlist || !state.wishlist.wishList) return undefined;
    if (!pageIsDesert()) return [...state.wishlist.wishList];

    const position = getCurrentPosition();
    /** Négatif aux portes de la ville, où une zone commençant à 0 doit s'appliquer */
    const current_zone: number = Math.max(0, (Math.abs(position[0]) + Math.abs(position[1])) * 2 - 3);

    const by_item: Map<number, WishlistItem> = new Map<number, WishlistItem>();
    state.wishlist.wishList
        .filter((item: WishlistItem) => (item.zoneMin ?? 0) <= current_zone && getZoneEnd(item) >= current_zone)
        .forEach((item: WishlistItem) => {
            const kept: WishlistItem | undefined = by_item.get(item.item.id);
            const width_order: number = kept ? compareZoneWidth(item, kept) : -1;
            if (width_order < 0 || (width_order === 0 && item.priority > kept.priority)) {
                by_item.set(item.item.id, item);
            }
        });

    return [...by_item.values()].sort((item_a: WishlistItem, item_b: WishlistItem) => item_b.priority - item_a.priority);
}

/** @param {HTMLElement} tooltip_container */
