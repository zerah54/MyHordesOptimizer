import { repo_img_hordes_url } from '../config/constants';
import { catapult_effect_texts } from '../i18n/texts';
import type { MhoCatapultEffect, MhoItem } from '../types';
import { getI18N } from '../utils/i18n';

interface ResultItem {
    img: string;
    title: string;
    broken: boolean;
    vanished: boolean;
}

/** Icône de l'objet qui atterrit après l'impact : lui-même (cassé ou non), l'objet obtenu par transformation, ou lui-même en transparence s'il disparaît sans laisser de trace. */
function resolveResultItem(effect: MhoCatapultEffect, item: MhoItem): ResultItem | null {
    if (effect.fate === 'Destroyed') {
        return { img: item.img, title: getI18N(item.label) ?? '', broken: false, vanished: true };
    }
    if (effect.fate === 'Transformed' && effect.morphTarget) {
        return { img: effect.morphTarget.img, title: getI18N(effect.morphTarget.label) ?? '', broken: false, vanished: false };
    }
    if (effect.fate === 'Broken') {
        return { img: item.imgBroken ?? item.img, title: getI18N(item.label) ?? '', broken: true, vanished: false };
    }
    return { img: item.img, title: getI18N(item.label) ?? '', broken: false, vanished: false };
}

/** Badge de l'objet obtenu après un effet : bordure rouge pointillée s'il est cassé, estompé s'il disparaît. */
export function createResultBadge(img: string, title: string, broken: boolean, vanished: boolean): HTMLSpanElement {
    const badge: HTMLSpanElement = document.createElement('span');
    badge.classList.add('item');
    const icon: HTMLImageElement = document.createElement('img');
    icon.src = repo_img_hordes_url + img;
    icon.title = title;
    if (broken) {
        icon.style.border = '1px dashed red';
    }
    if (vanished) {
        icon.style.opacity = '0.2';
    }
    badge.appendChild(icon);
    return badge;
}

/**
 * Construit l'affichage de l'effet catapulte réel d'un objet, dans le même style que la ligne
 * ouvre-boîte : icône catapulte, flèche, icône (+ `title`) de l'objet qui atterrit (rien si détruit
 * sans laisser de trace), puis pour les objets utilisables comme armes l'icône zombie et le nombre
 * de zombies tués (ou l'effet de répulsion) suivi du rayon d'effet. Ne rend rien pour un objet qui
 * arrive intact sans effet de zone (rien à signaler).
 */
export function getCatapultEffectElement(item: MhoItem): HTMLDivElement | null {
    const effect: MhoCatapultEffect | null | undefined = item.catapultEffect;
    if (!effect) return null;

    const hasZoneEffect: boolean = effect.killMin != null || effect.repelSeconds != null;
    if (effect.fate === 'Intact' && !hasZoneEffect) return null;

    const row: HTMLDivElement = document.createElement('div');
    row.classList.add('mho-catapult-effect');

    const cata_icon: HTMLImageElement = document.createElement('img');
    cata_icon.src = repo_img_hordes_url + 'roles/cata.gif';
    row.appendChild(cata_icon);

    const arrow: HTMLImageElement = document.createElement('img');
    arrow.src = repo_img_hordes_url + 'emotes/arrowright.gif';
    row.appendChild(arrow);

    const result_item: ResultItem | null = resolveResultItem(effect, item);
    if (result_item) {
        row.appendChild(createResultBadge(result_item.img, result_item.title, result_item.broken, result_item.vanished));
    }

    if (effect.repelSeconds != null) {
        row.appendChild(createPill(getI18N(catapult_effect_texts.repel).replace('$minutes$', String(Math.round(effect.repelSeconds / 60)))));
    } else if (effect.killMin != null) {
        const kill_badge: HTMLSpanElement = createResultBadge('icons/small_zombie.gif', '', false, false);
        const kill_count: HTMLSpanElement = document.createElement('span');
        kill_count.textContent = `${effect.killMin}-${effect.killMax}`;
        kill_badge.appendChild(kill_count);
        row.appendChild(kill_badge);
    }

    if (hasZoneEffect) {
        row.appendChild(createPill(getI18N(catapult_effect_texts[radiusTextKey(effect.radius)]) ?? ''));
    }

    return row;
}

/** Pastille de texte, pour une précision secondaire qui ne doit pas se mêler aux badges d'objets. */
export function createPill(text: string): HTMLSpanElement {
    const pill: HTMLSpanElement = document.createElement('span');
    pill.classList.add('mho-pill');
    pill.textContent = text;
    return pill;
}

function radiusTextKey(radius: MhoCatapultEffect['radius']): 'radius_target' | 'radius_cross' | 'radius_square' {
    if (radius === 'Cross') return 'radius_cross';
    if (radius === 'Square') return 'radius_square';
    return 'radius_target';
}
