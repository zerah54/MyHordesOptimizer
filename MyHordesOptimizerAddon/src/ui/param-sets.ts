import { createParamSet, deleteParamSet, getMyForumStyleSets, getMyParamSets, updateParamSet } from '../api/param-sets';
import { mho_param_set_selected_key } from '../config/constants';
import { params_categories } from '../data/params';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ForumStyleSetDto, MhoParameters, ParamSetDto } from '../types';
import { getI18N } from '../utils/i18n';
import { applyParamSet, isParamSetModified, snapshotParameters } from '../utils/param-sets';
import { collectParamIds } from '../utils/params-purge';
import { applyForumStyleSet } from './forum-style-sets';
import { createSetBar, type SetBarControls } from './set-bar';

const known_ids: ReadonlySet<string> = collectParamIds(params_categories);

/** Rafraîchit la barre affichée ; remplacée à chaque création de la barre */
let refresh_bar: () => void = (): void => undefined;

/** À appeler après toute modification d'option : met à jour l'indicateur « modifié » */
export function refreshParamSetsStatus(): void {
    refresh_bar();
}

/** Applique les options du set puis, s'il y en a un, le set de styles forum qui lui est lié */
function applySet(set: ParamSetDto, apply_parameters: (parameters: MhoParameters) => void): void {
    apply_parameters(applyParamSet(set, state.mho_parameters));
    const linked: ForumStyleSetDto | undefined = state.forum_style_sets?.find((style_set: ForumStyleSetDto): boolean => style_set.id === set.forumStyleSetId);
    if (linked) void applyForumStyleSet(linked);
}

/** Ligne « Styles forum » : le set de styles appliqué avec le set d'options sélectionné */
function createLinkRow(bar: HTMLElement, controls: SetBarControls<ParamSetDto>): { refresh: (set: ParamSetDto | undefined, busy: boolean) => void } {
    const row: HTMLDivElement = document.createElement('div');
    row.classList.add('mho-param-sets-row');
    bar.appendChild(row);

    const label: HTMLLabelElement = document.createElement('label');
    label.classList.add('small');
    label.htmlFor = 'mho-param-sets-link-select';
    label.innerText = getI18N(texts.param_sets_linked_styles);
    row.appendChild(label);

    const select: HTMLSelectElement = document.createElement('select');
    select.id = 'mho-param-sets-link-select';
    row.appendChild(select);

    select.addEventListener('change', (): void => {
        const set: ParamSetDto | undefined = controls.selected();
        if (!set) return;
        const linked_id: number | null = select.value ? Number(select.value) : null;
        controls.run((): Promise<unknown> => updateParamSet(set.id, set.name, set.parameters, linked_id));
    });

    return {
        refresh: (set: ParamSetDto | undefined, busy: boolean): void => {
            const style_sets: ForumStyleSetDto[] = state.forum_style_sets ?? [];
            row.classList.toggle('mho-hidden', !set || style_sets.length === 0);
            if (!set) return;
            const entries: { id: number | null; name: string }[] = [{ id: null, name: getI18N(texts.param_sets_none) }, ...style_sets];
            select.replaceChildren(...entries.map((entry: { id: number | null; name: string }): HTMLOptionElement => {
                const option: HTMLOptionElement = document.createElement('option');
                option.value = entry.id === null ? '' : String(entry.id);
                option.innerText = entry.name;
                return option;
            }));
            select.value = set.forumStyleSetId === null ? '' : String(set.forumStyleSetId);
            select.disabled = busy;
        }
    };
}

/** Barre des sets d'options ; `apply_parameters` applique des valeurs d'options à l'écran et au stockage */
export function createParamSetsBar(parent: HTMLElement, apply_parameters: (parameters: MhoParameters) => void): void {
    const controls: SetBarControls<ParamSetDto> = createSetBar<ParamSetDto>(parent, {
        label: texts.param_sets_label,
        select_id: 'mho-param-sets-select',
        selected_key: mho_param_set_selected_key,
        getSets: (): ParamSetDto[] | undefined => state.param_sets,
        load: (): Promise<unknown> => Promise.all([
            state.param_sets ? Promise.resolve(state.param_sets) : getMyParamSets(),
            // Les sets de styles ne servent qu'au lien : leur échec ne doit pas bloquer les sets d'options
            state.forum_style_sets ? Promise.resolve(state.forum_style_sets) : getMyForumStyleSets().catch((): ForumStyleSetDto[] => [])
        ]),
        isModified: (set: ParamSetDto): boolean => isParamSetModified(set, state.mho_parameters),
        apply: (set: ParamSetDto): void => applySet(set, apply_parameters),
        create: (name: string): Promise<ParamSetDto> => createParamSet(name, snapshotParameters(state.mho_parameters, known_ids), null),
        save: (set: ParamSetDto): Promise<unknown> => updateParamSet(set.id, set.name, snapshotParameters(state.mho_parameters, known_ids), set.forumStyleSetId),
        rename: (set: ParamSetDto, name: string): Promise<unknown> => updateParamSet(set.id, name, set.parameters, set.forumStyleSetId),
        remove: (set: ParamSetDto): Promise<unknown> => deleteParamSet(set.id),
        extend: createLinkRow
    });
    refresh_bar = controls.refresh;
}
