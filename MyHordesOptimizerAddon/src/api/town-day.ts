import { state } from '../state';
import { waitForElement } from '../utils/dom-wait';
import { getCurrentTownDay } from '../utils/page';
import { getToken } from './token';

/** Jour affiché par l'horloge du jeu, un widget React rendu après le reste de la page */
const town_day_selector: string = '.game-clock .day-number';
/** Délai laissé à l'horloge pour s'afficher avant de redemander le jour à l'API */
const town_clock_wait_ms: number = 3000;
/** Une attente par appel : une clé partagée remplacerait l'attente d'un appel encore en cours */
let town_day_wait_count: number = 0;

/**
 * Jour de ville courant, pour une requête qui le porte : l'horloge du jeu fait foi.
 * Sans horloge à l'appel, on l'attend un peu ; toujours rien, on rafraîchit `mh_user` (jeton forcé) :
 * celui en mémoire peut dater de la veille, le jeton restant valide après le changement de jour.
 * @return {Promise<number | undefined>}    `undefined` hors ville
 */
export function resolveCurrentTownDay(): Promise<number | undefined> {
    const page_day: number | null = getCurrentTownDay();
    if (page_day !== null) return Promise.resolve(page_day);

    return new Promise<number | undefined>((resolve: (day: number | undefined) => void): void => {
        const refreshFromApi = (): void => {
            getToken(true)
                .catch((): void => undefined)
                .then((): void => resolve(getCurrentTownDay() ?? state.mh_user?.townDetails?.day));
        };
        town_day_wait_count++;
        waitForElement(`town-day:${town_day_wait_count}`, town_day_selector, (): void => {
            const day: number | null = getCurrentTownDay();
            if (day === null) {
                refreshFromApi();
            } else {
                resolve(day);
            }
        }, { timeout_ms: town_clock_wait_ms, onTimeout: refreshFromApi });
    });
}
