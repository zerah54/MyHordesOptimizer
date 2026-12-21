import { describe, expect, it } from 'vitest';

import type { ParamSetDto } from '../types';
import { applyParamSet, isParamSetModified, normalizeParamSets, snapshotParameters } from './param-sets';

const known_ids: ReadonlySet<string> = new Set<string>(['a', 'b', 'c']);

const set = (parameters: Record<string, boolean>): ParamSetDto => ({ id: 1, name: 'Ville', parameters, forumStyleSetId: null, updatedAt: '2026-12-19T00:00:00Z' });

describe('snapshotParameters()', () => {
    it('garde les options déclarées en booléens et ignore les autres', () => {
        expect(snapshotParameters({ a: true, b: undefined, old: true }, known_ids)).toEqual({ a: true, b: false });
    });

    it('renvoie un instantané vide sans paramètres', () => {
        expect(snapshotParameters(undefined, known_ids)).toEqual({});
    });
});

describe('normalizeParamSets()', () => {
    it('écarte les entrées invalides et les options inconnues', () => {
        const received: unknown = [
            set({ a: true, old: true }),
            { id: '2', name: 'Texte', parameters: {} },
            { id: 3, name: 'Tableau', parameters: [] },
            null
        ];

        expect(normalizeParamSets(received, known_ids)).toEqual([set({ a: true })]);
    });

    it('renvoie une liste vide pour une réponse qui n\'est pas une liste', () => {
        expect(normalizeParamSets({ sets: [] }, known_ids)).toEqual([]);
    });
});

describe('applyParamSet()', () => {
    it('remplace les options du set et garde celles qu\'il ne connaît pas', () => {
        expect(applyParamSet(set({ a: false, b: true }), { a: true, b: false, c: true })).toEqual({ a: false, b: true, c: true });
    });
});

describe('isParamSetModified()', () => {
    it('est faux quand les options du set ont leur valeur enregistrée', () => {
        expect(isParamSetModified(set({ a: true, b: false }), { a: true, c: true })).toBe(false);
    });

    it('est vrai dès qu\'une option du set a changé', () => {
        expect(isParamSetModified(set({ a: true, b: false }), { a: true, b: true })).toBe(true);
    });
});
