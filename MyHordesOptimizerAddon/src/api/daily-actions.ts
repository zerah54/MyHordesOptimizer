import { state } from '../state';
import { fetcher } from '../utils/fetch';
import { addError } from '../utils/notifications';
import { getCurrentTownDay } from '../utils/page';
import { convertResponsePromiseToError } from '../utils/version';

export function saveDailyAction(actionKey: string, done: boolean | undefined) {
    if (done === undefined) return;

    /** L'horloge du jeu fait foi : `mh_user` peut dater de la veille juste après le changement de jour */
    const day: number | undefined = getCurrentTownDay() ?? state.mh_user.townDetails?.day;
    return new Promise<void>((resolve, reject) => {
        fetcher(state.api_url + `/town/${state.mh_user.townDetails?.townId}/user/${state.mh_user.id}/dailyAction/${actionKey}?day=${day}`,
                {
                    method: done ? 'POST' : 'DELETE',
                }, { wait_for_token: true })
            .then((response) => {
                if (response.status === 200) {
                    return response.json();
                } else {
                    return convertResponsePromiseToError(response);
                }
            })
            .then(() => {
                resolve();
            })
            .catch((error) => {
                addError(error);
                reject(error);
            });
    });
}
