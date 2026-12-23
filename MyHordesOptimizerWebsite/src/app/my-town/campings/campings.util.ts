import { CampingOddsDTO } from '../../_abstract_model/dto/camping-odds.dto';
import { localizedLabel } from '../../_core/utilities/string.utils';
import {
    CampingPlanContentDTO,
    CampingSettingsDTO,
    CampingSpotCamperDTO,
    CampingSpotDTO,
    CampingSpotEquipmentRequestDTO,
    CampingSpotNightDTO,
    MAX_SPOT_CAMPERS,
    POINTS_PER_IMPROVEMENT
} from './campings.types';

/** Au doigt, un appui long distingue le déplacement d'une étiquette du défilement de la page. */
export const DRAG_DELAY: Readonly<{ touch: number; mouse: number }> = { touch: 250, mouse: 0 };

/** Couleur d'une chance de survie, comme dans le détail d'une case. */
export type ChanceTier = 'good' | 'medium' | 'bad';

/** Chance de survie affichée. */
export interface ChanceView {
    readonly value: number;
    readonly tier: ChanceTier;
    /** Points manquants pour le plafond. */
    readonly missing: number;
    /** Libellé du jeu, puis la marge ou ce qui manque pour le plafond. */
    readonly tooltip: string;
}

/** Réglages d'un lieu modifiables d'un bloc. */
export type CampingSpotChanges = Partial<Omit<CampingSpotDTO, 'id' | 'campers'>>;
/** Réglages d'un campeur, hors sa place. */
export type CampingCamperChanges = Partial<Omit<CampingSpotCamperDTO, 'userId'>>;

export function chanceTier(odds: CampingOddsDTO): ChanceTier {
    if (odds.boundedProbability >= 80) {
        return 'good';
    }
    return odds.boundedProbability >= 50 ? 'medium' : 'bad';
}

/**
 * Points qui manquent à un campeur pour atteindre son plafond.
 * @param {CampingOddsDTO} odds Chances.
 * @returns {number} Points manquants, 0 au plafond.
 */
export function missingPoints(odds: CampingOddsDTO): number {
    const max: number = odds.maxProbability ?? 100;
    return odds.boundedProbability >= max ? 0 : Math.max(0, max - odds.probability);
}

/** Points d'un campeur au-delà de son plafond. */
export function spareMargin(odds: CampingOddsDTO): number {
    return Math.max(0, odds.probability - (odds.maxProbability ?? 100));
}

export function chanceView(odds: CampingOddsDTO, locale: string): ChanceView {
    const missing: number = missingPoints(odds);
    return {
        value: odds.boundedProbability,
        tier: chanceTier(odds),
        missing,
        tooltip: `${localizedLabel(odds.label, locale)}\n${missing === 0
            ? $localize`Marge : ${spareMargin(odds)}:margin: %`
            : $localize`Il manque ${missing}:missing: % pour atteindre son plafond de ${odds.maxProbability ?? 100}:max: %`}`
    };
}

/** Points d'aménagement en améliorations (39 points = 7,8). */
export function toImprovements(points: number): number {
    return points / POINTS_PER_IMPROVEMENT;
}

/**
 * Saisie en améliorations convertie en points.
 * @param {string} value Saisie.
 * @returns {number | null} Points, nul pour une saisie vide ou invalide.
 */
export function toPoints(value: string): number | null {
    const improvements: number = Number(value.replace(',', '.'));
    return value.trim() === '' || !Number.isFinite(improvements) || improvements < 0 ? null : Math.round(improvements * POINTS_PER_IMPROVEMENT);
}

/**
 * Places encore libres dans le bâtiment d'un lieu.
 * @param {CampingSpotNightDTO} night Calcul du lieu.
 * @param {number} campers Campeurs vivants du lieu.
 * @returns {number | null} Places libres, nul sans bâtiment ou sans limite.
 */
export function freePlaces(night: CampingSpotNightDTO, campers: number): number | null {
    return night.capacity > 0 ? Math.max(0, night.capacity - campers) : null;
}

/** Lieu d'un campeur, nul s'il n'est pas placé. */
export function spotOfCamper(content: CampingPlanContentDTO, user_id: number): CampingSpotDTO | null {
    return content.spots.find((spot: CampingSpotDTO): boolean => rankOf(spot, user_id) >= 0) ?? null;
}

export function rankOf(spot: CampingSpotDTO, user_id: number): number {
    return spot.campers.findIndex((camper: CampingSpotCamperDTO): boolean => camper.userId === user_id);
}

/** Un lieu accueille-t-il ce campeur ? Il y est déjà, ou il reste de la place dans la limite de l'API. */
export function canHost(spot: CampingSpotDTO, user_id: number): boolean {
    return rankOf(spot, user_id) >= 0 || spot.campers.length < MAX_SPOT_CAMPERS;
}

export function withSettings(content: CampingPlanContentDTO, changes: Partial<CampingSettingsDTO>): CampingPlanContentDTO {
    return { ...content, ...changes };
}

export function withSpot(content: CampingPlanContentDTO, spot_id: number, changes: CampingSpotChanges): CampingPlanContentDTO {
    return mapSpot(content, spot_id, (spot: CampingSpotDTO): CampingSpotDTO => ({ ...spot, ...changes }));
}

export function withoutSpot(content: CampingPlanContentDTO, spot_id: number): CampingPlanContentDTO {
    return { ...content, spots: content.spots.filter((spot: CampingSpotDTO): boolean => spot.id !== spot_id) };
}

export function withCamperSettings(content: CampingPlanContentDTO, user_id: number, changes: CampingCamperChanges): CampingPlanContentDTO {
    const target: CampingSpotDTO | null = spotOfCamper(content, user_id);
    return target === null ? content : mapSpot(content, target.id, (spot: CampingSpotDTO): CampingSpotDTO => ({
        ...spot,
        campers: spot.campers.map((camper: CampingSpotCamperDTO): CampingSpotCamperDTO => camper.userId === user_id ? { ...camper, ...changes } : camper)
    }));
}

/**
 * Place un campeur dans un lieu, avec ses réglages ; il quitte l'ancien.
 * @param {CampingPlanContentDTO} content Contenu du plan.
 * @param {number} user_id Citoyen.
 * @param {number} spot_id Lieu ; disparu ou complet, rien ne change.
 * @param {number | null} rank Rang dans le lieu ; nul = en dernier.
 * @returns {CampingPlanContentDTO} Contenu modifié.
 */
export function withCamperIn(content: CampingPlanContentDTO, user_id: number, spot_id: number, rank: number | null): CampingPlanContentDTO {
    const target: CampingSpotDTO | undefined = content.spots.find((spot: CampingSpotDTO): boolean => spot.id === spot_id);
    if (target === undefined || !canHost(target, user_id)) {
        return content;
    }
    const camper: CampingSpotCamperDTO = spotOfCamper(content, user_id)?.campers.find((candidate: CampingSpotCamperDTO): boolean => candidate.userId === user_id)
        ?? { userId: user_id, tomb: false, objects: null, vest: null, instructions: null };
    return mapSpot(withoutCamper(content, user_id), spot_id, (spot: CampingSpotDTO): CampingSpotDTO => {
        const campers: CampingSpotCamperDTO[] = [...spot.campers];
        campers.splice(rank ?? campers.length, 0, camper);
        return { ...spot, campers };
    });
}

export function withoutCamper(content: CampingPlanContentDTO, user_id: number): CampingPlanContentDTO {
    const target: CampingSpotDTO | null = spotOfCamper(content, user_id);
    return target === null ? content : mapSpot(content, target.id, (spot: CampingSpotDTO): CampingSpotDTO => ({
        ...spot,
        campers: spot.campers.filter((camper: CampingSpotCamperDTO): boolean => camper.userId !== user_id)
    }));
}

/** Range les campeurs d'un lieu ; un ordre qui ne couvre pas exactement ses campeurs (liste changée entre-temps) est ignoré. */
export function withOrder(content: CampingPlanContentDTO, spot_id: number, user_ids: readonly number[]): CampingPlanContentDTO {
    return mapSpot(content, spot_id, (spot: CampingSpotDTO): CampingSpotDTO => {
        const campers: Map<number, CampingSpotCamperDTO> = new Map<number, CampingSpotCamperDTO>(spot.campers
            .map((camper: CampingSpotCamperDTO): [number, CampingSpotCamperDTO] => [camper.userId, camper]));
        const ordered: CampingSpotCamperDTO[] = [...new Set<number>(user_ids)]
            .map((user_id: number): CampingSpotCamperDTO | undefined => campers.get(user_id))
            .filter((camper: CampingSpotCamperDTO | undefined): camper is CampingSpotCamperDTO => camper !== undefined);
        return ordered.length === spot.campers.length && user_ids.length === ordered.length ? { ...spot, campers: ordered } : spot;
    });
}

/** Remplace l'équipement et les consignes de plusieurs lieux ; ceux qui ont disparu sont ignorés. */
export function withEquipment(content: CampingPlanContentDTO, spots: readonly CampingSpotEquipmentRequestDTO[]): CampingPlanContentDTO {
    return spots.reduce((changed: CampingPlanContentDTO, { spotId: spot_id, campers, ...changes }: CampingSpotEquipmentRequestDTO): CampingPlanContentDTO =>
        mapSpot(changed, spot_id, (spot: CampingSpotDTO): CampingSpotDTO => ({
            ...spot, ...changes,
            campers: spot.campers.map((camper: CampingSpotCamperDTO): CampingSpotCamperDTO => ({
                ...camper, ...campers.find((equipment: CampingSpotEquipmentRequestDTO['campers'][number]): boolean => equipment.userId === camper.userId)
            }))
        })), content);
}

function mapSpot(content: CampingPlanContentDTO, spot_id: number, change: (spot: CampingSpotDTO) => CampingSpotDTO): CampingPlanContentDTO {
    return { ...content, spots: content.spots.map((spot: CampingSpotDTO): CampingSpotDTO => spot.id === spot_id ? change(spot) : spot) };
}
