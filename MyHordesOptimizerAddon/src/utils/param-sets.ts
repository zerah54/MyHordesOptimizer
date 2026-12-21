import type { MhoParameters, ParamSetDto } from '../types';

/** Sets valides de la réponse de l'API, sans les options que l'addon ne déclare plus */
export function normalizeParamSets(received: unknown, known_ids: ReadonlySet<string>): ParamSetDto[] {
    if (!Array.isArray(received)) return [];
    return received
        .filter((entry: unknown): entry is ParamSetDto => {
            const candidate: Partial<ParamSetDto> | null = entry && typeof entry === 'object' ? entry as Partial<ParamSetDto> : null;
            return !!candidate
                && typeof candidate.id === 'number'
                && typeof candidate.name === 'string'
                && !!candidate.parameters && typeof candidate.parameters === 'object' && !Array.isArray(candidate.parameters);
        })
        .map((set: ParamSetDto): ParamSetDto => ({
            ...set,
            parameters: snapshotParameters(set.parameters, known_ids),
            forumStyleSetId: typeof set.forumStyleSetId === 'number' ? set.forumStyleSetId : null
        }));
}

/** Valeur booléenne de chaque option déclarée présente dans `parameters` */
export function snapshotParameters(parameters: MhoParameters | undefined, known_ids: ReadonlySet<string>): Record<string, boolean> {
    const values: Record<string, boolean> = {};
    Object.entries(parameters ?? {}).forEach(([key, value]: [string, unknown]) => {
        if (known_ids.has(key)) values[key] = !!value;
    });
    return values;
}

/** Options après application du set ; une option absente du set garde sa valeur courante */
export function applyParamSet(set: ParamSetDto, parameters: MhoParameters | undefined): MhoParameters {
    return { ...(parameters ?? {}), ...set.parameters };
}

/** Vrai si une option du set a une autre valeur que celle enregistrée */
export function isParamSetModified(set: ParamSetDto, parameters: MhoParameters | undefined): boolean {
    return Object.entries(set.parameters).some(([key, value]: [string, boolean]) => !!parameters?.[key] !== value);
}
