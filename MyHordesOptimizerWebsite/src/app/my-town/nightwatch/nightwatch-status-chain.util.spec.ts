import { NightwatchCitizenStateDTO, NightwatchPlanDTO, NightwatchWatcherDTO } from './nightwatch.types';
import { chainBase, nightTransition, plannedGhoul, plannedStatuses, realStatuses, toggledStatuses } from './nightwatch-status-chain.util';

function sorted(keys: readonly string[]): string[] {
    return [...keys].sort();
}

function plan(day: number, watchers: NightwatchWatcherDTO[]): NightwatchPlanDTO {
    return { id: day, day, name: 'p', isEffective: false, isRetained: true, version: 1, authorId: 1, content: { watchers, manualStock: {} } };
}

function watcher(user_id: number, statuses: string[]): NightwatchWatcherDTO {
    return { userId: user_id, statuses, items: {}, hasDiscourse: false };
}

describe('nightwatch-status-chain.util', (): void => {
    describe('nightTransition', (): void => {
        it('volatils retirés, soif et déshydratation non reportées, ivre devient gueule de bois', (): void => {
            expect(nightTransition(['drunk', 'drugged', 'immune', 'healed', 'thirsty', 'dehydrated', 'hungover'], false)).toEqual(['hungover']);
        });

        it('blessure non infectée : infection, même immunisé', (): void => {
            expect(sorted(nightTransition(['wounded'], false))).toEqual(['infected', 'wounded']);
            expect(sorted(nightTransition(['wounded', 'immune'], false))).toEqual(['infected', 'wounded']);
        });

        it('goule : ni infection par la blessure, infection retirée', (): void => {
            expect(nightTransition(['wounded', 'infected'], true)).toEqual(['wounded']);
        });

        it('terreur, dépendance et infection restent ; dépendant supposé drogué', (): void => {
            expect(sorted(nightTransition(['addict', 'terrorised', 'infected'], false))).toEqual(['addict', 'drugged', 'infected', 'terrorised']);
        });

        it('chien et clés hors report ignorés', (): void => {
            expect(nightTransition(['dog', 'dogSteak', 'drunk', 'ghoul'], false)).toEqual(['hungover']);
        });
    });

    describe('plannedStatuses', (): void => {
        it('base moins les retraits, plus les ajouts, sans clés goule ni marques', (): void => {
            expect(plannedStatuses(['drunk', 'wounded'], ['notWounded', 'healed', 'dog', 'ghoul', 'notGhoul'])).toEqual(['drunk', 'healed', 'dog']);
        });

        it('ajout et marque du même statut : compté une fois', (): void => {
            expect(plannedStatuses(['drunk'], ['notDrunk', 'drunk'])).toEqual(['drunk']);
            expect(plannedStatuses([], ['drunk', 'notDrunk'])).toEqual(['drunk']);
        });
    });

    describe('toggledStatuses', (): void => {
        it('décocher un statut reporté écrit sa marque ; le recocher la retire', (): void => {
            expect(toggledStatuses(['drunk'], [], 'drunk')).toEqual(['notDrunk']);
            expect(toggledStatuses(['drunk'], ['notDrunk'], 'drunk')).toEqual([]);
        });

        it('décocher un ajout retire la clé ; cocher un statut absent l\'ajoute', (): void => {
            expect(toggledStatuses([], ['immune'], 'immune')).toEqual([]);
            expect(toggledStatuses([], [], 'immune')).toEqual(['immune']);
        });

        it('statut à la fois reporté et ajouté : décoché pour de bon', (): void => {
            const next: string[] = toggledStatuses(['drunk'], ['drunk'], 'drunk');
            expect(plannedStatuses(['drunk'], next)).toEqual([]);
        });

        it('blessure reportée décochée : Convalescent coché', (): void => {
            expect(sorted(toggledStatuses(['wounded'], [], 'wounded'))).toEqual(['healed', 'notWounded']);
            expect(toggledStatuses([], ['wounded'], 'wounded')).toEqual([]);
        });

        it('ivre et gueule de bois s\'excluent', (): void => {
            expect(sorted(toggledStatuses(['hungover'], [], 'drunk'))).toEqual(['drunk', 'notHungover']);
            expect(toggledStatuses([], ['drunk'], 'hungover')).toEqual(['hungover']);
        });

        it('chien et chien avec steak s\'excluent', (): void => {
            expect(toggledStatuses([], ['dog', 'immune'], 'dogSteak')).toEqual(['immune', 'dogSteak']);
        });
    });

    describe('realStatuses', (): void => {
        it('les 11 statuts de l\'état réel, aucun sans citoyen', (): void => {
            const citizen: NightwatchCitizenStateDTO = {
                userId: 1, name: 'A', isShunned: false, isGhoul: false, isDrugged: true, isDrunk: true, isThirsty: true, isImmune: true,
                isTerrorised: true, isDehydrated: true, isAddict: true, isInfected: true, isHungOver: true, isWounded: true, isHealed: true,
                bag: {}, bagBroken: {}, chest: {}, chestBroken: {}
            };
            const all: string[] = ['drugged', 'drunk', 'thirsty', 'immune', 'terrorised', 'dehydrated', 'addict', 'infected', 'hungover', 'wounded', 'healed'];
            expect(sorted(realStatuses(citizen))).toEqual(sorted(all));
            expect(realStatuses(undefined)).toEqual([]);
        });
    });

    describe('plannedGhoul', (): void => {
        it('la saisie du plan l\'emporte sur la page citoyens', (): void => {
            expect(plannedGhoul(['ghoul'], false)).toBe(true);
            expect(plannedGhoul(['notGhoul'], true)).toBe(false);
            expect(plannedGhoul([], true)).toBe(true);
        });
    });

    describe('chainBase', (): void => {
        it('jour courant : base réelle', (): void => {
            expect(chainBase([], 10, 1, 10, ['drunk'], false)).toEqual(['drunk']);
        });

        it('ivre à J, J+1 sans proposition : gueule de bois à J+1, plus rien à J+2', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(1, ['drunk'])])];
            expect(chainBase(plans, 11, 1, 10, [], false)).toEqual(['hungover']);
            expect(chainBase(plans, 12, 1, 10, [], false)).toEqual([]);
        });

        it('statut reporté retiré à J : absent de la transition', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(1, ['notTerrorised'])])];
            expect(chainBase(plans, 11, 1, 10, ['terrorised'], false)).toEqual([]);
        });

        it('veilleur absent de J : transition de sa base seule', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(2, ['drunk'])])];
            expect(chainBase(plans, 11, 1, 10, ['wounded'], false)).toEqual(sorted(['infected', 'wounded']));
        });

        it('goule forcée dans le plan : blessure sans infection', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(1, ['ghoul'])])];
            expect(chainBase(plans, 11, 1, 10, ['wounded'], false)).toEqual(['wounded']);
        });

        it('goule forcée gardée les nuits suivantes, même hors proposition', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(1, ['ghoul'])]), plan(11, [])];
            expect(chainBase(plans, 12, 1, 10, ['wounded'], false)).toEqual(['wounded']);
        });

        it('goule retirée gardée les nuits suivantes', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(10, [watcher(1, ['notGhoul'])]), plan(11, [])];
            expect(chainBase(plans, 12, 1, 10, ['wounded'], true)).toEqual(['infected', 'wounded']);
        });

        it('jours passés de la liste ignorés', (): void => {
            const plans: NightwatchPlanDTO[] = [plan(8, [watcher(1, ['drunk'])]), plan(10, [watcher(1, [])])];
            expect(chainBase(plans, 11, 1, 10, [], false)).toEqual([]);
        });
    });
});
