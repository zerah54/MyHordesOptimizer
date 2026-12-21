import { computed, Signal, signal, WritableSignal } from '@angular/core';
import { Moment } from 'moment';
import moment from 'moment-timezone/builds/moment-timezone-with-data-10-year-range';

import { EXTERNAL_APP_ID_KEY, ITEMS_KEY, RUINS_KEY, TOKEN_KEY } from '../../_abstract_model/const';
import { ItemDTO } from '../../_abstract_model/dto/item.dto';
import { RuinDTO } from '../../_abstract_model/dto/ruin.dto';
import { TokenWithMeDTO } from '../../_abstract_model/dto/token-with-me.dto';
import { dtoToModelArray, modelToDtoArray } from '../../_abstract_model/types/_common.class';
import { Item } from '../../_abstract_model/types/item.class';
import { Me } from '../../_abstract_model/types/me.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { TokenWithMe } from '../../_abstract_model/types/token-with-me.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { isValidToken } from './token.util';

/**
 * Stockage local du navigateur, absent pendant le prérendu.
 * @returns {Storage | null} `localStorage`, ou `null` hors navigateur.
 */
export function browserStorage(): Storage | null {
    return typeof localStorage === 'undefined' ? null : localStorage;
}

/** État de session en mémoire : dérivé de la dernière réponse de /Authentication/Token, remis à
 * zéro à chaque rechargement de page — jamais persisté, sur le même principe que `observed_town`
 * ci-dessous. Signal (et non simple variable) pour que les consommateurs construits avant la
 * résolution du getMe() initial (ex. HeaderComponent, rendu hors du garde `@if (ready())`) se
 * resynchronisent automatiquement au lieu de rester figés sur leur valeur de construction. */
const current_me: WritableSignal<Me | null> = signal(null);

export function setUser(user: Me | null): void {
    current_me.set(user);
}

export function getUser(): Me | null {
    return current_me();
}

/** Signal en lecture seule pour les composants qui doivent refléter les changements d'utilisateur
 * sans les recopier dans un signal local figé à la construction. */
export const user: Signal<Me | null> = current_me.asReadonly();

export function getUserId(): number | null {
    const user_id: number | undefined = getUser()?.id;
    return user_id ? +user_id : null;
}

export function getExternalAppId(): string | null {
    return browserStorage()?.getItem(EXTERNAL_APP_ID_KEY) ?? null;
}

export function setExternalAppId(id: string | null): void {
    browserStorage()?.setItem(EXTERNAL_APP_ID_KEY, id ? id : '');
}

/** Ville observée (mode observateur) : quand définie, elle remplace la ville du localStorage pour tous les consommateurs de getTown(). Gérée exclusivement par TownContextService. */
const observed_town: WritableSignal<TownDetails | null> = signal(null);

export function setObservedTown(town: TownDetails | null): void {
    observed_town.set(town);
}

const current_town: WritableSignal<TownDetails | null> = signal(null);

export function getTown(): TownDetails | null {
    return observed_town() ?? current_town();
}

export function setTown(town: TownDetails | null): void {
    current_town.set(town);
}

/**
 * Ville du joueur, même quand il en observe une autre. Toute écriture passe par elle : une ville
 * observée est en lecture seule, et une écriture sur elle y déposerait les données du joueur.
 */
export function getOwnTown(): TownDetails | null {
    return current_town();
}

/** Signal en lecture seule, même principe que {@link user} : reflète `observed_town`/`current_town`
 * sans recopie figée à la construction. */
export const town: Signal<TownDetails | null> = computed(() => observed_town() ?? current_town());

/** Fin du jour en cours à Paris : expiration des caches du catalogue (objets, ruines). */
export function endOfParisDay(): Moment {
    return moment().utc().tz('Europe/Paris').endOf('day');
}

export function getItemsWithExpirationDate(): Item[] {
    const local_storage: string | null = browserStorage()?.getItem(ITEMS_KEY) || '';
    const element_with_expiration: ElementWithExpiration<ItemDTO[]> = local_storage ? JSON.parse(local_storage) : undefined;
    if (!element_with_expiration || moment(element_with_expiration.expire_at).isBefore(moment())) {
        return [];
    } else {
        return dtoToModelArray(Item, element_with_expiration.element);
    }
}

export function setItemsWithExpirationDate(items: Item[]): void {
    const element_with_expiration: ElementWithExpiration<ItemDTO[] | null> = {
        expire_at: endOfParisDay(),
        element: modelToDtoArray(items)
    };
    setCacheEntry(ITEMS_KEY, element_with_expiration);
}

export function getRuinsWithExpirationDate(): Ruin[] {
    const local_storage: string | null = browserStorage()?.getItem(RUINS_KEY) || '';
    const element_with_expiration: ElementWithExpiration<RuinDTO[]> = local_storage ? JSON.parse(local_storage) : undefined;
    if (!element_with_expiration || moment(element_with_expiration.expire_at).isBefore(moment())) {
        return [];
    } else {
        return dtoToModelArray(Ruin, element_with_expiration.element);
    }
}

export function setRuinsWithExpirationDate(items: Ruin[]): void {
    const element_with_expiration: ElementWithExpiration<RuinDTO[] | null> = {
        expire_at: endOfParisDay(),
        element: modelToDtoArray(items)
    };
    setCacheEntry(RUINS_KEY, element_with_expiration);
}


/** Dernier jeton lu, réutilisé tant que l'entrée stockée ne change pas (lu à chaque requête HTTP). */
let token_cache: { raw: string, token: TokenWithMe | null } | null = null;

export function getTokenWithMeWithExpirationDate(): TokenWithMe | null {
    const local_storage: string = browserStorage()?.getItem(TOKEN_KEY) || '';
    if (!local_storage) return null;
    if (token_cache?.raw !== local_storage) {
        const element_with_expiration: ElementWithExpiration<TokenWithMeDTO> | null = JSON.parse(local_storage);
        token_cache = { raw: local_storage, token: element_with_expiration ? new TokenWithMe(element_with_expiration.element) : null };
    }
    // Validité relue à chaque appel : elle dépend de l'heure
    return token_cache.token && isValidToken(token_cache.token) ? token_cache.token : null;
}

export function setTokenWithMeWithExpirationDate(token?: TokenWithMe): void {
    if (token) {
        const element_with_expiration: ElementWithExpiration<TokenWithMeDTO | null> = {
            expire_at: moment(token.token.valid_to),
            element: token.modelToDto()
        };
        setCacheEntry(TOKEN_KEY, element_with_expiration);
    } else {
        browserStorage()?.removeItem(TOKEN_KEY);
    }
}

/**
 * Écrit une entrée de cache. Quota dépassé ou stockage refusé : l'entrée est abandonnée et la donnée reste servie sans être
 * gardée, au lieu de faire échouer l'appel qui l'a obtenue.
 * @param {string} key Clé.
 * @param {unknown} value Valeur, sérialisée en JSON.
 */
function setCacheEntry(key: string, value: unknown): void {
    const storage: Storage | null = browserStorage();
    if (!storage) {
        return;
    }
    try {
        storage.setItem(key, JSON.stringify(value));
    } catch (error: unknown) {
        storage.removeItem(key);
        console.warn(`Cache ${key} non enregistré`, error);
    }
}

interface ElementWithExpiration<T> {
    expire_at: Moment;
    element: T;
}
