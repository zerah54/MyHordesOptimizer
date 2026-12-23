import { params_categories } from '../data/params';
import { state } from '../state';
import type { ForumStyleSetDto, ForumThreadStyleRule, ParamSetDto } from '../types';
import { sanitizeRule } from '../ui/forum-styles';
import { fetcher } from '../utils/fetch';
import { addError } from '../utils/notifications';
import { normalizeParamSets } from '../utils/param-sets';
import { collectParamIds } from '../utils/params-purge';
import { convertResponsePromiseToError } from '../utils/version';

const param_set_url = (): string => state.api_url + '/AddonParamSet';
const forum_style_set_url = (): string => state.api_url + '/ForumStyleSet';

const known_ids: ReadonlySet<string> = collectParamIds(params_categories);

/** Trie par nom comme l'API, pour garder la liste stable après une création ou un renommage */
function sortByName<T extends { name: string }>(sets: T[]): T[] {
    return [...sets].sort((a: T, b: T): number => a.name.localeCompare(b.name));
}

/** Envoie la requête, rejette sur un statut inattendu et signale l'erreur */
async function request<T>(url: string, options: RequestInit, expected_status: number, read_body: boolean): Promise<T> {
    try {
        const response: Response = await fetcher(url, options, { wait_for_token: true, town_independent: true });
        if (response.status !== expected_status) {
            return await convertResponsePromiseToError(response);
        }
        return read_body ? await response.json() as T : undefined as T;
    } catch (error: unknown) {
        addError(error);
        throw error;
    }
}

function jsonOptions(method: 'POST' | 'PUT', body: unknown): RequestInit {
    return {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' }
    };
}

////////////////////
// Sets d'options //
////////////////////

/** Charge les sets d'options du compte dans l'état */
export async function getMyParamSets(): Promise<ParamSetDto[]> {
    const received: unknown = await request<unknown>(param_set_url(), {}, 200, true);
    state.param_sets = normalizeParamSets(received, known_ids);
    return state.param_sets;
}

export async function createParamSet(name: string, parameters: Record<string, boolean>, forum_style_set_id: number | null): Promise<ParamSetDto> {
    const body: object = { name, parameters, forumStyleSetId: forum_style_set_id };
    const created: ParamSetDto = await request<ParamSetDto>(param_set_url(), jsonOptions('POST', body), 200, true);
    state.param_sets = sortByName([...(state.param_sets ?? []), created]);
    return created;
}

export async function updateParamSet(id: number, name: string, parameters: Record<string, boolean>, forum_style_set_id: number | null): Promise<ParamSetDto> {
    const body: object = { name, parameters, forumStyleSetId: forum_style_set_id };
    const updated: ParamSetDto = await request<ParamSetDto>(`${param_set_url()}/${id}`, jsonOptions('PUT', body), 200, true);
    state.param_sets = sortByName((state.param_sets ?? []).map((set: ParamSetDto): ParamSetDto => set.id === id ? updated : set));
    return updated;
}

export async function deleteParamSet(id: number): Promise<void> {
    await request<void>(`${param_set_url()}/${id}`, { method: 'DELETE' }, 204, false);
    state.param_sets = (state.param_sets ?? []).filter((set: ParamSetDto): boolean => set.id !== id);
}

/////////////////////////////
// Sets de styles du forum //
/////////////////////////////

/** Relit un set reçu de l'API : les règles passent par la même vérification que le stockage local */
function normalizeForumStyleSet(set: ForumStyleSetDto): ForumStyleSetDto {
    return { ...set, rules: Array.isArray(set.rules) ? set.rules.map(sanitizeRule) : [] };
}

/** Charge les sets de styles du compte dans l'état */
export async function getMyForumStyleSets(): Promise<ForumStyleSetDto[]> {
    const received: unknown = await request<unknown>(forum_style_set_url(), {}, 200, true);
    state.forum_style_sets = Array.isArray(received)
        ? received
            .filter((entry: unknown): entry is ForumStyleSetDto => !!entry && typeof (entry as ForumStyleSetDto).id === 'number' && typeof (entry as ForumStyleSetDto).name === 'string')
            .map(normalizeForumStyleSet)
        : [];
    return state.forum_style_sets;
}

export async function createForumStyleSet(name: string, rules: ForumThreadStyleRule[]): Promise<ForumStyleSetDto> {
    const created: ForumStyleSetDto = normalizeForumStyleSet(await request<ForumStyleSetDto>(forum_style_set_url(), jsonOptions('POST', { name, rules }), 200, true));
    state.forum_style_sets = sortByName([...(state.forum_style_sets ?? []), created]);
    return created;
}

export async function updateForumStyleSet(id: number, name: string, rules: ForumThreadStyleRule[]): Promise<ForumStyleSetDto> {
    const updated: ForumStyleSetDto = normalizeForumStyleSet(
        await request<ForumStyleSetDto>(`${forum_style_set_url()}/${id}`, jsonOptions('PUT', { name, rules }), 200, true)
    );
    state.forum_style_sets = sortByName((state.forum_style_sets ?? []).map((set: ForumStyleSetDto): ForumStyleSetDto => set.id === id ? updated : set));
    return updated;
}

/** Supprime le set de styles et retire localement les liens qui le visaient, comme l'API */
export async function deleteForumStyleSet(id: number): Promise<void> {
    await request<void>(`${forum_style_set_url()}/${id}`, { method: 'DELETE' }, 204, false);
    state.forum_style_sets = (state.forum_style_sets ?? []).filter((set: ForumStyleSetDto): boolean => set.id !== id);
    state.param_sets = state.param_sets?.map((set: ParamSetDto): ParamSetDto => set.forumStyleSetId === id ? { ...set, forumStyleSetId: null } : set);
}
