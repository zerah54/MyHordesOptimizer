import { Route } from '@angular/router';

import { ROUTE_DESCRIPTION_KEY, ROUTE_SEO_KEY } from '../_core/services/seo-title-strategy';
import { BuildingsComponent } from './buildings/buildings.component';
import { HeroSkillsComponent } from './hero-skills/hero-skills.component';
import { ITEM_ROUTE_PARAM, itemSeoResolver, legacyItemLinkGuard } from './items/item-route';
import { ItemsComponent } from './items/items.component';
import { MiscellaneousInfoComponent } from './miscellaneous-info/miscellaneous-info.component';
import { PrivateTownsComponent } from './private-towns/private-towns.component';
import { RecipesComponent } from './recipes/recipes.component';
import { RuinsComponent } from './ruins/ruins.component';
import { WikiComponent } from './wiki.component';

/** Les sept pages sont désormais des enfants de `WikiComponent` : il porte l'en-tête et la
 *  sous-navigation, elles ne portent plus que leur contenu. */
export default [
    {
        path: '',
        component: WikiComponent,
        children: [
            { path: '', redirectTo: 'items', pathMatch: 'full' },
            {
                path: 'miscellaneous-info',
                component: MiscellaneousInfoComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Informations diverses`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Informations diverses sur MyHordes : actions sur les objets, calculateur de morts par désespoir et autres données utiles.` }
            },
            {
                path: 'hero-skills',
                component: HeroSkillsComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Pouvoirs`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Les pouvoirs des héros de MyHordes et leurs effets.` }
            },
            {
                path: 'buildings',
                component: BuildingsComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Chantiers`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Tous les chantiers de MyHordes : ressources et PA nécessaires, défense apportée et arbre de construction.` }
            },
            {
                path: 'items',
                component: ItemsComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Objets`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Tous les objets de MyHordes et leur fiche : catégorie, actions possibles et recettes qui les utilisent ou les produisent.` },
                canActivate: [legacyItemLinkGuard],
                runGuardsAndResolvers: 'paramsOrQueryParamsChange',
                // Enfants sans composant : le catalogue reste la même instance d'une fiche à l'autre.
                children: [
                    { path: '', children: [] },
                    { path: `:${ITEM_ROUTE_PARAM}`, children: [], resolve: { [ROUTE_SEO_KEY]: itemSeoResolver } }
                ]
            },
            {
                path: 'recipes',
                component: RecipesComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Recettes`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Toutes les recettes de MyHordes : assemblages, transformations et ouvertures d'objets, avec leurs ingrédients et leurs résultats.` }
            },
            {
                path: 'ruins',
                component: RuinsComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Bâtiments`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Les bâtiments de l'Outre-Monde de MyHordes : distance, objets à y fouiller et places de camping.` }
            },
            {
                path: 'private-towns',
                component: PrivateTownsComponent,
                title: 'MyHordes Optimizer' + ' - ' + $localize`Wiki` + ' - ' + $localize`Villes privées`,
                data: { [ROUTE_DESCRIPTION_KEY]: $localize`Les options de création des villes privées de MyHordes et leurs valeurs selon le type de ville.` }
            }
        ]
    }
] satisfies Route[];
