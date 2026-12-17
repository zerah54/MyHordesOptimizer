import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { type Mock, vi } from 'vitest';

import { AppVersionService } from './app-version.service';
import { SnackbarService } from './snackbar.service';

describe('AppVersionService', (): void => {
    let service: AppVersionService;
    let snackbar: { persistentActionSnackbar: Mock };
    let action$: Subject<void>;
    let dismissed$: Subject<{ dismissedByAction: boolean }>;
    let fetchMock: Mock;
    const originalFetch: typeof fetch = globalThis.fetch;

    function setCurrentBundle(name: string | null): void {
        document.head.querySelectorAll('script[data-test]').forEach((s: Element): void => s.remove());
        if (name !== null) {
            const script: HTMLScriptElement = document.createElement('script');
            script.setAttribute('data-test', '1');
            script.setAttribute('src', name);
            document.head.appendChild(script);
        }
    }

    function respondWith(html: string, ok: boolean = true): void {
        fetchMock.mockResolvedValue({ ok, text: (): Promise<string> => Promise.resolve(html) });
    }

    function indexWith(bundle: string): string {
        return `<html><script src="${bundle}" type="module"></script></html>`;
    }

    beforeEach((): void => {
        vi.useFakeTimers();
        action$ = new Subject<void>();
        dismissed$ = new Subject<{ dismissedByAction: boolean }>();
        snackbar = {
            persistentActionSnackbar: vi.fn().mockReturnValue({
                onAction: (): Subject<void> => action$,
                afterDismissed: (): Subject<{ dismissedByAction: boolean }> => dismissed$
            })
        };
        fetchMock = vi.fn();
        globalThis.fetch = fetchMock as unknown as typeof fetch;
        TestBed.configureTestingModule({ providers: [{ provide: SnackbarService, useValue: snackbar }] });
        service = TestBed.inject(AppVersionService);
        vi.spyOn(service as unknown as { reload: () => void }, 'reload').mockImplementation((): void => undefined);
    });

    afterEach((): void => {
        vi.useRealTimers();
        globalThis.fetch = originalFetch;
        setCurrentBundle(null);
    });

    it('does nothing when the current bundle is not hashed', async (): Promise<void> => {
        setCurrentBundle('main.js');
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('stays silent when the deployed bundle is identical', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        respondWith(indexWith('main-ABCD1234.js'));
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(fetchMock).toHaveBeenCalledWith('index.csr.html', { cache: 'no-store' });
        expect(snackbar.persistentActionSnackbar).not.toHaveBeenCalled();
    });

    it('shows the snackbar once when the deployed bundle differs, then stops checking', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        respondWith(indexWith('main-ZZZZ9999.js'));
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(snackbar.persistentActionSnackbar).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(30 * 60 * 1000);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('reloads the page when the action is clicked', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        respondWith(indexWith('main-ZZZZ9999.js'));
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        action$.next();
        expect((service as unknown as { reload: Mock }).reload).toHaveBeenCalled();
    });

    it('ignores scripts whose name only contains main-', async (): Promise<void> => {
        setCurrentBundle('domain-ABCD1234.js');
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('does not check on the interval while the tab is hidden', async (): Promise<void> => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: (): DocumentVisibilityState => 'hidden' });
        try {
            setCurrentBundle('main-ABCD1234.js');
            respondWith(indexWith('main-ABCD1234.js'));
            service.init();
            await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
            expect(fetchMock).not.toHaveBeenCalled();
        } finally {
            delete (document as unknown as Record<string, unknown>)['visibilityState'];
        }
    });

    it('checks when the tab becomes visible', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        respondWith(indexWith('main-ABCD1234.js'));
        service.init();
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('stays silent on network error, non-OK response or missing pattern, and retries later', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        service.init();
        fetchMock.mockRejectedValueOnce(new Error('offline'));
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        respondWith(indexWith('main-ZZZZ9999.js'), false);
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        respondWith('<html>no bundle</html>');
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(fetchMock).toHaveBeenCalledTimes(3);
        expect(snackbar.persistentActionSnackbar).not.toHaveBeenCalled();
    });

    it('does not run two checks in parallel', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        fetchMock.mockReturnValue(new Promise((): void => undefined));
        service.init();
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    describe('isChunkLoadError', (): void => {
        it.each([
            'Failed to fetch dynamically imported module: x',
            'Importing a module script failed.',
            'ChunkLoadError'
        ])('detects "%s"', (message: string): void => {
            expect(AppVersionService.isChunkLoadError(new Error(message))).toBe(true);
        });

        it('ignores other errors', (): void => {
            expect(AppVersionService.isChunkLoadError(new Error('boom'))).toBe(false);
            expect(AppVersionService.isChunkLoadError(undefined)).toBe(false);
        });
    });

    it('shows the snackbar again on the next check when it was dismissed without action', async (): Promise<void> => {
        setCurrentBundle('main-ABCD1234.js');
        respondWith(indexWith('main-WXYZ9876.js'));
        service.init();
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        dismissed$.next({ dismissedByAction: false });
        await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
        expect(snackbar.persistentActionSnackbar).toHaveBeenCalledTimes(2);
    });

    it('notifyUpdate shows the snackbar only once', (): void => {
        service.notifyUpdate();
        service.notifyUpdate();
        expect(snackbar.persistentActionSnackbar).toHaveBeenCalledTimes(1);
    });
});
