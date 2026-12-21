import type { Lang } from '../types';

export const lang: Lang = ((document.querySelector('html[lang]')?.getAttribute('lang') || document.documentElement.lang || navigator.language || navigator.userLanguage).substring(0, 2) || 'fr') as Lang;

/////////////////
// Les URL MHO //
/////////////////
export const is_mh_beta = document.URL.indexOf('staging') >= 0;
export const is_mh_local = document.URL.indexOf('localhost') >= 0;

////////////////////
// Les constantes //
////////////////////

export const gest_hordes_old_url = 'https://gest-hordes2.eragaming.fr';
export const gest_hordes_url = 'https://gesthordes.fr';
export const big_broth_hordes_url = 'https://bbh.fred26.fr';
export const fata_morgana_url = 'https://fatamorgana.md26.eu';

export const supported_languages = [
    { value: 'de', img: '🇩🇪' },
    { value: 'en', img: '🇬🇧' },
    { value: 'es', img: '🇪🇸' },
    { value: 'fr', img: '🇫🇷' },
];

export const gm_bbh_updated_key = 'MHO_bbh_updated';
export const gm_gh_updated_key = 'MHO_gh_updated';
export const gm_fata_updated_key = 'MHO_fata_updated';
export const gm_mho_updated_key = 'MHO_mho_updated';
/**
 * En local, les clés qui portent une SESSION sont isolées : sans cela, jouer sur
 * `myhordes.localhost` écraserait le jeton, l'utilisateur et la clé d'application de
 * la production, et inversement — le stockage du script est commun à tous les sites.
 * Les préfixes de production et de bêta restent strictement inchangés.
 */
const local_storage_prefix: string = is_mh_local ? 'local_' : '';

/** Les paramètres d'affichage restent communs : les retrouver identiques en local est un confort, pas un risque */
export const mho_parameters_key = 'MHO_parameters';
/** Set d'options sélectionné : propre à chaque navigateur, les sets eux-mêmes sont sur le compte */
export const mho_param_set_selected_key: string = `MHO_${local_storage_prefix}param_set_selected`;
/** Set de styles forum sélectionné, propre à chaque navigateur comme le set d'options */
export const mho_forum_style_set_selected_key: string = `MHO_${local_storage_prefix}forum_style_set_selected`;
export const mho_map_key = `MHO_${local_storage_prefix}map`;
export const mho_token_key = `MHO_${local_storage_prefix}token`;
export const mho_blacklist_key = 'MHO_blacklist';
export const mho_forum_thread_styles_key = 'MHO_forum_thread_styles';
export const mho_anti_abuse_key = 'MHO_anti_abuse';
/** Fouilles réussies déjà envoyées ce jour-là, par case et citoyen : l'envoi suivant en garde le maximum */
export const mho_sent_digs_key: string = `MHO_${local_storage_prefix}sent_digs`;
export const mho_pending_hero_skills_key: string = `MHO_${local_storage_prefix}pending_hero_skills`;
/** Tracé suivi dans le désert, pour une ville et un jour */
export const mho_expedition_route_choice_key: string = `MHO_${local_storage_prefix}expedition_route_choice`;
/** Tri choisi pour la liste des chantiers construits */
export const mho_building_list_sort_key: string = 'MHO_building_list_sort';
export const mho_version_key = 'MHO_version';
export const gm_mh_external_app_id_key = is_mh_beta ? 'MHO_mh_beta_external_app_id' : `MHO_${local_storage_prefix}mh_external_app_id`;

///////////////////////////////////////////
// Listes de constantes / Constants list //
///////////////////////////////////////////

/**
 * Classe de masquage de l'addon (`display: none !important`).
 * À préférer systématiquement à un `style.display` en ligne : celui-ci écrase la mise en
 * page définie par la feuille de style, et un champ masqué puis réaffiché réapparaît alors
 * dans le mauvais mode d'affichage.
 */
export const mho_hidden_class = 'mho-hidden';
/** Masquage posé par les champs de recherche et filtres, distinct de `mho_hidden_class` : chaque fonctionnalité retire le sien sans toucher à l'autre */
export const mho_search_hidden_class: string = 'mho-search-hidden';

export const hordes_img_url = '/build/images/';
export const repo_img_url = 'https://myhordes-optimizer.web.app/img/';
export const repo_img_hordes_url = repo_img_url + 'hordes_img/';
export const chrome_web_store_url = 'https://chromewebstore.google.com/detail/myhordes-optimizer/jolghobcgphmgaiachbipnpiimmgknno';
export const firefox_amo_url = 'https://addons.mozilla.org/firefox/addon/mho-addon';

export const mh_optimizer_site_url = 'https://myhordes-optimizer.web.app';
export const mh_optimizer_beta_site_url: string = 'https://myhordes-optimizer-beta.web.app';
/** Identifiant du contenu du bloc « Informations complémentaires » */
export const cell_informations_content_id: string = 'cell-informations-content';
export const mh_optimizer_icon ='https://myhordes-optimizer.web.app/img/logo/logo_mho_64x64_outlined.png';
/** Variante sans contour, pour l'encadré d'en-tête */
export const mh_optimizer_icon_flat: string = repo_img_url + 'logo/logo_mho_64x64.png';
/** Variante 16x16 : à utiliser telle quelle plutôt que de redimensionner l'icône 64x64 en CSS */
export const mh_optimizer_icon_16x16: string = repo_img_url + 'logo/logo_mho_16x16.png';

export const mh_optimizer_window_id = 'optimizer-window';
export const mh_optimizer_map_window_id = 'optimizer-map-window';
export const mho_expeditions_window_id = 'mho-expeditions-window';
export const mho_store_notifications_window_id = 'mho-store-notifications-window';
export const btn_id = 'optimizer-btn';
export const content_btn_id = 'optimizer-content-btn';
export const mh_content_id = 'content';
export const mh_update_external_tools_id = 'mh-update-external-tools';
export const mho_foreign_home_update_id = 'mho-foreign-home-update';
export const mho_hero_skills_update_id = 'mho-hero-skills-update';
export const mho_warn_missing_logs_id = 'mho-warn-missing-logs';
export const mho_camping_predict_id = 'mho-camping-predict';
export const zone_info_zombies_id = 'zone-info-zombies';
export const nb_dead_zombies_id = 'nb-dead-zombies';
export const despair_deaths_id = 'despair-deaths';
export const mho_copy_map_id = 'mho-copy-map';
export const mho_header_space_id = 'mho-header-space';
export const mho_display_map_id = 'mho-display-map';
export const mho_display_expeditions_id = 'mho-display-expeditions';
export const mho_store_notifications_id = 'mho-store-notifications';
export const mho_search_building_field_id = 'mho-search-building-field';
export const mho_search_recipient_field_id = 'mho-search-recipient-field';
export const mho_search_dump_field_id = 'mho-search-dump-field';
export const mho_search_registry_field_id = 'mho-search-registry-field';
export const mho_search_trap_field_id = 'mho-search-trap-field';
export const mho_filter_citizen_list_id = 'mho-filter-citizen-list';
export const mho_citizen_homes_id = 'mho-citizen-homes';
export const mho_citizen_homes_tab_id = 'mho-citizen-homes-tab';
export const mho_citizen_heroics_id = 'mho-citizen-heroics';
export const mho_citizen_heroics_tab_id = 'mho-citizen-heroics-tab';
export const mho_filter_omniscience_id = 'mho-filter-omniscience';
export const mho_display_translate_input_id = 'mho-display-translate-input';
export const mho_watchtower_estim_id = 'mho-watchtower-estim';
export const mho_anti_abuse_counter_id = 'mho-anti-abuse-counter';
export const mho_town_external_links_id = 'mho-town-external-links';
export const mho_town_note_id = 'mho-town-note';
export const mho_copy_logs_id = 'mho-copy-logs';
export const mho_forum_styles_modal_id = 'mho-forum-styles-modal';
export const mho_double_install_banner_id = 'mho-double-install-banner';

/**
 * Posé sur `<html>` par la première instance (script OU extension) à démarrer sur la
 * page : le DOM est le seul terrain commun entre les deux, qui tournent dans des mondes
 * JS isolés l'un de l'autre. Sert à détecter une double installation.
 */
export const mho_double_install_marker_attr = 'data-mho-addon-active';
