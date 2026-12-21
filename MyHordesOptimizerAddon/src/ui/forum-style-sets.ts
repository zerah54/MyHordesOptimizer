import { createForumStyleSet, deleteForumStyleSet, getMyForumStyleSets, updateForumStyleSet } from '../api/param-sets';
import { mho_forum_style_set_selected_key } from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ForumStyleSetDto, ForumThreadStyleRule } from '../types';
import { setStorageItem } from '../utils/storage';
import { applyForumThreadStyles, saveForumThreadStyleRules, serializeForumThreadStyleRules } from './forum-styles';
import { createSetBar, type SetBarControls } from './set-bar';

/** Enregistre les règles du set comme règles actives, les applique à la page et le marque sélectionné */
export async function applyForumStyleSet(set: ForumStyleSetDto): Promise<void> {
    await saveForumThreadStyleRules(set.rules);
    applyForumThreadStyles(set.rules);
    await setStorageItem(mho_forum_style_set_selected_key, set.id);
}

/** Barre des sets de styles de la modale : elle lit et remplace la copie de travail de la modale */
export function createForumStyleSetsBar(
    parent: HTMLElement,
    getWorkingRules: () => ForumThreadStyleRule[],
    replaceWorkingRules: (rules: ForumThreadStyleRule[]) => void
): SetBarControls<ForumStyleSetDto> {
    return createSetBar<ForumStyleSetDto>(parent, {
        label: texts.forum_style_sets_label,
        select_id: 'mho-forum-style-sets-select',
        selected_key: mho_forum_style_set_selected_key,
        getSets: (): ForumStyleSetDto[] | undefined => state.forum_style_sets,
        load: (): Promise<unknown> => state.forum_style_sets ? Promise.resolve(state.forum_style_sets) : getMyForumStyleSets(),
        isModified: (set: ForumStyleSetDto): boolean => serializeForumThreadStyleRules(set.rules) !== serializeForumThreadStyleRules(getWorkingRules()),
        apply: (set: ForumStyleSetDto): void => {
            replaceWorkingRules(set.rules);
            void applyForumStyleSet(set);
        },
        create: (name: string): Promise<ForumStyleSetDto> => createForumStyleSet(name, getWorkingRules()),
        save: (set: ForumStyleSetDto): Promise<unknown> => updateForumStyleSet(set.id, set.name, getWorkingRules()),
        rename: (set: ForumStyleSetDto, name: string): Promise<unknown> => updateForumStyleSet(set.id, name, set.rules),
        remove: (set: ForumStyleSetDto): Promise<unknown> => deleteForumStyleSet(set.id)
    });
}
