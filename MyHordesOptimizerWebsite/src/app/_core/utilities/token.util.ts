import moment from 'moment';

import { TokenWithMe } from '../../_abstract_model/types/token-with-me.class';

/** Marge avant l'expiration : un jeton qui expire pendant l'appel serait refusé (401) */
const TOKEN_EXPIRY_MARGIN_SECONDS: number = 60;

export function isValidToken(token: TokenWithMe | null): boolean {

    // TODO rajouter une vérification si on n'est pas le même jour que le token ET qu'il est plus de minuit 20
    if (!token || !token.token.valid_to || moment(token.token.valid_to).subtract(TOKEN_EXPIRY_MARGIN_SECONDS, 'seconds').isBefore(moment())) {
        return false;
    }
    return true;
}
