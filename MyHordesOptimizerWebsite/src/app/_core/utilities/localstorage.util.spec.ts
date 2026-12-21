import { TokenWithMeDTO } from '../../_abstract_model/dto/token-with-me.dto';
import { TokenWithMe } from '../../_abstract_model/types/token-with-me.class';
import { browserStorage, getExternalAppId, getTokenWithMeWithExpirationDate, setExternalAppId, setTokenWithMeWithExpirationDate } from './localstorage.util';

function tokenBody(access_token: string, valid_for_ms: number): TokenWithMeDTO {
    return {
        token: { accessToken: access_token, validFrom: new Date(), validTo: new Date(Date.now() + valid_for_ms) },
        simpleMe: {
            id: 1,
            userName: 'Alice',
            avatar: null,
            townDetails: {
                townId: 1, townX: 0, townY: 0, townMaxX: 40, townMaxY: 40,
                isChaos: false, isDevaste: false, day: 1, townType: 'RNE', hasExternalApi: null
            }
        }
    };
}

describe('browserStorage', (): void => {
    afterEach((): void => {
        vi.unstubAllGlobals();
    });

    it('is the browser localStorage when there is one', (): void => {
        expect(browserStorage()).toBe(localStorage);
    });

    it('is absent during prerendering, and the helpers then neither read nor write', (): void => {
        vi.stubGlobal('localStorage', undefined);

        expect(browserStorage()).toBeNull();
        expect((): void => setExternalAppId('id')).not.toThrow();
        expect(getExternalAppId()).toBeNull();
    });
});

describe('getTokenWithMeWithExpirationDate', (): void => {
    afterEach((): void => {
        localStorage.clear();
        vi.useRealTimers();
    });

    it('réutilise le jeton tant que l\'entrée stockée ne change pas, et suit un nouveau jeton', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('A', 60 * 60 * 1000)));
        const first: TokenWithMe | null = getTokenWithMeWithExpirationDate();

        expect(getTokenWithMeWithExpirationDate()).toBe(first);

        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('B', 60 * 60 * 1000)));
        expect(getTokenWithMeWithExpirationDate()?.token.access_token).toBe('B');

        setTokenWithMeWithExpirationDate();
        expect(getTokenWithMeWithExpirationDate()).toBeNull();
    });

    it('relit la validité à chaque appel', (): void => {
        setTokenWithMeWithExpirationDate(new TokenWithMe(tokenBody('A', 2 * 60 * 1000)));
        expect(getTokenWithMeWithExpirationDate()).not.toBeNull();

        vi.useFakeTimers({ now: Date.now() + 90 * 1000 });
        expect(getTokenWithMeWithExpirationDate()).toBeNull();
    });
});
