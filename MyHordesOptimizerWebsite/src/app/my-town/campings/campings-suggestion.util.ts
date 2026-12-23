import {
    CampingCamperNightDTO,
    CampingHint,
    CampingNightDTO,
    CampingSpotCamperDTO,
    CampingSpotDTO,
    CampingSpotEquipmentDTO,
    CampingSpotEquipmentRequestDTO,
    CampingSpotNightDTO,
    CampingStockDTO,
    CampingSuggestionDTO
} from './campings.types';

/** Limite de l'API pour les consignes d'un lieu. */
export const MAX_INSTRUCTIONS_LENGTH: number = 500;

/** Équipement actuel et proposé d'un lieu. */
export interface SpotSuggestion {
    readonly spot: CampingSpotDTO;
    readonly before: CampingSpotNightDTO | null;
    readonly after: CampingSpotNightDTO;
    /** À enregistrer, consignes déduites comprises. */
    readonly equipment: CampingSpotEquipmentRequestDTO;
    /** L'équipement change (les consignes seules ne comptent pas). */
    readonly is_changed: boolean;
}

/** Consigne à écrire dans le plan. */
export function hintText(hint: CampingHint): string {
    switch (hint) {
        case 'DefenseObjectsFirst':
            return $localize`Installation d'OD en premier`;
        case 'DefenseObjectsLast':
            return $localize`Installation d'OD en dernier`;
        case 'LastTakesTomb':
            return $localize`C'est le dernier à se coucher qui prend la tombe`;
        case 'LastTakesObjects':
            return $localize`C'est le dernier à se coucher qui prend l'ODC`;
        case 'LastTakesTombAndObjects':
            return $localize`C'est le dernier à se coucher qui prend l'ODC et la tombe`;
    }
}

const HINTS: readonly CampingHint[] = ['DefenseObjectsFirst', 'DefenseObjectsLast', 'LastTakesTomb', 'LastTakesObjects', 'LastTakesTombAndObjects'];

/** Consignes déduites qui ne sont pas encore dans celles du lieu. */
export function missingHints(instructions: string | null, hints: readonly CampingHint[]): CampingHint[] {
    const lines: ReadonlySet<string> = new Set<string>(linesOf(instructions));
    return hints.filter((hint: CampingHint): boolean => !lines.has(hintText(hint)));
}

/**
 * Met à jour les consignes déduites d'un lieu, une par ligne ; celles écrites à la main restent.
 * @param {string | null} instructions Consignes actuelles.
 * @param {readonly CampingHint[]} hints Consignes déduites du plan.
 * @returns {string | null} Consignes à jour ; celles qui dépasseraient la limite de l'API ne sont pas ajoutées.
 */
export function withHints(instructions: string | null, hints: readonly CampingHint[]): string | null {
    const known: ReadonlySet<string> = new Set<string>(HINTS.map(hintText));
    const kept: string[] = linesOf(instructions).filter((line: string): boolean => !known.has(line));
    const updated: string = [...kept, ...hints.map(hintText)].join('\n');
    return (updated.length <= MAX_INSTRUCTIONS_LENGTH ? updated : kept.join('\n')) || null;
}

/** Objets de la ville : sacs, coffres, banque et carte. */
export function townObjects(stock: CampingStockDTO): number {
    return stock.bags + stock.chests + stock.bank + stock.map;
}

/** Objets qui peuvent servir cette nuit : ceux de la ville, ou plus si le plan en prévoit davantage. */
export function availableObjects(stock: CampingStockDTO): number {
    return Math.max(stock.planned, townObjects(stock));
}

/**
 * Compare une proposition au plan dont elle part.
 * @param {CampingSuggestionDTO} suggestion Proposition.
 * @param {readonly CampingSpotDTO[]} spots Lieux du plan.
 * @param {CampingNightDTO | null} night Calcul du plan.
 * @returns {SpotSuggestion[]} Lieux concernés, dans l'ordre du plan.
 */
export function compareSuggestion(suggestion: CampingSuggestionDTO, spots: readonly CampingSpotDTO[], night: CampingNightDTO | null): SpotSuggestion[] {
    return suggestion.spots.flatMap((equipment: CampingSpotEquipmentDTO): SpotSuggestion[] => {
        const ofSpot: (candidate: CampingSpotNightDTO) => boolean = (candidate: CampingSpotNightDTO): boolean => candidate.spotId === equipment.spotId;
        const spot: CampingSpotDTO | undefined = spots.find((candidate: CampingSpotDTO): boolean => candidate.id === equipment.spotId);
        const after: CampingSpotNightDTO | undefined = suggestion.night.spots.find(ofSpot);
        return spot === undefined || after === undefined ? [] : [{
            spot, after,
            before: night?.spots.find(ofSpot) ?? null,
            equipment: { ...equipment, instructions: withHints(spot.instructions, after.hints) },
            is_changed: spot.improvements !== equipment.improvements || spot.defenseObjects !== equipment.defenseObjects
                || equipment.campers.some((camper: CampingSpotEquipmentDTO['campers'][number]): boolean => {
                    const current: CampingSpotCamperDTO | undefined = spot.campers.find((candidate: CampingSpotCamperDTO): boolean => candidate.userId === camper.userId);
                    return current?.tomb !== camper.tomb || current.objects !== camper.objects;
                })
        }];
    });
}

/** Objets de camping prévus dans un lieu. */
export function spotCampItems(night: CampingSpotNightDTO | null): number {
    return (night?.campers ?? []).reduce((total: number, camper: CampingCamperNightDTO): number => total + (camper.isDead ? 0 : camper.objects), 0);
}

function linesOf(text: string | null): string[] {
    return (text ?? '').split('\n').map((line: string): string => line.trim()).filter((line: string): boolean => line !== '');
}
