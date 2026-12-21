import { HttpErrorResponse, HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import moment from 'moment';
import { catchError, defer, map, Observable, of, shareReplay, Subscriber, tap } from 'rxjs';

import {
    endOfParisDay,
    getItemsWithExpirationDate,
    getRuinsWithExpirationDate,
    getTown,
    setItemsWithExpirationDate,
    setRuinsWithExpirationDate,
} from '../../_core/utilities/localstorage.util';
import { BuildingDTO } from '../dto/building.dto';
import { HeroSkillDTO } from '../dto/hero-skill.dto';
import { ItemDTO, ItemEmotesDTO } from '../dto/item.dto';
import { RecipeDTO } from '../dto/recipe.dto';
import { RuinDTO } from '../dto/ruin.dto';
import { dtoToModelArray } from '../types/_common.class';
import { Building } from '../types/building.class';
import { HeroSkill } from '../types/hero-skill.class';
import { Item } from '../types/item.class';
import { Recipe } from '../types/recipe.class';
import { Ruin } from '../types/ruin.class';
import { GlobalService } from './_global.service';

@Injectable({ providedIn: 'root' })
export class ApiService extends GlobalService {

    /** La locale */
    private readonly locale: string = moment.locale();

    /** Catalogue partagé en mémoire jusqu'à minuit (heure de Paris), comme le cache local ; null tant qu'il n'est pas demandé. */
    private catalog: { items$: Observable<Item[]>, expire_at: number } | null = null;

    /**
     * Récupère la balise forum des objets ; vide si l'API ne la fournit pas, les posts restent alors sans emote.
     * @returns {Observable<ItemEmotesDTO>} Balises par uid.
     */
    public getItemEmotes(): Observable<ItemEmotesDTO> {
        return super.get<ItemEmotesDTO>(`${this.API_URL}/Fetcher/ItemEmotes`, true, undefined, true).pipe(
            map((response: HttpResponse<ItemEmotesDTO>): ItemEmotesDTO => response.body ?? {}),
            catchError((): Observable<ItemEmotesDTO> => of({}))
        );
    }

    /**
     * Catalogue des objets, sans données de ville ; gardé en mémoire et en cache local jusqu'à minuit.
     *
     * @returns {Observable<Item[]>}
     */
    public getItems(): Observable<Item[]> {
        return defer((): Observable<Item[]> => {
            if (this.catalog === null || Date.now() >= this.catalog.expire_at) {
                this.catalog = {
                    // Un échec n'est pas gardé (shareReplay se réabonne), une liste vide non plus
                    items$: this.loadItems().pipe(
                        tap((items: Item[]): void => {
                            if (items.length === 0) this.catalog = null;
                        }),
                        shareReplay({ bufferSize: 1, refCount: false })
                    ),
                    expire_at: endOfParisDay().valueOf()
                };
            }
            // Copie : un appelant peut trier sa liste sur place ; les objets, eux, ne sont que lus
            return this.catalog.items$.pipe(map((items: Item[]): Item[] => [...items]));
        });
    }

    /**
     * Catalogue des objets avec les quantités en banque et en liste de courses de la ville affichée ; jamais mis en
     * cache, ces quantités changent à chaque mise à jour. Sans ville, le catalogue seul.
     *
     * @returns {Observable<Item[]>}
     */
    public getTownItems(): Observable<Item[]> {
        return defer((): Observable<Item[]> => {
            const town_id: number | undefined = getTown()?.town_id;
            return town_id ? this.fetchItems(town_id) : this.getItems();
        });
    }

    /** Catalogue du cache local, sinon de l'API. */
    private loadItems(): Observable<Item[]> {
        return defer((): Observable<Item[]> => {
            const saved_items: Item[] = getItemsWithExpirationDate();
            if (saved_items.length > 0) {
                return of(saved_items);
            }
            return this.fetchItems(null).pipe(tap((items: Item[]): void => setItemsWithExpirationDate(items)));
        });
    }

    /** Appel du catalogue ; avec `town_id`, enrichi des données de la ville. */
    private fetchItems(town_id: number | null): Observable<Item[]> {
        return super.get<ItemDTO[]>(`${this.API_URL}/Fetcher/items${town_id ? '?townId=' + town_id : ''}`).pipe(
            map((response: HttpResponse<ItemDTO[]>): Item[] => dtoToModelArray(Item, response.body).filter((item: Item) => item.id !== 302))
        );
    }

    /**
     * Récupère la liste des bâtiments
     *
     * @returns {Observable<Ruin[]>}
     */
    /**
     * Référentiel des chantiers de ville, pour la page wiki.
     *
     * Pas de cache local : la liste est petite (166 entrées) et ne change qu'aux mises à jour du
     * jeu — le cache des objets et des ruines existe parce qu'ils sont lus à chaque écran.
     */
    public getBuildings(): Observable<Building[]> {
        return new Observable((sub: Subscriber<Building[]>) => {
            super.get<BuildingDTO[]>(`${this.API_URL}/Fetcher/Buildings`)
                .subscribe({
                    next: (response: HttpResponse<BuildingDTO[]>) => {
                        sub.next(dtoToModelArray(Building, response.body));
                    },
                    error: (error: HttpErrorResponse) => {
                        sub.error(error);
                    }
                });
        });
    }

    public getRuins(force?: boolean): Observable<Ruin[]> {
        return new Observable((sub: Subscriber<Ruin[]>) => {
            const saved_ruins: Ruin[] = getRuinsWithExpirationDate();
            if (saved_ruins && saved_ruins.length > 0 && !force) {
                sub.next(saved_ruins);
            } else {
                super.get<RuinDTO[]>(`${this.API_URL}/Fetcher/ruins`)
                    .subscribe({
                        next: (response: HttpResponse<RuinDTO[]>) => {
                            const ruins: Ruin[] = dtoToModelArray(Ruin, response.body).sort((a: Ruin, b: Ruin) => {
                                if (a.label[this.locale].localeCompare(b.label[this.locale]) < 0) {
                                    return -1;
                                }
                                if (a.label[this.locale].localeCompare(b.label[this.locale]) > 0) {
                                    return 1;
                                }
                                return 0;
                            });
                            setRuinsWithExpirationDate(ruins);

                            sub.next(ruins);
                        },
                        error: (error: HttpErrorResponse) => {
                            sub.error(error);
                        }
                    });
            }
        });
    }

    /**
     * Récupère la liste des pouvoirs héro
     *
     * @returns {Observable<HeroSkill[]>}
     */
    public getHeroSkill(): Observable<HeroSkill[]> {
        return new Observable((sub: Subscriber<HeroSkill[]>) => {
            super.get<HeroSkillDTO[]>(`${this.API_URL}/Fetcher/heroSkills`)
                .subscribe({
                    next: (response: HttpResponse<HeroSkillDTO[]>) => {
                        const skills: HeroSkill[] = dtoToModelArray(HeroSkill, response.body).sort((a: HeroSkill, b: HeroSkill) => {
                            if (a.days_needed < b.days_needed) {
                                return -1;
                            }
                            if (a.days_needed > b.days_needed) {
                                return 1;
                            }
                            return 0;
                        });
                        sub.next(skills);
                    },
                    error: (error: HttpErrorResponse) => {
                        sub.error(error);
                    }
                });
        });
    }

    /**
     * Récupère la liste des recettes
     *
     * @returns {Observable<Recipe[]>}
     */
    public getRecipes(): Observable<Recipe[]> {
        return new Observable((sub: Subscriber<Recipe[]>) => {
            super.get<RecipeDTO[]>(`${this.API_URL}/Fetcher/recipes`)
                .subscribe({
                    next: (response: HttpResponse<RecipeDTO[]>) => {
                        sub.next(dtoToModelArray(Recipe, response.body));
                    },
                    error: (error: HttpErrorResponse) => {
                        sub.error(error);
                    }
                });
        });
    }
}

