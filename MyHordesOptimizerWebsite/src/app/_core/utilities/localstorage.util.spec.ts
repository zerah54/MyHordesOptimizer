import { browserStorage, getExternalAppId, setExternalAppId } from './localstorage.util';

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
