import type { Mock } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { mho_forum_style_set_selected_key } from '../config/constants';
import { texts } from '../i18n/texts';
import { state } from '../state';
import type { ForumStyleSetDto, ForumThreadStyleRule } from '../types';
import { getI18N } from '../utils/i18n';
import { createForumStyleSetsBar } from './forum-style-sets';

type ApiMock = { getMyForumStyleSets: Mock; createForumStyleSet: Mock; updateForumStyleSet: Mock; deleteForumStyleSet: Mock };
type ForumStylesMock = { saveForumThreadStyleRules: Mock; applyForumThreadStyles: Mock; serializeForumThreadStyleRules: Mock };

const api: ApiMock = vi.hoisted((): ApiMock => ({
    getMyForumStyleSets: vi.fn(),
    createForumStyleSet: vi.fn(),
    updateForumStyleSet: vi.fn(),
    deleteForumStyleSet: vi.fn()
}));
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

const rule = (id: string): ForumThreadStyleRule => ({
    id,
    enabled: true,
    tags: [],
    regex: [],
    style: { color: null, background: null, border: null, size: 100, opacity: 100, prefix: '' }
});
const red: ForumStyleSetDto = { id: 7, name: 'Rouge', rules: [rule('r1')], updatedAt: '' };

async function flush(): Promise<void> {
    await new Promise((resolve: (value: unknown) => void) => setTimeout(resolve, 0));
}

describe('createForumStyleSetsBar()', () => {
    let container: HTMLElement;
    let working: ForumThreadStyleRule[];

    beforeEach(() => {
        vi.clearAllMocks();
        container = document.createElement('div');
        storage.values = {};
        state.forum_style_sets = [red];
        working = [rule('local')];
    });

    function create(): void {
        createForumStyleSetsBar(container, (): ForumThreadStyleRule[] => working, (rules: ForumThreadStyleRule[]): void => {
            working = rules;
        });
    }

    it('choisir un set remplace la copie de travail, l\'enregistre et l\'applique', async () => {
        create();
        await flush();

        const select: HTMLSelectElement = container.querySelector<HTMLSelectElement>('select')!;
        select.value = '7';
        select.dispatchEvent(new Event('change'));
        await flush();

        expect(working).toEqual(red.rules);
        expect(forum_styles.saveForumThreadStyleRules).toHaveBeenCalledWith(red.rules);
        expect(forum_styles.applyForumThreadStyles).toHaveBeenCalledWith(red.rules);
        expect(storage.values[mho_forum_style_set_selected_key]).toBe(7);
    });

    it('« Enregistrer » range la copie de travail modifiée dans le set sélectionné', async () => {
        storage.values = { [mho_forum_style_set_selected_key]: 7 };
        api.updateForumStyleSet.mockResolvedValue(red);
        create();
        await flush();

        expect(container.querySelector('.mho-param-sets-modified')?.classList.contains('mho-hidden')).toBe(false);
        const save: HTMLElement = Array.from(container.querySelectorAll<HTMLElement>('.mho-param-action'))
            .find((button: HTMLElement) => button.innerText === getI18N(texts.param_sets_save))!;
        save.click();

        expect(api.updateForumStyleSet).toHaveBeenCalledWith(7, 'Rouge', working);
    });
});
