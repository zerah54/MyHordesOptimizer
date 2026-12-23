import { HttpContext, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { defer, finalize, map, Observable, of, shareReplay } from 'rxjs';

import { BYPASS_ERROR, BYPASS_LOADING, SKIP_AUTH } from '../../_core/services/http-context-tokens';
import { getExternalAppId, setTokenWithMeWithExpirationDate, setTown, setUser } from '../../_core/utilities/localstorage.util';
import { TokenWithMeDTO } from '../dto/token-with-me.dto';
import { Me } from '../types/me.class';
import { TokenWithMe } from '../types/token-with-me.class';
import { GlobalService } from './_global.service';

/** Obtention de jeton en cours, pour une clé donnée. */
interface TokenRequest {
    readonly user_key: string | null;
    readonly token: Observable<TokenWithMe>;
}

@Injectable({ providedIn: 'root' })
export class AuthenticationService extends GlobalService {

    /** Obtention en cours, partagée par tous les appelants de la même clé ; remise à zéro quand elle se termine. */
    private refreshing: TokenRequest | null = null;

    public getMe(): Observable<Me | null> {
        return defer((): Observable<Me | null> => {
            if (getExternalAppId()) {
                return this.getToken().pipe(map((token: TokenWithMe): Me | null => token.simple_me));
            }
            setUser(null);
            setTown(null);
            return of(null);
        });
    }

    /**
     * Obtient un jeton neuf. Une obtention déjà en cours pour la même clé est rejointe : plusieurs requêtes qui trouvent le
     * jeton expiré n'en demandent qu'un. Elle garde alors les options du premier appelant.
     * @param {boolean} [silent] Ne remonte aucun message à l'utilisateur si la clef est refusée
     * @param {boolean} [bypass_loading] N'affiche pas le voile de chargement (rafraîchissement en arrière-plan)
     */
    public getToken(silent?: boolean, bypass_loading?: boolean): Observable<TokenWithMe> {
        const user_key: string | null = getExternalAppId();
        if (this.refreshing?.user_key === user_key) {
            return this.refreshing.token;
        }
        const request: TokenRequest = {
            user_key,
            token: this.requestToken(user_key, !!silent, !!bypass_loading).pipe(
                finalize((): void => {
                    if (this.refreshing === request) {
                        this.refreshing = null;
                    }
                }),
                shareReplay({ bufferSize: 1, refCount: false })
            )
        };
        this.refreshing = request;
        return request.token;
    }

    private requestToken(user_key: string | null, silent: boolean, bypass_loading: boolean): Observable<TokenWithMe> {
        const context: HttpContext = new HttpContext()
            .set(BYPASS_LOADING, bypass_loading)
            .set(BYPASS_ERROR, silent)
            .set(SKIP_AUTH, true);
        return this.http.post<TokenWithMeDTO>(this.API_URL + '/Authentication/Token', { userKey: user_key }, { context, observe: 'response' })
            .pipe(map((response: HttpResponse<TokenWithMeDTO>): TokenWithMe => {
                const token_with_me: TokenWithMe = new TokenWithMe(response.body);
                setUser(token_with_me.simple_me);
                setTown(token_with_me.simple_me.town_details);
                setTokenWithMeWithExpirationDate(token_with_me);
                return token_with_me;
            }));
    }
}
