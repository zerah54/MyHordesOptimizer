import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mho_forum_style_set_selected_key, mho_param_set_selected_key } from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ForumStyleSetDto, MhoParameters, ParamSetDto } from '../types';
import { getI18N } from '../utils/i18n';
import { createParamSetsBar, refreshParamSetsStatus } from './param-sets';

type ParamSetsApiMock = {
    getMyParamSets: Mock;
    createParamSet: Mock;
    updateParamSet: Mock;
    deleteParamSet: Mock;
    getMyForumStyleSets: Mock;
    createForumStyleSet: Mock;
    updateForumStyleSet: Mock;
    deleteForumStyleSet: Mock;
};

const api: ParamSetsApiMock = vi.hoisted((): ParamSetsApiMock => ({
    getMyParamSets: vi.fn(),
    createParamSet: vi.fn(),
    updateParamSet: vi.fn(),
    deleteParamSet: vi.fn(),
    getMyForumStyleSets: vi.fn(),
    createForumStyleSet: vi.fn(),
    updateForumStyleSet: vi.fn(),
    deleteForumStyleSet: vi.fn()
}));
type ForumStylesMock = { saveForumThreadStyleRules: Mock; applyForumThreadStyles: Mock; serializeForumThreadStyleRules: Mock };

const forum_styles: ForumStylesMock = vi.hoisted((): ForumStylesMock => ({
    saveForumThreadStyleRules: vi.fn((): Promise<void> => Promise.resolve()),
    applyForumThreadStyles: vi.fn(),
    serializeForumThreadStyleRules: vi.fn((rules: unknown): string => JSON.stringify(rules))
}));
const storage: { values: Record<string, unknown> } = vi.hoisted((): { values: Record<string, unknown> } => ({ values: {} }));

vi.mock('../api/param-sets', () => api);
vi.mock('./forum-styles', () => forum_styles);
vi.mock('../utils/storage', () => ({
    getStorageItem: vi.fn((key: string): Promise<unknown> => Promise.resolve(storage.values[key])),
    setStorageItem: vi.fn((key: string, value: unknown): Promise<void> => {
        storage.values[key] = value;
        return Promise.resolve();
    })
}));

const town: ParamSetDto = { id: 1, name: 'Ville', parameters: { update_mho: true, display_notes: false }, forumStyleSetId: null, updatedAt: '' };

const red: ForumStyleSetDto = { id: 7, name: 'Rouge', rules: [], updatedAt: '' };

function visible(element: Element | null | undefined): boolean {
    return !!element && !element.classList.contains('mho-hidden');
}

function buttons(container: HTMLElement): Record<string, HTMLElement> {
    const all: HTMLElement[] = Array.from(container.querySelectorAll<HTMLElement>('.mho-param-action'));
    return Object.fromEntries(all.map((button: HTMLElement) => [button.innerText, button]));
}

async function flush(): Promise<void> {
    await new Promise((resolve: (value: unknown) => void) => setTimeout(resolve, 0));
}

describe('createParamSetsBar()', () => {
    let container: HTMLElement;
    let apply: Mock<(parameters: MhoParameters) => void>;

    beforeEach(() => {
        vi.clearAllMocks();
        document.body.innerHTML = '';
        container = document.createElement('div');
        document.body.appendChild(container);
        storage.values = { [mho_param_set_selected_key]: 1 };
        state.param_sets = [town];
        state.forum_style_sets = [red];
        state.mho_parameters = { update_mho: true, display_notes: false };
        apply = vi.fn((parameters: MhoParameters): void => {
            state.mho_parameters = parameters;
        });
    });

    it('restaure le set sélectionné dans ce navigateur sans afficher « modifié »', async () => {
        createParamSetsBar(container, apply);
        await flush();

        expect(container.querySelector<HTMLSelectElement>('select')?.value).toBe('1');
        expect(visible(container.querySelector('.mho-param-sets-modified'))).toBe(false);
    });

    it('affiche « modifié » après un changement d\'option et réapplique le set', async () => {
        createParamSetsBar(container, apply);
        await flush();

        state.mho_parameters = { update_mho: false, display_notes: false };
        refreshParamSetsStatus();
        expect(visible(container.querySelector('.mho-param-sets-modified'))).toBe(true);

        buttons(container)[getI18N(texts.param_sets_reapply)].click();
        expect(apply).toHaveBeenCalledWith({ update_mho: true, display_notes: false });
    });

    it('applique le set choisi et mémorise la sélection', async () => {
        storage.values = {};
        state.mho_parameters = { update_mho: false, display_notes: true };
        createParamSetsBar(container, apply);
        await flush();

        const select: HTMLSelectElement = container.querySelector<HTMLSelectElement>('select')!;
        select.value = '1';
        select.dispatchEvent(new Event('change'));

        expect(apply).toHaveBeenCalledWith({ update_mho: true, display_notes: false });
        expect(storage.values[mho_param_set_selected_key]).toBe(1);
    });

    it('crée un set à partir des options courantes et le sélectionne', async () => {
        storage.values = {};
        api.createParamSet.mockImplementation((name: string, parameters: Record<string, boolean>, forum_style_set_id: number | null): Promise<ParamSetDto> => {
            const created: ParamSetDto = { id: 2, name, parameters, forumStyleSetId: forum_style_set_id, updatedAt: '' };
            state.param_sets = [...(state.param_sets ?? []), created];
            return Promise.resolve(created);
        });
        createParamSetsBar(container, apply);
        await flush();

        buttons(container)[getI18N(texts.param_sets_new)].click();
        const input: HTMLInputElement = container.querySelector<HTMLInputElement>('input[type=text]')!;
        input.value = ' Désert ';
        buttons(container)[getI18N(texts.param_sets_validate)].click();
        await flush();

        expect(api.createParamSet).toHaveBeenCalledWith('Désert', { update_mho: true, display_notes: false }, null);
        expect(container.querySelector<HTMLSelectElement>('select')?.value).toBe('2');
        expect(storage.values[mho_param_set_selected_key]).toBe(2);
    });

    it('demande un second clic avant de supprimer', async () => {
        api.deleteParamSet.mockImplementation((): Promise<void> => {
            state.param_sets = [];
            return Promise.resolve();
        });
        createParamSetsBar(container, apply);
        await flush();

        buttons(container)[getI18N(texts.param_sets_delete)].click();
        expect(api.deleteParamSet).not.toHaveBeenCalled();

        buttons(container)[getI18N(texts.param_sets_delete_confirm)].click();
        await flush();
        expect(api.deleteParamSet).toHaveBeenCalledWith(1);
        expect(storage.values[mho_param_set_selected_key]).toBeNull();
    });

    it('applique aussi le set de styles lié', async () => {
        state.param_sets = [{ ...town, forumStyleSetId: 7 }];
        createParamSetsBar(container, apply);
        await flush();

        state.mho_parameters = { update_mho: false };
        refreshParamSetsStatus();
        buttons(container)[getI18N(texts.param_sets_reapply)].click();
        await flush();

        expect(forum_styles.saveForumThreadStyleRules).toHaveBeenCalledWith(red.rules);
        expect(storage.values[mho_forum_style_set_selected_key]).toBe(7);
    });

    it('enregistre le lien choisi vers un set de styles', async () => {
        api.updateParamSet.mockResolvedValue(undefined);
        createParamSetsBar(container, apply);
        await flush();

        const link: HTMLSelectElement = container.querySelector<HTMLSelectElement>('#mho-param-sets-link-select')!;
        link.value = '7';
        link.dispatchEvent(new Event('change'));

        expect(api.updateParamSet).toHaveBeenCalledWith(1, 'Ville', town.parameters, 7);
    });
});
