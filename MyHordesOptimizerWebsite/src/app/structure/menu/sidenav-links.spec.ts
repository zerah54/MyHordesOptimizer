import { environment } from '../../../environments/environment';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { setTown } from '../../_core/utilities/localstorage.util';
import { sitePage } from '../../_core/utilities/site-pages';
import { ProgramMenuService } from '../../my-town/program/program-menu.service';
import { buildSidenavLinks, SidenavLinks } from './sidenav-links';

describe('buildSidenavLinks', (): void => {
    function townChildren(program_visible: boolean = true): SidenavLinks[] {
        const links: SidenavLinks[] = buildSidenavLinks(
            { isReadonly: (): boolean => false } as unknown as TownContextService,
            { visible: (): boolean => program_visible } as unknown as ProgramMenuService
        );
        return links.find((link: SidenavLinks): boolean => link.isTownRoot === true)?.children ?? [];
    }

    /** Pages de « Ma ville », intertitres aplatis. */
    function townPages(program_visible: boolean = true): SidenavLinks[] {
        return townChildren(program_visible).flatMap((link: SidenavLinks): SidenavLinks[] => link.heading ? link.children ?? [] : [link]);
    }

    /** Suffixes des pages d'un intertitre. */
    function suffixes(heading: SidenavLinks | undefined): (string | undefined)[] {
        return (heading?.children ?? []).map((link: SidenavLinks): string | undefined => link.townSuffix);
    }

    it('regroupe les pages de « Ma ville » sous les intertitres Ville et Organisation', (): void => {
        const [back, city, organization]: SidenavLinks[] = townChildren();

        expect(townChildren().length).toBe(3);
        expect(back.returnHome).toBe(true);
        expect(city.label).toBe('Ville');
        expect(city.heading).toBe(true);
        expect(organization.label).toBe('Organisation');
        expect(organization.heading).toBe(true);
        expect(suffixes(city)).toEqual(['map', 'bank', 'citizens', 'stats']);
        expect(suffixes(organization)).toEqual(['wishlist', 'expeditions', 'buildings', 'nightwatch', 'campings', 'program']);
    });

    it('masque un intertitre dont aucune page n\'est autorisée', (): void => {
        const [, city, organization]: SidenavLinks[] = townChildren();
        (organization.children ?? []).forEach((link: SidenavLinks): void => {
            link.authorized = (): boolean => false;
        });

        expect(organization.authorized()).toBe(false);
        expect(city.authorized()).toBe(true);
    });

    it('garde « Revenir à ma ville » en tête, hors intertitre', (): void => {
        expect(townChildren()[0].returnHome).toBe(true);
        expect(townChildren()[0].heading).toBeUndefined();
    });

    it('propose « Mon programme » en dernier dans l\'intertitre Organisation', (): void => {
        expect(suffixes(townChildren()[2]).at(-1)).toBe('program');
    });

    it('prend libellé et icône des pages dans le registre du site', (): void => {
        const bank: SidenavLinks | undefined = townPages().find((link: SidenavLinks): boolean => link.townSuffix === 'bank');

        expect(bank?.label).toBe(sitePage('townBank').label);
        expect(bank && 'icon' in bank).toBe(true);
        expect(bank?.icon).toBe(sitePage('townBank').icon);
    });

    it('en production, propose « Campings » dès qu\'on est en ville', (): void => {
        const entry: SidenavLinks | undefined = townPages().find((link: SidenavLinks): boolean => link.townSuffix === 'campings');
        const production: boolean = environment.production;
        try {
            environment.production = true;
            setTown(null);
            expect(entry?.authorized()).toBe(false);

            setTown(Object.assign(new TownDetails(), { town_id: 42, day: 5 }));
            expect(entry?.authorized()).toBe(true);
        } finally {
            environment.production = production;
            setTown(null);
        }
    });

    it('cache « Mon programme » quand le service le dit', (): void => {
        const entry: SidenavLinks | undefined = townPages(false).find((link: SidenavLinks): boolean => link.townSuffix === 'program');

        expect(entry?.authorized()).toBe(false);
    });

    it('ne propose plus « Mes pré-villes » dans le menu latéral (il vit dans le menu utilisateur)', (): void => {
        const links: SidenavLinks[] = buildSidenavLinks(
            { isReadonly: (): boolean => false } as unknown as TownContextService,
            { visible: (): boolean => true } as unknown as ProgramMenuService
        );

        expect(links.map((link: SidenavLinks): string | undefined => link.path)).not.toContain('pre-town');
    });
});
