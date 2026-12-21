import { texts } from '../i18n/texts';
import type { I18nLabel } from '../types';
import { getI18N } from '../utils/i18n';
import { getStorageItem, setStorageItem } from '../utils/storage';

/** Ce qu'une barre de sets doit savoir d'un set */
export interface NamedSet {
    id: number;
    name: string;
}

/** Le comportement propre à un type de set ; la barre gère l'affichage, la sélection et les appels en cours */
export interface SetBarConfig<T extends NamedSet> {
    /** Libellé affiché devant la liste */
    label: I18nLabel;
    /** Identifiant DOM de la liste déroulante */
    select_id: string;
    /** Clé de stockage du set sélectionné dans ce navigateur */
    selected_key: string;
    /** Les sets chargés ; undefined tant que le chargement n'a pas abouti */
    getSets: () => T[] | undefined;
    /** Charge les sets (cache compris) avant le premier affichage */
    load: () => Promise<unknown>;
    /** Vrai quand l'état courant ne correspond plus au set */
    isModified: (set: T) => boolean;
    /** Applique le set (sélection ou réapplication) */
    apply: (set: T) => void;
    /** Crée un set à partir de l'état courant */
    create: (name: string) => Promise<T>;
    /** Remplace le contenu du set par l'état courant */
    save: (set: T) => Promise<unknown>;
    rename: (set: T, name: string) => Promise<unknown>;
    remove: (set: T) => Promise<unknown>;
    /** Ajoute des éléments propres au type de set ; `refresh` est appelé à chaque affichage */
    extend?: (bar: HTMLElement, controls: SetBarControls<T>) => { refresh: (set: T | undefined, busy: boolean) => void };
}

/** Ce que la barre expose à son extension et à son appelant */
export interface SetBarControls<T extends NamedSet> {
    /** Réaffiche la barre (indicateur « modifié », boutons) */
    refresh: () => void;
    /** Exécute un appel à l'API en bloquant les actions le temps de la requête */
    run: (action: () => Promise<unknown>) => void;
    /** Le set sélectionné */
    selected: () => T | undefined;
    /** Change le set sélectionné sans l'appliquer */
    select: (id: number | undefined) => void;
}

type EditMode = 'create' | 'rename';

function createButton(label: I18nLabel, on_click: () => void): HTMLAnchorElement {
    const button: HTMLAnchorElement = document.createElement('a');
    button.classList.add('mho-param-action');
    button.innerText = getI18N(label);
    button.addEventListener('click', (event: MouseEvent): void => {
        event.preventDefault();
        on_click();
    });
    return button;
}

/** Barre de sets : liste, « modifié », réappliquer, enregistrer, nouveau, renommer, supprimer en deux clics */
export function createSetBar<T extends NamedSet>(parent: HTMLElement, config: SetBarConfig<T>): SetBarControls<T> {
    const bar: HTMLDivElement = document.createElement('div');
    bar.classList.add('mho-param-sets');
    parent.appendChild(bar);

    const select_row: HTMLDivElement = document.createElement('div');
    select_row.classList.add('mho-param-sets-row');
    bar.appendChild(select_row);

    const label: HTMLLabelElement = document.createElement('label');
    label.classList.add('small');
    label.htmlFor = config.select_id;
    label.innerText = getI18N(config.label);
    select_row.appendChild(label);

    const select: HTMLSelectElement = document.createElement('select');
    select.id = config.select_id;
    select_row.appendChild(select);

    const modified_label: HTMLSpanElement = document.createElement('span');
    modified_label.classList.add('small', 'mho-param-sets-modified');
    modified_label.innerText = getI18N(texts.param_sets_modified);
    select_row.appendChild(modified_label);

    const actions_row: HTMLDivElement = document.createElement('div');
    actions_row.classList.add('mho-param-sets-row');
    bar.appendChild(actions_row);

    const edit_row: HTMLDivElement = document.createElement('div');
    edit_row.classList.add('mho-param-sets-row', 'mho-hidden');
    bar.appendChild(edit_row);

    const name_input: HTMLInputElement = document.createElement('input');
    name_input.type = 'text';
    name_input.maxLength = 64;
    name_input.placeholder = getI18N(texts.param_sets_name_placeholder);
    edit_row.appendChild(name_input);

    let selected_id: number | undefined;
    let edit_mode: EditMode | undefined;
    let pending_delete: boolean = false;
    let busy: boolean = false;

    const selected = (): T | undefined => config.getSets()?.find((set: T): boolean => set.id === selected_id);

    const select_set = (id: number | undefined): void => {
        selected_id = id;
        void setStorageItem(config.selected_key, id ?? null);
    };

    const run = (action: () => Promise<unknown>): void => {
        if (busy) return;
        busy = true;
        render();
        action()
            .catch((): void => undefined)
            .finally((): void => {
                busy = false;
                render();
            });
    };

    const reapply_button: HTMLAnchorElement = createButton(texts.param_sets_reapply, (): void => {
        const set: T | undefined = selected();
        if (set) config.apply(set);
        render();
    });
    const save_button: HTMLAnchorElement = createButton(texts.param_sets_save, (): void => {
        const set: T | undefined = selected();
        if (set) run((): Promise<unknown> => config.save(set));
    });
    const new_button: HTMLAnchorElement = createButton(texts.param_sets_new, (): void => openEdit('create'));
    const rename_button: HTMLAnchorElement = createButton(texts.param_sets_rename, (): void => openEdit('rename'));
    const delete_button: HTMLAnchorElement = createButton(texts.param_sets_delete, (): void => {
        const set: T | undefined = selected();
        if (!set) return;
        if (!pending_delete) {
            pending_delete = true;
            render();
            return;
        }
        pending_delete = false;
        run(async (): Promise<void> => {
            await config.remove(set);
            select_set(undefined);
        });
    });
    actions_row.append(reapply_button, save_button, new_button, rename_button, delete_button);

    const validate_button: HTMLAnchorElement = createButton(texts.param_sets_validate, (): void => submitEdit());
    const cancel_button: HTMLAnchorElement = createButton(texts.param_sets_cancel, (): void => closeEdit());
    edit_row.append(validate_button, cancel_button);

    const openEdit = (mode: EditMode): void => {
        edit_mode = mode;
        pending_delete = false;
        name_input.value = mode === 'rename' ? selected()?.name ?? '' : '';
        render();
        name_input.focus();
    };

    const closeEdit = (): void => {
        edit_mode = undefined;
        render();
    };

    const submitEdit = (): void => {
        const name: string = name_input.value.trim();
        if (!name || !edit_mode) return;
        const mode: EditMode = edit_mode;
        const set: T | undefined = selected();
        run(async (): Promise<void> => {
            if (mode === 'create') {
                select_set((await config.create(name)).id);
            } else if (set) {
                await config.rename(set, name);
            }
            edit_mode = undefined;
        });
    };

    name_input.addEventListener('keydown', (event: KeyboardEvent): void => {
        if (event.key === 'Enter') submitEdit();
        if (event.key === 'Escape') closeEdit();
    });

    select.addEventListener('change', (): void => {
        select_set(select.value ? Number(select.value) : undefined);
        pending_delete = false;
        const set: T | undefined = selected();
        if (set) config.apply(set);
        render();
    });

    const controls: SetBarControls<T> = {
        refresh: (): void => render(),
        run,
        selected,
        select: (id: number | undefined): void => {
            select_set(id);
            render();
        }
    };
    const extension: { refresh: (set: T | undefined, busy: boolean) => void } | undefined = config.extend?.(bar, controls);

    const render = (): void => {
        const sets: T[] | undefined = config.getSets();
        const set: T | undefined = selected();
        if (!set) selected_id = undefined;

        const entries: NamedSet[] = [{ id: 0, name: getI18N(texts.param_sets_none) }, ...(sets ?? [])];
        select.replaceChildren(...entries.map((entry: NamedSet): HTMLOptionElement => {
            const option: HTMLOptionElement = document.createElement('option');
            option.value = entry.id ? String(entry.id) : '';
            option.innerText = entry.name;
            return option;
        }));
        select.value = set ? String(set.id) : '';
        select.disabled = busy || sets === undefined;
        bar.classList.toggle('mho-param-sets-busy', busy);

        const modified: boolean = !!set && config.isModified(set);
        modified_label.classList.toggle('mho-hidden', !modified);
        reapply_button.classList.toggle('mho-hidden', !modified);
        save_button.classList.toggle('mho-hidden', !modified);
        rename_button.classList.toggle('mho-hidden', !set);
        delete_button.classList.toggle('mho-hidden', !set);
        delete_button.innerText = getI18N(pending_delete ? texts.param_sets_delete_confirm : texts.param_sets_delete);
        actions_row.classList.toggle('mho-hidden', !!edit_mode || sets === undefined);
        edit_row.classList.toggle('mho-hidden', !edit_mode);
        extension?.refresh(set, busy);
    };

    render();

    Promise.all([config.load(), getStorageItem(config.selected_key)])
        .then(([, stored_id]: [unknown, unknown]): void => {
            selected_id = typeof stored_id === 'number' ? stored_id : undefined;
        })
        .catch((): void => undefined)
        .finally((): void => render());

    return controls;
}
