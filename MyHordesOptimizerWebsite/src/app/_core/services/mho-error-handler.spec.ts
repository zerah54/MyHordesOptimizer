import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';
import type { MockedObject } from 'vitest';

import { MhoErrorHandler } from './mho-error-handler';

describe('MhoErrorHandler', (): void => {
    let delegate: MockedObject<ErrorHandler>;
    let handler: MhoErrorHandler;

    beforeEach((): void => {
        delegate = { handleError: vi.fn().mockName('ErrorHandler.handleError') } as unknown as MockedObject<ErrorHandler>;
        handler = new MhoErrorHandler(delegate);
    });

    it('ne transmet pas une erreur HTTP', (): void => {
        vi.spyOn(console, 'error').mockImplementation((): void => undefined);

        handler.handleError(new HttpErrorResponse({ status: 401, url: '/Authentication/Token?userKey=secret' }));

        expect(delegate.handleError).not.toHaveBeenCalled();
    });

    it('transmet les autres erreurs', (): void => {
        const error: Error = new Error('boom');

        handler.handleError(error);

        expect(delegate.handleError).toHaveBeenCalledWith(error);
    });
});
