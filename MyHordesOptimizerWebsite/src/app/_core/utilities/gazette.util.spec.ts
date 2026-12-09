import { TownGazetteDayDTO } from '../../_abstract_model/dto/town-gazette-day.dto';
import { nightOfPlanDay, PastNight } from './gazette.util';

function gazetteDay(day: number, attack: number | null, defense: number | null): TownGazetteDayDTO {
    return { day, attack, defense, waterLost: null, captured: false, evolutions: [], evolutionsSinceDay: null, built: null, destroyed: null, regenDirection: null, regenLevel: null, regenRate: null, deaths: [] };
}

describe('nightOfPlanDay', (): void => {
    it('lit la gazette du jour suivant', (): void => {
        const night: PastNight = nightOfPlanDay([gazetteDay(5, 1, 2), gazetteDay(6, 412, 455)], 5);

        expect(night).toEqual({ attack: 412, defense: 455 });
    });

    it('renvoie des nuls quand la gazette du jour suivant a une attaque et une défense nulles', (): void => {
        expect(nightOfPlanDay([gazetteDay(6, null, null)], 5)).toEqual({ attack: null, defense: null });
    });

    it('renvoie des nuls sans gazette du jour suivant', (): void => {
        expect(nightOfPlanDay([gazetteDay(5, 1, 2)], 5)).toEqual({ attack: null, defense: null });
    });
});
