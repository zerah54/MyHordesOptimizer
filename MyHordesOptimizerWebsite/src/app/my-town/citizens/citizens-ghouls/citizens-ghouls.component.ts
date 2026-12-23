import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    Injector,
    OnInit,
    Signal,
    signal,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxChange, MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, concatMap, EMPTY, forkJoin, Observable, Subject, take } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { GhoulDayMealsDTO, GhoulDTO, GhoulMealKey, GhoulSettingsDTO, GhoulTrackingDTO } from '../../../_abstract_model/dto/ghoul.dto';
import { StandardColumn } from '../../../_abstract_model/interfaces';
import { GhoulService } from '../../../_abstract_model/services/ghoul.service';
import { TownService } from '../../../_abstract_model/services/town.service';
import { Imports } from '../../../_abstract_model/types/_types';
import { Citizen } from '../../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../../_abstract_model/types/citizen-info.class';
import { TypedCellDefDirective } from '../../../_core/directives/typed-cell-def.directive';
import { ColumnIdPipe } from '../../../_core/pipes/column-id.pipe';
import { ClipboardService } from '../../../_core/services/clipboard.service';
import { TownContextService } from '../../../_core/services/town-context.service';
import { getTown } from '../../../_core/utilities/localstorage.util';
import { AvatarComponent } from '../../../_shared/avatar/avatar.component';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../../_shared/confirm-dialog/confirm-dialog.component';
import { mention } from '../../buildings/planning/forum-post.util';
import { GhoulDialogComponent, GhoulDialogData, GhoulDialogResult } from './ghoul-dialog/ghoul-dialog.component';
import { GhoulForumLine, ghoulForumPost } from './ghoul-forum-post.util';
import {
    effectiveChaosDay,
    GHOUL_MEAL_KEYS,
    GHOUL_MEAL_REDUCTIONS,
    GhoulDay,
    GhoulTimeline,
    ghoulTimeline,
    GhoulTownContext,
    isTownStateKnown,
    toggleMeal
} from './ghoul-voracity.util';

const components: Imports = [AvatarComponent];
const directives: Imports = [TypedCellDefDirective];
const pipes: Imports = [ColumnIdPipe];
const material_modules: Imports = [MatButtonModule, MatCheckboxModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatTableModule, MatTooltipModule];

/** Jours à venir affichés après aujourd'hui, pour prévoir les repas. */
const PLANNED_DAYS: number = 7;

/** Repas affichable. */
interface MealOption {
    key: GhoulMealKey;
    label: string;
    img: string;
    /** Points de voracité retirés. */
    reduction: number;
}

/** Ligne du tableau. */
interface GhoulRow {
    citizen: Citizen;
    ghoul: GhoulDTO;
    timeline: GhoulTimeline;
}

interface DayColumn extends StandardColumn {
    /** Nul pour les colonnes fixes. */
    day: number | null;
    /** État de la ville ce jour-là ; nul pour les colonnes fixes. */
    town_state: DayTownState | null;
}

/** `normal` et `chaos` (dévastation comprise) : état réel, non modifiable. `unknown` et `planned` : prévision modifiable, `follows` : jour suivant la prévision. */
type DayTownState = 'normal' | 'chaos' | 'unknown' | 'planned' | 'follows';

/** Suivi déclaratif des goules : voracité et repas de chacune, jour par jour, passés et prévus. */
@Component({
    selector: 'mho-citizens-ghouls',
    templateUrl: './citizens-ghouls.component.html',
    styleUrls: ['./citizens-ghouls.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...components, ...directives, ...material_modules, ...pipes]
})
export class CitizensGhoulsComponent implements OnInit {

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly today: number = getTown()?.day || 1;
    protected readonly tracking: WritableSignal<GhoulTrackingDTO | null> = signal<GhoulTrackingDTO | null>(null);

    private readonly town_context: TownContextService = inject(TownContextService);
    /** Le suivi révèle qui est goule : réservé aux citoyens de la ville, l'API le refuse aux autres. */
    protected readonly can_read: Signal<boolean> = this.town_context.isCitizen;
    protected readonly can_edit: Signal<boolean> = this.town_context.canContribute;

    private readonly citizens: WritableSignal<Citizen[]> = signal<Citizen[]>([]);

    private readonly town: Signal<GhoulTownContext> = computed((): GhoulTownContext => ({
        today: this.today,
        settings: this.tracking()?.settings ?? { chaosDay: null },
        state: this.tracking()?.townState ?? { lastNormalDay: null, chaosDay: null }
    }));

    protected readonly rows: Signal<GhoulRow[]> = computed((): GhoulRow[] => {
        const citizens: Map<number, Citizen> = new Map<number, Citizen>(this.citizens().map((citizen: Citizen): [number, Citizen] => [citizen.id, citizen]));
        return (this.tracking()?.ghouls ?? []).flatMap((ghoul: GhoulDTO): GhoulRow[] => {
            const citizen: Citizen | undefined = citizens.get(ghoul.userId);
            if (citizen === undefined) {
                return [];
            }
            // Citoyen mort sans dernier jour saisi : rien à prévoir à partir d'aujourd'hui.
            const followed: GhoulDTO = citizen.is_dead === true && ghoul.endDay === null ? { ...ghoul, endDay: this.today - 1 } : ghoul;
            return [{ citizen, ghoul, timeline: ghoulTimeline(followed, this.town()) }];
        });
    });

    protected readonly meal_options: readonly MealOption[] = mealOptions();

    /** Du premier jour suivi au dernier jour prévu, repas ou chaos. */
    private readonly days: Signal<number[]> = computed((): number[] => {
        const ghouls: GhoulDTO[] = this.rows().map((row: GhoulRow): GhoulDTO => row.ghoul);
        const first: number = Math.min(this.today, ...ghouls.map((ghoul: GhoulDTO): number => ghoul.startDay));
        const last: number = Math.max(this.today + PLANNED_DAYS, this.town().settings.chaosDay ?? 0,
                                      ...ghouls.map((ghoul: GhoulDTO): number => ghoul.startDay),
                                      ...ghouls.flatMap((ghoul: GhoulDTO): number[] => ghoul.days.map((entry: GhoulDayMealsDTO): number => entry.day + 1)));
        return Array.from({ length: last - first + 1 }, (_: unknown, index: number): number => first + index);
    });

    protected readonly columns: Signal<DayColumn[]> = computed((): DayColumn[] => [
        { id: 'avatar_name', header: $localize`Citoyen`, class: 'center', sticky: true, day: null, town_state: null },
        { id: 'follow_up', header: $localize`Suivi`, class: '', day: null, town_state: null },
        ...this.days().map((day: number): DayColumn => ({ id: `day_${day}`, header: $localize`J${day}:day:`, class: 'day', day, town_state: this.townStateOf(day) }))
    ]);

    private readonly ghoul_service: GhoulService = inject(GhoulService);
    private readonly town_service: TownService = inject(TownService);
    private readonly clipboard: ClipboardService = inject(ClipboardService);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly injector: Injector = inject(Injector);
    private readonly host: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Écritures envoyées une par une : la réponse d'une ancienne ne doit pas écraser une saisie plus récente. */
    private readonly writes: Subject<Observable<GhoulTrackingDTO>> = new Subject<Observable<GhoulTrackingDTO>>();
    private pending_writes: number = 0;

    public constructor() {
        this.writes
            .pipe(
                concatMap((write$: Observable<GhoulTrackingDTO>): Observable<GhoulTrackingDTO> => write$.pipe(
                    // L'intercepteur affiche l'erreur ; on repart de ce que l'API a vraiment enregistré.
                    catchError((): Observable<GhoulTrackingDTO> => this.ghoul_service.getTracking(this.mapId()).pipe(
                        catchError((): Observable<never> => {
                            this.pending_writes--;
                            return EMPTY;
                        })
                    ))
                )),
                takeUntilDestroyed()
            )
            .subscribe((tracking: GhoulTrackingDTO): void => {
                this.pending_writes--;
                if (this.pending_writes === 0) {
                    this.tracking.set(tracking);
                }
            });
    }

    public ngOnInit(): void {
        if (!this.can_read()) {
            return;
        }
        // take(1) : getCitizens() ne se termine pas, forkJoin l'attendrait sans fin.
        forkJoin({ citizen_info: this.town_service.getCitizens().pipe(take(1)), tracking: this.ghoul_service.getTracking(this.mapId()) })
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(({ citizen_info, tracking }: { citizen_info: CitizenInfo; tracking: GhoulTrackingDTO }): void => {
                this.citizens.set(citizen_info.citizens);
                this.tracking.set(tracking);
                afterNextRender((): void => this.showToday(), { injector: this.injector });
            });
    }

    /** Citoyen de la ligne, pour garder les lignes du tableau entre deux saisies. */
    protected readonly trackRow = (_: number, row: GhoulRow): number => row.citizen.id;

    /**
     * Repas d'un jour à afficher dans sa case.
     * @param {GhoulDay} day Jour.
     * @returns {MealOption[]} Repas.
     */
    protected mealsOf(day: GhoulDay): MealOption[] {
        return this.meal_options.filter((option: MealOption): boolean => day.meals.includes(option.key));
    }

    /**
     * Ce repas est-il saisi ?
     * @param {number} user_id Goule.
     * @param {number} day Jour.
     * @param {GhoulMealKey} meal Repas.
     * @returns {boolean} Vrai s'il l'est.
     */
    protected hasMeal(user_id: number, day: number, meal: GhoulMealKey): boolean {
        return this.mealKeys(user_id, day).includes(meal);
    }

    /** Coche ou décoche un repas ; affiché tout de suite, enregistré ensuite. */
    protected toggle(user_id: number, day: number, meal: GhoulMealKey): void {
        const tracking: GhoulTrackingDTO | null = this.tracking();
        if (tracking === null || !this.can_edit()) {
            return;
        }
        const meals: GhoulMealKey[] = toggleMeal(this.mealKeys(user_id, day), meal);
        this.tracking.set({
            ...tracking,
            ghouls: tracking.ghouls.map((ghoul: GhoulDTO): GhoulDTO => ghoul.userId !== user_id ? ghoul : {
                ...ghoul,
                days: [...ghoul.days.filter((entry: GhoulDayMealsDTO): boolean => entry.day !== day), ...(meals.length > 0 ? [{ day, meals }] : [])]
            })
        });
        this.write(this.ghoul_service.saveMeals(this.mapId(), user_id, day, meals));
    }

    /** Prévoit la ville en chaos ou dévastée à partir de ce jour, ou retire la prévision. */
    protected savePlannedChaos(day: number, change: MatCheckboxChange): void {
        const tracking: GhoulTrackingDTO | null = this.tracking();
        if (tracking === null) {
            return;
        }
        const settings: GhoulSettingsDTO = { chaosDay: change.checked ? day : null };
        this.tracking.set({ ...tracking, settings });
        this.write(this.ghoul_service.saveSettings(this.mapId(), settings));
    }

    protected addGhoul(): void {
        const declared: Set<number> = new Set<number>((this.tracking()?.ghouls ?? []).map((ghoul: GhoulDTO): number => ghoul.userId));
        const citizens: Citizen[] = this.citizens()
            .filter((citizen: Citizen): boolean => citizen.is_dead !== true && !declared.has(citizen.id))
            .sort((a: Citizen, b: Citizen): number => a.name.localeCompare(b.name));
        this.openDialog({ citizens, ghoul: null, today: this.today });
    }

    protected editGhoul(row: GhoulRow): void {
        this.openDialog({ citizens: [row.citizen], ghoul: row.ghoul, today: this.today });
    }

    protected removeGhoul(row: GhoulRow): void {
        this.dialog
            .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
                data: {
                    title: $localize`Confirmer`,
                    text: $localize`Retirer ${row.citizen.name}:name: du suivi ? Ses repas saisis seront perdus.`
                }
            })
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((confirm: boolean | undefined): void => {
                if (confirm === true) {
                    this.write(this.ghoul_service.deleteGhoul(this.mapId(), row.citizen.id));
                }
            });
    }

    /** Copie le message forum d'un jour. */
    protected copyForumPost(day: number): void {
        const lines: GhoulForumLine[] = this.rows().flatMap((row: GhoulRow): GhoulForumLine[] => {
            const ghoul_day: GhoulDay | undefined = row.timeline.days.get(day);
            return ghoul_day === undefined ? [] : [{ mention: mention(row.citizen.name, row.citizen.id), day: ghoul_day }];
        });
        const labels: Record<GhoulMealKey, string> = mealLabels();
        const text: string = ghoulForumPost(lines, {
            ...labels,
            hmeat: ':item_hmeat:',
            bone_meat: ':item_bone_meat:',
            devour: `[bad]${labels.devour}[/bad]`,
            corpse: `[bad]${labels.corpse}[/bad]`
        }, $localize`Doit manger avant l'attaque`);
        this.clipboard.copy(text, $localize`Le message a bien été copié au format forum`);
    }

    /**
     * Nombre de goules qui prennent ce repas un jour donné.
     * @param {number} day Jour.
     * @returns {{ option: MealOption; count: number }[]} Repas pris au moins une fois.
     */
    protected totalsOf(day: number): MealTotal[] {
        return this.meal_options
            .map((option: MealOption): MealTotal => ({
                option,
                count: this.rows().filter((row: GhoulRow): boolean => row.timeline.days.get(day)?.meals.includes(option.key) === true).length
            }))
            .filter((total: MealTotal): boolean => total.count > 0);
    }

    private townStateOf(day: number): DayTownState {
        const town: GhoulTownContext = this.town();
        if (isTownStateKnown(day, town.state)) {
            return town.state.chaosDay !== null && day >= town.state.chaosDay ? 'chaos' : 'normal';
        }
        const chaos_day: number | null = effectiveChaosDay(town);
        if (chaos_day === null || day < chaos_day) {
            return 'unknown';
        }
        return day === chaos_day ? 'planned' : 'follows';
    }

    private mealKeys(user_id: number, day: number): readonly GhoulMealKey[] {
        const ghoul: GhoulDTO | undefined = this.tracking()?.ghouls.find((candidate: GhoulDTO): boolean => candidate.userId === user_id);
        return ghoul?.days.find((entry: GhoulDayMealsDTO): boolean => entry.day === day)?.meals ?? [];
    }

    private openDialog(data: GhoulDialogData): void {
        this.dialog
            .open<GhoulDialogComponent, GhoulDialogData, GhoulDialogResult>(GhoulDialogComponent, { data })
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((result: GhoulDialogResult | undefined): void => {
                if (result !== undefined) {
                    this.write(this.ghoul_service.saveGhoul(this.mapId(), result.user_id, result.request));
                }
            });
    }

    private write(write$: Observable<GhoulTrackingDTO>): void {
        this.pending_writes++;
        this.writes.next(write$);
    }

    private mapId(): number {
        return getTown()?.town_id ?? 0;
    }

    /** Une ville avancée a des dizaines de jours : le tableau s'ouvre sur aujourd'hui, s'il n'est pas déjà visible. */
    private showToday(): void {
        const container: HTMLElement | null = this.host.nativeElement.querySelector<HTMLElement>('.table-container');
        const today: HTMLElement | null = this.host.nativeElement.querySelector<HTMLElement>('th.today');
        if (container !== null && today !== null && today.getBoundingClientRect().right > container.getBoundingClientRect().right) {
            today.scrollIntoView({ inline: 'center', block: 'nearest' });
        }
    }
}

/** Nombre de goules par repas. */
interface MealTotal {
    option: MealOption;
    count: number;
}

const MEAL_IMAGES: Readonly<Record<GhoulMealKey, string>> = {
    hmeat: 'item/item_hmeat.gif',
    cadaver: 'item/item_cadaver.gif',
    bone_meat: 'item/item_bone_meat.gif',
    devour: 'emotes/cannibal.gif',
    corpse: 'icons/death.gif',
    protection: 'status/status_hsurvive.gif'
};

/**
 * Libellés des repas, termes du jeu.
 * @returns {Record<GhoulMealKey, string>} Libellés.
 */
function mealLabels(): Record<GhoulMealKey, string> {
    return {
        hmeat: $localize`Viande humaine`,
        cadaver: $localize`Cadavre d’un voyageur`,
        bone_meat: $localize`Os charnu`,
        devour: $localize`Dévorer un citoyen`,
        corpse: $localize`Dévorer un cadavre en ville`,
        protection: $localize`Vaincre la mort`
    };
}

/**
 * Repas proposés, dans l'ordre d'affichage.
 * @returns {MealOption[]} Repas.
 */
function mealOptions(): MealOption[] {
    const labels: Record<GhoulMealKey, string> = mealLabels();
    return GHOUL_MEAL_KEYS.map((key: GhoulMealKey): MealOption => ({
        key, label: labels[key], img: HORDES_IMG_REPO + MEAL_IMAGES[key], reduction: GHOUL_MEAL_REDUCTIONS[key]
    }));
}
