import { TownGazetteDayDTO } from '../../_abstract_model/dto/town-gazette-day.dto';

export interface PastNight {
    attack: number | null;
    defense: number | null;
}

/**
 * Nuit survenue à la fin d'un jour de plan : elle est consignée dans la gazette du jour suivant.
 * @param {readonly TownGazetteDayDTO[]} days Gazette de la ville.
 * @param {number} day Jour de plan.
 * @returns {PastNight} Attaque et défense réelles, nulles si la gazette est absente.
 */
export function nightOfPlanDay(days: readonly TownGazetteDayDTO[], day: number): PastNight {
    const gazette: TownGazetteDayDTO | undefined = days.find((entry: TownGazetteDayDTO): boolean => entry.day === day + 1);
    return { attack: gazette?.attack ?? null, defense: gazette?.defense ?? null };
}
