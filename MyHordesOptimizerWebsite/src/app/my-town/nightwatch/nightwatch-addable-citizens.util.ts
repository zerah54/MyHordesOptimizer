import { JobEnum } from '../../_abstract_model/enum/job.enum';
import { NightwatchCitizenStateDTO, NightwatchWatcherDTO } from './nightwatch.types';

/** Citoyen proposé à l'inscription, avec son métier et son risque de mort s'il veillait (nuls s'ils sont inconnus). */
export interface AddableCitizen {
    user_id: number;
    name: string;
    job: JobEnum | null;
    risk: number | null;
}

/**
 * Citoyens pas encore inscrits comme veilleurs : les moins exposés en tête (risque inconnu en dernier), puis par ordre alphabétique.
 * @param {readonly NightwatchCitizenStateDTO[]} citizens Citoyens de la ville.
 * @param {readonly NightwatchWatcherDTO[]} watchers Veilleurs déjà inscrits.
 * @param {string} locale Langue du tri.
 * @param {ReadonlyMap<number, number>} risks Risque de mort de chaque citoyen s'il veillait ; vide = ordre alphabétique seul.
 * @returns {AddableCitizen[]} Citoyens proposables.
 */
export function addableCitizens(citizens: readonly NightwatchCitizenStateDTO[], watchers: readonly NightwatchWatcherDTO[], locale: string,
                                risks: ReadonlyMap<number, number> = new Map<number, number>()): AddableCitizen[] {
    const enrolled: Set<number> = new Set<number>(watchers.map((watcher: NightwatchWatcherDTO): number => watcher.userId));
    return citizens
        .filter((citizen: NightwatchCitizenStateDTO): boolean => !enrolled.has(citizen.userId))
        .map((citizen: NightwatchCitizenStateDTO): AddableCitizen => ({
            user_id: citizen.userId,
            name: citizen.name,
            job: citizen.jobUid === null || citizen.jobUid === undefined ? null : (JobEnum.getByKey<JobEnum>(citizen.jobUid) ?? null),
            risk: risks.get(citizen.userId) ?? null
        }))
        .sort((a: AddableCitizen, b: AddableCitizen): number => {
            const risk_a: number = a.risk ?? Number.POSITIVE_INFINITY;
            const risk_b: number = b.risk ?? Number.POSITIVE_INFINITY;
            if (risk_a !== risk_b) {
                return risk_a < risk_b ? -1 : 1;
            }
            return a.name.localeCompare(b.name, locale, { sensitivity: 'base' });
        });
}
