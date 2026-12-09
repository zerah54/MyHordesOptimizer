import { JobEnum } from '../../_abstract_model/enum/job.enum';
import { NightwatchCitizenStateDTO, NightwatchWatcherDTO } from './nightwatch.types';

/** Citoyen proposé à l'inscription, avec son métier et son risque de mort s'il veillait (nuls s'ils sont inconnus). */
export interface AddableCitizen {
    user_id: number;
    name: string;
    job: JobEnum | null;
    risk: number | null;
}

/** Ordre de la liste d'ajout : alphabétique, par métier ou par risque de mort. */
export type AddableCitizenSort = 'name' | 'job' | 'risk';

/**
 * Citoyens pas encore inscrits comme veilleurs, triés selon `sort` puis par ordre alphabétique (métier ou risque inconnu en dernier).
 * @param {readonly NightwatchCitizenStateDTO[]} citizens Citoyens de la ville.
 * @param {readonly NightwatchWatcherDTO[]} watchers Veilleurs déjà inscrits.
 * @param {string} locale Langue du tri.
 * @param {ReadonlyMap<number, number>} risks Risque de mort de chaque citoyen s'il veillait.
 * @param {AddableCitizenSort} sort Ordre voulu.
 * @param {boolean} reversed Inverse la clé principale ; inconnus en dernier et départage par nom inchangés.
 * @returns {AddableCitizen[]} Citoyens proposables.
 */
export function addableCitizens(citizens: readonly NightwatchCitizenStateDTO[], watchers: readonly NightwatchWatcherDTO[], locale: string,
                                risks: ReadonlyMap<number, number> = new Map<number, number>(), sort: AddableCitizenSort = 'risk',
                                reversed: boolean = false): AddableCitizen[] {
    const direction: number = reversed ? -1 : 1;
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
            if (sort === 'risk') {
                const risk_a: number = a.risk ?? Number.POSITIVE_INFINITY;
                const risk_b: number = b.risk ?? Number.POSITIVE_INFINITY;
                if (risk_a !== risk_b) {
                    if (a.risk === null || b.risk === null) {
                        return a.risk === null ? 1 : -1;
                    }
                    return (risk_a < risk_b ? -1 : 1) * direction;
                }
            } else if (sort === 'job' && a.job !== b.job) {
                if (a.job === null || b.job === null) {
                    return a.job === null ? 1 : -1;
                }
                return a.job.value.label.localeCompare(b.job.value.label, locale, { sensitivity: 'base' }) * direction;
            } else if (sort === 'name') {
                return a.name.localeCompare(b.name, locale, { sensitivity: 'base' }) * direction;
            }
            return a.name.localeCompare(b.name, locale, { sensitivity: 'base' });
        });
}
