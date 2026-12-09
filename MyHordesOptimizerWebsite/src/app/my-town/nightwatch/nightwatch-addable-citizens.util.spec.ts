import { NightwatchCitizenStateDTO, NightwatchWatcherDTO } from './nightwatch.types';
import { AddableCitizen, addableCitizens } from './nightwatch-addable-citizens.util';

/**
 * Citoyen de l'état sans statut.
 * @param {number} user_id Citoyen.
 * @param {string} name Nom.
 * @returns {NightwatchCitizenStateDTO} Citoyen.
 */
function citizen(user_id: number, name: string, job_uid: string | null = null): NightwatchCitizenStateDTO {
    return {
        userId: user_id, name, jobUid: job_uid, isShunned: false, isGhoul: false, isDrugged: false, isDrunk: false, isThirsty: false, isImmune: false, isTerrorised: false,
        isDehydrated: false, isAddict: false, isInfected: false, isHungOver: false, isWounded: false, isHealed: false, bag: {}, bagBroken: {}, chest: {}, chestBroken: {}
    };
}

describe('addableCitizens', (): void => {
    const citizens: NightwatchCitizenStateDTO[] = [citizen(1, 'Chloé'), citizen(2, 'alice'), citizen(3, 'Bob'), citizen(4, 'Denis')];
    const enrolled: NightwatchWatcherDTO[] = [{ userId: 4, statuses: [], items: {} }];

    it('sans risques : inscrits écartés, ordre alphabétique, risque inconnu', (): void => {
        const addable: AddableCitizen[] = addableCitizens(citizens, enrolled, 'fr');
        expect(addable.map((candidate: AddableCitizen): string => candidate.name)).toEqual(['alice', 'Bob', 'Chloé']);
        expect(addable.every((candidate: AddableCitizen): boolean => candidate.risk === null)).toBe(true);
    });

    it('avec risques : les moins exposés en tête, puis ordre alphabétique ; risque absent en dernier', (): void => {
        const risks: ReadonlyMap<number, number> = new Map<number, number>([[1, 0.08], [2, 0.28], [3, 0.08]]);
        const addable: AddableCitizen[] = addableCitizens([...citizens, citizen(5, 'Aaron')], enrolled, 'fr', risks);
        expect(addable.map((candidate: AddableCitizen): string => candidate.name)).toEqual(['Bob', 'Chloé', 'alice', 'Aaron']);
        expect(addable.map((candidate: AddableCitizen): number | null => candidate.risk)).toEqual([0.08, 0.08, 0.28, null]);
    });

    it('tri alphabétique ou par métier (alphabétique à métier égal, métier inconnu en dernier)', (): void => {
        const risks: ReadonlyMap<number, number> = new Map<number, number>([[1, 0.01], [2, 0.5]]);
        const by_job: AddableCitizen[] = addableCitizens(
            [citizen(1, 'Chloé', 'shield'), citizen(2, 'alice'), citizen(3, 'Bob', 'shield'), citizen(5, 'Aaron', 'tamer')], [], 'fr', risks, 'job');
        expect(by_job.map((candidate: AddableCitizen): string => candidate.name)).toEqual(['Aaron', 'Bob', 'Chloé', 'alice']);
        expect(addableCitizens(citizens, enrolled, 'fr', risks, 'name').map((candidate: AddableCitizen): string => candidate.name))
            .toEqual(['alice', 'Bob', 'Chloé']);
    });

    it('ordre inversé : clé principale inversée, inconnus toujours en dernier, départage par nom toujours croissant', (): void => {
        const risks: ReadonlyMap<number, number> = new Map<number, number>([[1, 0.08], [2, 0.28], [3, 0.08]]);
        const by_risk: AddableCitizen[] = addableCitizens([...citizens, citizen(5, 'Aaron')], enrolled, 'fr', risks, 'risk', true);
        expect(by_risk.map((candidate: AddableCitizen): string => candidate.name)).toEqual(['alice', 'Bob', 'Chloé', 'Aaron']);
        expect(addableCitizens(citizens, enrolled, 'fr', risks, 'name', true).map((candidate: AddableCitizen): string => candidate.name))
            .toEqual(['Chloé', 'Bob', 'alice']);
        const by_job: AddableCitizen[] = addableCitizens(
            [citizen(1, 'Chloé', 'shield'), citizen(2, 'alice'), citizen(3, 'Bob', 'shield'), citizen(5, 'Aaron', 'tamer')], [], 'fr', risks, 'job', true);
        expect(by_job.map((candidate: AddableCitizen): string => candidate.name)).toEqual(['Bob', 'Chloé', 'Aaron', 'alice']);
    });
});
