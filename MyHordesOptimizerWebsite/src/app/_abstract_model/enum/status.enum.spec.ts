import { StatusEnum } from './status.enum';

describe('StatusEnum', (): void => {
    it('états dans l’ordre du jeu (fixtures CitizenStatusDataService), la goule en dernier', (): void => {
        expect(StatusEnum.getAllValues<StatusEnum>().map((status: StatusEnum): string => status.key)).toEqual([
            'clean', 'hasdrunk', 'haseaten', 'camper', 'immune', 'hsurvive', 'tired', 'terror', 'thirst1', 'thirst2', 'drugged', 'addict',
            'infection', 'drunk', 'hungover', 'wound1', 'wound2', 'wound3', 'wound4', 'wound5', 'wound6', 'healed', 'hydrated', 'sober', 'ghoul'
        ]);
    });
});
