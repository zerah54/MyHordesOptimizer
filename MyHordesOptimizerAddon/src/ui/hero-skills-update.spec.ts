import { describe, expect, it, vi } from 'vitest';

import { mho_hero_skills_update_id } from '../config/constants';
import { state } from '../state';
import { createHeroSkillsUpdateButtons } from './hero-skills-update';

vi.mock('../api/hero-skills', () => ({
    flushPendingHeroSkills: vi.fn((): Promise<boolean> => Promise.resolve(false)),
    queueHeroSkills: vi.fn(),
    saveHeroSkills: vi.fn()
}));
/** `texts.ts` appelle `getScriptInfo()` au chargement : absent en jsdom. */
vi.mock('../utils/version', () => ({
    convertResponsePromiseToError: (): Promise<never> => Promise.reject(new Error('mock')),
    getErrorFromApi: (error: unknown): unknown => error,
    getScriptInfo: (): { version: string; updateURL: string } => ({ version: '0.0.0', updateURL: 'about:blank' })
}));

describe('createHeroSkillsUpdateButtons', () => {
    it('retire le bouton et son résultat quand l\'option est décochée', () => {
        document.body.innerHTML = '<div x-tab-group="skill-page" x-tab-id="current" x-tab-target="x"><p>Capacités</p></div>';
        state.mho_parameters = { update_mho: true, update_mho_hero_skills: true } as typeof state.mho_parameters;
        createHeroSkillsUpdateButtons();
        expect(document.getElementById(mho_hero_skills_update_id)).not.toBeNull();

        state.mho_parameters = { update_mho: true, update_mho_hero_skills: false } as typeof state.mho_parameters;
        createHeroSkillsUpdateButtons();

        const tab: Element = document.querySelector('[x-tab-group="skill-page"]') as Element;
        expect(document.getElementById(mho_hero_skills_update_id)).toBeNull();
        expect(tab.children).toHaveLength(1);
    });
});
