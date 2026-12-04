import { isMapRouteColor, MapRouteColor } from '../../../_abstract_model/types/map-route.class';

/** Identifiant d'affichage : tracés MHO et itinéraires du jeu ont des identifiants indépendants. */
export type MapRouteKey = `mho-${number}` | `game-${number}`;

const ROUTE_KEY_PATTERN: RegExp = /^(mho|game)-\d+$/;

export function mapRouteKey(kind: 'mho' | 'game', id: number): MapRouteKey {
    return kind === 'mho' ? `mho-${id}` : `game-${id}`;
}

export function isMapRouteKey(value: unknown): value is MapRouteKey {
    return typeof value === 'string' && ROUTE_KEY_PATTERN.test(value);
}

/** Groupe du panneau, dans l'ordre d'affichage. */
export type MapRouteGroup = 'mine' | 'today' | 'free' | 'not_ready' | 'previous' | 'game';

const ROUTE_GROUPS: readonly MapRouteGroup[] = ['mine', 'today', 'free', 'not_ready', 'previous', 'game'];

function isMapRouteGroup(value: unknown): value is MapRouteGroup {
    return typeof value === 'string' && (<readonly string[]>ROUTE_GROUPS).includes(value);
}

/** Réglages d'affichage des tracés, propres à l'appareil (enregistrés avec les autres options de carte). */
export interface MapRoutesDisplay {
    /** Tracés affichés sur la carte (œil ouvert). */
    shown: MapRouteKey[];
    /** Couleurs « pour moi seulement », à la place de la couleur commune. */
    colors: Partial<Record<MapRouteKey, MapRouteColor>>;
    /** Groupes dépliés dans le panneau ; « mine » est toujours visible et n'y figure pas. */
    expanded: MapRouteGroup[];
}

export const DEFAULT_ROUTES_DISPLAY: MapRoutesDisplay = { shown: [], colors: {}, expanded: ['today', 'free'] };

/** Réglages relus du stockage : toute entrée mal formée est écartée plutôt que de casser la carte. */
export function sanitizeRoutesDisplay(stored: unknown): MapRoutesDisplay {
    if (!stored || typeof stored !== 'object') return { shown: [], colors: {}, expanded: [...DEFAULT_ROUTES_DISPLAY.expanded] };
    const candidate: Partial<Record<keyof MapRoutesDisplay, unknown>> = <Partial<Record<keyof MapRoutesDisplay, unknown>>>stored;
    const shown: MapRouteKey[] = Array.isArray(candidate.shown) ? [...new Set(candidate.shown.filter(isMapRouteKey))] : [];
    const expanded: MapRouteGroup[] = Array.isArray(candidate.expanded)
        ? [...new Set(candidate.expanded.filter(isMapRouteGroup))]
        : [...DEFAULT_ROUTES_DISPLAY.expanded];
    const colors: Partial<Record<MapRouteKey, MapRouteColor>> = {};
    if (candidate.colors && typeof candidate.colors === 'object') {
        for (const [key, color] of Object.entries(candidate.colors)) {
            if (isMapRouteKey(key) && isMapRouteColor(color)) {
                colors[key] = color;
            }
        }
    }
    return { shown, colors, expanded };
}

/**
 * Retire les réglages des tracés disparus (supprimés, ou itinéraires du jeu effacés chaque nuit). Renvoie
 * `null` si rien n'a changé, pour ne pas réécrire le stockage à chaque chargement.
 */
export function pruneRoutesDisplay(display: MapRoutesDisplay, existing: ReadonlySet<MapRouteKey>): MapRoutesDisplay | null {
    const shown: MapRouteKey[] = display.shown.filter((key: MapRouteKey): boolean => existing.has(key));
    const color_keys: MapRouteKey[] = (<MapRouteKey[]>Object.keys(display.colors)).filter((key: MapRouteKey): boolean => existing.has(key));
    if (shown.length === display.shown.length && color_keys.length === Object.keys(display.colors).length) return null;
    const colors: Partial<Record<MapRouteKey, MapRouteColor>> = {};
    for (const key of color_keys) {
        colors[key] = display.colors[key];
    }
    return { ...display, shown, colors };
}

/** Affiche le tracé s'il est masqué, le masque sinon. */
export function toggleShown(display: MapRoutesDisplay, key: MapRouteKey): MapRoutesDisplay {
    const shown: MapRouteKey[] = display.shown.includes(key)
        ? display.shown.filter((shown_key: MapRouteKey): boolean => shown_key !== key)
        : [...display.shown, key];
    return { ...display, shown };
}

/** Affiche le tracé ; sans effet s'il l'est déjà. */
export function showRoute(display: MapRoutesDisplay, key: MapRouteKey): MapRoutesDisplay {
    return display.shown.includes(key) ? display : { ...display, shown: [...display.shown, key] };
}

/** Déplie un groupe ; sans effet s'il l'est déjà, ou pour « mine ». */
export function expandGroup(display: MapRoutesDisplay, group: MapRouteGroup): MapRoutesDisplay {
    return group === 'mine' || display.expanded.includes(group) ? display : { ...display, expanded: [...display.expanded, group] };
}

/** Masque tous les tracés. */
export function hideAll(display: MapRoutesDisplay): MapRoutesDisplay {
    return { ...display, shown: [] };
}

/** Déplie ou replie un groupe ; « mine » n'est jamais repliable. */
export function toggleExpanded(display: MapRoutesDisplay, group: MapRouteGroup): MapRoutesDisplay {
    if (group === 'mine') return display;
    const expanded: MapRouteGroup[] = display.expanded.includes(group)
        ? display.expanded.filter((expanded_group: MapRouteGroup): boolean => expanded_group !== group)
        : [...display.expanded, group];
    return { ...display, expanded };
}

/** `null` rend au tracé sa couleur commune. */
export function setPersonalColor(display: MapRoutesDisplay, key: MapRouteKey, color: MapRouteColor | null): MapRoutesDisplay {
    const colors: Partial<Record<MapRouteKey, MapRouteColor>> = { ...display.colors };
    if (color) {
        colors[key] = color;
    } else {
        delete colors[key];
    }
    return { ...display, colors };
}
