import { state } from '../state';
import { shouldRefreshMe } from './page';

export function isTouchScreen() {
    return 'ontouchstart' in window || navigator.msMaxTouchPoints;
}

/** Calcule le nombre de zombies qui vont mourir par désespoir */

export function calculateDespairDeaths(nb_killed_zombies) {
    return Math.floor(Math.max(0, (nb_killed_zombies - 1) / 2));
}


export function fixMhCompiledImg(img) {
    if (!img) return;
    return img.replace(/\/(\w+)\.(\w+)\.(\w+)/, '/$1.$3');
}


/** Le jeton est accepté par l'API : présent et non expiré, même si la ville ou le jour affichés ont changé depuis */
export function hasUnexpiredToken(): boolean {
    if (!state.token || !state.token.token || !state.token.token.accessToken) return false;
    return Date.now() < new Date(state.token.token.validTo).getTime();
}

/** Le jeton n'a pas à être renouvelé : non expiré, et à jour de la ville et du jour affichés */
export function isValidToken(): boolean {
    return hasUnexpiredToken() && !shouldRefreshMe();
}


export function copyToClipboard(text) {
    const input = document.createElement('textarea');
    input.value = text;

    document.body.appendChild(input);
    input.select();

    document.execCommand('copy');
    input.remove();
}
