import { MAP_ROUTE_COLORS, MapRoute, MapRouteColor, MapRouteLinkedPart, MapRoutePoint } from '../../../_abstract_model/types/map-route.class';
import { MapRouteGame } from '../../../_abstract_model/types/map-route-game.class';
import { MapRouteGroup, MapRouteKey, mapRouteKey, MapRoutesDisplay } from './map-routes-display';
import { expandStops, isLoop } from './route-geometry.util';
import { assignLanes } from './route-lanes.util';

/** Tracé MHO ou itinéraire du jeu, prêt à afficher (panneau et carte). */
export interface MapRouteView {
    readonly key: MapRouteKey;
    readonly label: string;
    /** Couleur affichée : la couleur « pour moi » si elle existe, sinon la couleur commune. */
    readonly color: MapRouteColor;
    readonly common_color: MapRouteColor;
    readonly has_personal_color: boolean;
    readonly cells: readonly MapRoutePoint[];
    readonly length: number;
    readonly is_loop: boolean;
    readonly group: MapRouteGroup;
    /** Œil ouvert. */
    readonly shown: boolean;
    /** Dessiné sur la carte : exactement les tracés affichés, quel que soit le repli de leur groupe. */
    readonly drawn: boolean;
    /** Tracé MHO ; `null` pour un itinéraire du jeu. */
    readonly route: MapRoute | null;
    /** Itinéraire du jeu ; `null` pour un tracé MHO. */
    readonly game_route: MapRouteGame | null;
}

/** Clé d'un dessin : un tracé affiché, le tracé en cours de saisie ou l'aperçu du prochain segment. */
export type MapRouteDrawingKey = MapRouteKey | 'draft' | 'preview';

/** Ce que le calque de la carte dessine pour un tracé. */
export interface MapRouteDrawing {
    readonly key: MapRouteDrawingKey;
    readonly color: MapRouteColor;
    readonly cells: readonly MapRoutePoint[];
    /** Décalage de voie, en case. */
    readonly lane: number;
    readonly dashed: boolean;
    readonly emphasized: boolean;
    readonly dimmed: boolean;
    /** Étiquette posée près de la dernière case (aperçu de saisie : « +3 PA · 2 non épuisées ») ; `null` sinon. */
    readonly label: string | null;
}

/** Dernière partie liée : celle dont le jour est le plus récent (une partie sans jour compte comme du jour). */
export function latestLinkedPart(route: MapRoute, town_day: number): MapRouteLinkedPart | null {
    let latest: MapRouteLinkedPart | null = null;
    for (const part of route.linked_parts) {
        if (!latest || (part.day ?? town_day) > (latest.day ?? town_day)) {
            latest = part;
        }
    }
    return latest;
}

/** Groupe d'un tracé MHO : « mine » d'abord, puis jours précédents, non prêts, du jour, libres. */
function routeGroup(route: MapRoute, town_day: number): MapRouteGroup {
    if (route.linked_parts.some((part: MapRouteLinkedPart): boolean => part.is_mine && (part.day ?? town_day) >= town_day)) return 'mine';
    const latest: MapRouteLinkedPart | null = latestLinkedPart(route, town_day);
    if (latest && (latest.day ?? town_day) < town_day) return 'previous';
    if (!route.is_ready) return 'not_ready';
    return latest ? 'today' : 'free';
}

/** Couleur d'un itinéraire du jeu : stable d'un chargement à l'autre, sans rien enregistrer. */
function gameRouteColor(route: MapRouteGame): MapRouteColor {
    return MAP_ROUTE_COLORS[Math.abs(route.id) % MAP_ROUTE_COLORS.length];
}

function compareLabels(view_a: MapRouteView, view_b: MapRouteView): number {
    return view_a.label.localeCompare(view_b.label, undefined, { sensitivity: 'base' }) || view_a.key.localeCompare(view_b.key);
}

/**
 * Vues des tracés MHO puis des itinéraires du jeu, chaque famille par ordre alphabétique.
 *
 * @param town_day jour courant de la ville : il départage les expéditions du jour de celles des jours précédents
 */
export function buildRouteViews(routes: readonly MapRoute[], game_routes: readonly MapRouteGame[], town_day: number, display: MapRoutesDisplay): MapRouteView[] {
    const shown: ReadonlySet<MapRouteKey> = new Set<MapRouteKey>(display.shown);
    const view = (key: MapRouteKey, common_color: MapRouteColor, group: MapRouteGroup, cells: readonly MapRoutePoint[],
                  fields: Pick<MapRouteView, 'label' | 'length' | 'route' | 'game_route'>): MapRouteView => {
        const personal_color: MapRouteColor | undefined = display.colors[key];
        const is_shown: boolean = shown.has(key);
        return {
            ...fields,
            key,
            color: personal_color ?? common_color,
            common_color,
            has_personal_color: personal_color !== undefined,
            cells,
            is_loop: isLoop(cells),
            group,
            shown: is_shown,
            drawn: is_shown
        };
    };

    const mho_views: MapRouteView[] = routes.map((route: MapRoute): MapRouteView => view(
        mapRouteKey('mho', route.id), route.color, routeGroup(route, town_day), route.cells,
        { label: route.label, length: route.length, route, game_route: null }
    ));
    const game_views: MapRouteView[] = game_routes.map((route: MapRouteGame): MapRouteView => view(
        mapRouteKey('game', route.id), gameRouteColor(route), 'game', expandStops(route.stops),
        { label: route.label, length: route.length, route: null, game_route: route }
    ));
    return [...mho_views.sort(compareLabels), ...game_views.sort(compareLabels)];
}

function keyOrder(view: MapRouteView): number {
    return view.route ? view.route.id : Number.MAX_SAFE_INTEGER / 2 + (view.game_route?.id ?? 0);
}

/**
 * Ce que dessine la carte : les tracés dessinés, le tracé choisi au premier plan et les autres atténués.
 * Les voies sont attribuées par identifiant (tracés MHO puis itinéraires du jeu), indépendamment du choix :
 * sélectionner un tracé ne déplace aucune ligne.
 */
export function buildRouteDrawings(views: readonly MapRouteView[], selected: MapRouteKey | null): MapRouteDrawing[] {
    const drawn: MapRouteView[] = views
        .filter((view: MapRouteView): boolean => view.drawn && view.cells.length > 1)
        .sort((view_a: MapRouteView, view_b: MapRouteView): number => keyOrder(view_a) - keyOrder(view_b));
    const lanes: Map<string, number> = assignLanes(drawn);
    const has_selection: boolean = selected !== null && drawn.some((view: MapRouteView): boolean => view.key === selected);
    const drawings: MapRouteDrawing[] = drawn.map((view: MapRouteView): MapRouteDrawing => ({
        key: view.key,
        color: view.color,
        cells: view.cells,
        lane: lanes.get(view.key) ?? 0,
        dashed: view.game_route !== null,
        emphasized: view.key === selected,
        dimmed: has_selection && view.key !== selected,
        label: null
    }));
    // Le tracé choisi en dernier : il passe au-dessus des autres.
    return [
        ...drawings.filter((drawing: MapRouteDrawing): boolean => !drawing.emphasized),
        ...drawings.filter((drawing: MapRouteDrawing): boolean => drawing.emphasized)
    ];
}
