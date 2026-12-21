import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mho_store_notifications_id } from '../config/constants';
import { state } from '../state';
import { createMhoHeaderSpace } from './header-space';
import { createStoreNotificationsBtn } from './store-notifications';

/** `texts.ts` appelle `getScriptInfo()` au chargement : absent en jsdom. */
vi.mock('../utils/version', () => ({
    convertResponsePromiseToError: (): Promise<never> => Promise.reject(new Error('mock')),
    getErrorFromApi: (error: unknown): unknown => error,
    isScriptVersionLastVersion: (): boolean => true,
    isNewVersion: (): boolean => false,
    toggleNewChangelog: (): undefined => undefined,
    toggleNewVersion: (): undefined => undefined,
    getOrigin: (): string => 'script',
    isScript: (): boolean => true,
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' }),
    getChangelog: (): string => ''
}));

/** Laisse passer le rappel du MutationObserver */
function flushObservers(): Promise<void> {
    return new Promise<void>((resolve: () => void): void => { setTimeout(resolve, 0); });
}

function pushGameNotification(): void {
    const notification: HTMLDivElement = document.createElement('div');
    notification.textContent = 'Notification du jeu';
    (document.getElementById('notifications') as HTMLElement).appendChild(notification);
}

describe('createStoreNotificationsBtn', () => {
    beforeEach(() => {
        document.body.innerHTML = '<div id="header"><div id="postbox"><img></div></div><div id="notifications"></div><div id="post-office"></div>';
        createMhoHeaderSpace();
        state.mh_notifications = [];
        state.mho_parameters = { store_notifications: true } as typeof state.mho_parameters;
    });

    it('ne stocke qu\'une fois une notification quand le bouton est recréé', async (): Promise<void> => {
        createStoreNotificationsBtn();
        (document.getElementById(mho_store_notifications_id) as HTMLElement).remove();
        createStoreNotificationsBtn();

        pushGameNotification();
        await flushObservers();

        expect(document.getElementById(mho_store_notifications_id)).not.toBeNull();
        expect(state.mh_notifications).toHaveLength(1);
    });

    it('ne stocke plus rien une fois l\'option décochée', async (): Promise<void> => {
        createStoreNotificationsBtn();
        state.mho_parameters = { store_notifications: false } as typeof state.mho_parameters;
        createStoreNotificationsBtn();

        pushGameNotification();
        await flushObservers();

        expect(document.getElementById(mho_store_notifications_id)).toBeNull();
        expect(state.mh_notifications).toHaveLength(0);
    });
});
