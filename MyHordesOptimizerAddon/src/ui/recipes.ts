import { getRecipes } from '../api/recipes';
import { mh_optimizer_window_id, repo_img_hordes_url } from '../config/constants';
import type { I18nLabel, MhoRecipe } from '../types';
import { getI18N } from '../utils/i18n';
import { fixMhCompiledImg } from '../utils/misc';

/** Affiche l'onglet Recettes du wiki. */
export function displayRecipes(): void {
    getRecipes().then((recipes: MhoRecipe[]): void => {
        if (recipes) {
            document.getElementById(mh_optimizer_window_id + '-tab-content')?.appendChild(buildRecipesList(recipes));
        }
    });
}

/** Liste des recettes : un titre puis un tableau par section, une recette par ligne. */
export function buildRecipesList(recipes: MhoRecipe[]): HTMLDivElement {
    const recipes_list: HTMLDivElement = document.createElement('div');
    recipes_list.id = 'recipes-list';

    let table: HTMLTableElement | null = null;
    recipes.forEach((recipe: MhoRecipe, index: number): void => {
        const type: { id: string; label: I18nLabel } | string = recipe.type;
        const previous: { id: string; label: I18nLabel } | string | undefined = recipes[index - 1]?.type;
        if (table === null || typeKey(previous) !== typeKey(type)) {
            const category_text: HTMLSpanElement = document.createElement('span');
            category_text.textContent = typeof type === 'string' ? type : getI18N(type.label);

            const category_container: HTMLDivElement = document.createElement('div');
            category_container.classList.add('mho-category', 'mho-header');
            category_container.appendChild(category_text);
            recipes_list.appendChild(category_container);

            table = document.createElement('table');
            table.classList.add('recipes');
            recipes_list.appendChild(table);
        }
        table.appendChild(getRecipeElement(recipe));
    });
    return recipes_list;
}

/** Identifiant du type de recette, qu'il soit fourni seul ou avec son libellé. */
function typeKey(type: { id: string } | string | undefined): string | undefined {
    return typeof type === 'object' ? type.id : type;
}

/** Affiche une recette */

export function getRecipeElement(recipe) {
    const recipe_container = document.createElement('tr');
    recipe_container.classList.add('recipe');

    const recipe_type_container = document.createElement('td');
    recipe_container.appendChild(recipe_type_container);

    const recipe_type_img = document.createElement('img');
    recipe_type_img.title = getI18N(recipe.type.label);
    recipe_type_img.setAttribute('style', 'margin-left: 0.5em; margin-right: 0.5em');
    switch (recipe.type.id ?? recipe.type) {
        case 'Recipe::ManualAnywhere':
            recipe_type_img.src = repo_img_hordes_url + 'log/citizen.gif';
            break;
        case 'Recipe::WorkshopTypeTechSpecific':
            recipe_type_img.src = repo_img_hordes_url + 'building/small_techtable.gif';
            break;
        case 'Recipe::WorkshopType':
        case 'Recipe::WorkshopTypeShamanSpecific':
            recipe_type_img.src = repo_img_hordes_url + 'log/workshop.gif';
            break;
        case 'Recipe::ManualInside':
        case 'Recipe::ManualOutside':
        default:
            recipe_type_img.src = repo_img_hordes_url + 'icons/small_move.gif';
            break;
    }
    recipe_type_container.appendChild(recipe_type_img);

    const compos_cell = document.createElement('td');
    compos_cell.classList.add('items', 'components');

    const compos_container = document.createElement('div');
    recipe.components.forEach((compo) => {
        const compo_container = document.createElement('span');
        compo_container.classList.add('item');
        if (compo.id === recipe.provoking?.id) {
            compo_container.classList.add('mho-recipe-provoking');
        }

        const component_img = document.createElement('img');
        component_img.src = repo_img_hordes_url + fixMhCompiledImg(compo?.item?.img ?? compo?.img);
        component_img.title = getI18N(compo?.item?.label ?? compo?.label);
        compo_container.appendChild(component_img);

        compos_container.appendChild(compo_container);
    });
    compos_cell.appendChild(compos_container);
    recipe_container.appendChild(compos_cell);

    const transform_img_container = document.createElement('td');
    recipe_container.appendChild(transform_img_container);

    const transform_img = document.createElement('img');
    transform_img.alt = '=>';
    transform_img.src = repo_img_hordes_url + 'icons/small_move.gif';
    transform_img.setAttribute('style', 'margin-left: 0.5em; margin-right: 0.5em');
    transform_img_container.appendChild(transform_img);

    const results_cell = document.createElement('td');
    results_cell.classList.add('items', 'results');

    const results_container = document.createElement('div');
    recipe.result.forEach((result) => {
        const result_container = document.createElement('span');
        result_container.classList.add('item');

        const result_img = document.createElement('img');
        result_img.src = repo_img_hordes_url + fixMhCompiledImg(result.item?.img);
        result_img.title = getI18N(result.item.label);
        result_container.appendChild(result_img);

        if (result.probability !== 1) {
            const result_proba = document.createElement('span');
            result_proba.setAttribute('style', 'font-style: italic; color: #ddab76;');
            result_proba.classList.add('label_text');
            result_proba.innerText = Math.round(result.probability * 100) + '%';
            result_container.appendChild(result_proba);
        }

        results_container.appendChild(result_container);
    });
    results_cell.appendChild(results_container);
    recipe_container.appendChild(results_cell);
    return recipe_container;
}

/**
 * Crée un bouton d'aide
 * @param {string} text_to_display    Le contenu de la popup d'aide
 */
