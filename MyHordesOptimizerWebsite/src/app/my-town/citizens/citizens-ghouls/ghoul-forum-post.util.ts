import { GhoulMealKey } from '../../../_abstract_model/dto/ghoul.dto';
import { GhoulDay } from './ghoul-voracity.util';

/** Goule d'un jour, telle que rédigée dans le message. */
export interface GhoulForumLine {
    /** Mention `@pseudo:id`. */
    mention: string;
    day: GhoulDay;
}

/**
 * Message forum d'un jour : une ligne par goule, `@pseudo 55 % → repas → 40 %`.
 * @param {readonly GhoulForumLine[]} lines Goules du jour.
 * @param {Readonly<Record<GhoulMealKey, string>>} meal_labels Emote ou texte de chaque repas.
 * @param {string} starving_label Texte ajouté à une goule qui ne passe pas la nuit.
 * @returns {string} Message BBCode.
 */
export function ghoulForumPost(lines: readonly GhoulForumLine[], meal_labels: Readonly<Record<GhoulMealKey, string>>, starving_label: string): string {
    return lines.map((line: GhoulForumLine): string => {
        const parts: string[] = [`${line.mention} [b]${line.day.before} %[/b]`];
        if (line.day.meals.length > 0) {
            parts.push(line.day.meals.map((meal: GhoulMealKey): string => meal_labels[meal]).join(' + '), `[b]${line.day.after} %[/b]`);
        }
        return parts.join(' :arrowright: ') + (line.day.starving ? ` :warning: [bad]${starving_label}[/bad]` : '');
    }).join('\n');
}
