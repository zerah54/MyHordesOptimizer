import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, Injector, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { catchError, debounceTime, map, Observable, of, switchMap } from 'rxjs';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { Imports } from '../../../_abstract_model/types/_types';
import { CamperRow, CampingsStore, SpotRow } from '../campings.store';
import {
    CampingCamperNightDTO,
    CampingNightDTO,
    CampingSpotDTO,
    CampingSuggestionDTO,
    CampingSuggestionGoal,
    CampingSuggestionRequestDTO
} from '../campings.types';
import { toImprovements } from '../campings.util';
import { availableObjects, compareSuggestion, hintText, missingHints, spotCampItems, SpotSuggestion } from '../campings-suggestion.util';

const angular_common: Imports = [DecimalPipe];
const material_modules: Imports = [MatButtonModule, MatButtonToggleModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressBarModule,
                                   MatTooltipModule];

/** Délai avant de recalculer pendant une saisie. */
export const SUGGESTION_DELAY_MS: number = 300;
const DEFAULT_CAMP_ITEMS_PER_CAMPER: number = 3;
/** Limites de l'API. */
const MAX_CAMP_ITEMS_PER_CAMPER: number = 10;
const MAX_VALUE: number = 1000;

export interface CampingSuggestionDialogData {
    /** Seul lieu concerné ; nul = tous ceux qui ne sont pas prêts. */
    readonly spot_id: number | null;
}

/** Limites saisies ; nulles pour un champ vide. */
type Limits = Readonly<Record<'defenseObjects' | 'campItems' | 'campItemsPerCamper' | 'actionPoints', number | null>>;

/** Demande et version du plan auxquelles la proposition doit répondre. */
interface SuggestionTarget {
    readonly request: CampingSuggestionRequestDTO;
    readonly version: number;
}

interface SuggestionAnswer {
    readonly target: SuggestionTarget;
    /** Nulle après un échec. */
    readonly suggestion: CampingSuggestionDTO | null;
}

/** Chiffre du bilan, avant et après la proposition. */
interface Comparison {
    readonly key: string;
    readonly title: string;
    readonly before: number;
    readonly after: number;
    /** Total auquel le rapporter. */
    readonly total?: number;
}

/** Campeur cité dans la proposition. */
interface CamperMention {
    readonly name: string;
    readonly value: number;
}

interface SuggestionRow extends SpotSuggestion {
    readonly title: string;
    readonly tombs: readonly string[];
    /** Consignes qui seront ajoutées au lieu. */
    readonly added_instructions: readonly string[];
    readonly camp_items: readonly CamperMention[];
    /** Campeurs encore sous leur plafond, avec leur chance. */
    readonly below_cap: readonly CamperMention[];
    readonly camp_items_before: number;
    readonly camp_items_after: number;
}

/** Équipement proposé pour la nuit ou pour un lieu, recalculé à chaque réglage ; rien n'est enregistré avant « Appliquer ». */
@Component({
    selector: 'mho-camping-suggestion-dialog',
    templateUrl: './camping-suggestion-dialog.component.html',
    styleUrls: ['./camping-suggestion-dialog.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...material_modules]
})
export class CampingSuggestionDialogComponent {
    protected readonly store: CampingsStore = inject(CampingsStore);
    private readonly data: CampingSuggestionDialogData = inject<CampingSuggestionDialogData>(MAT_DIALOG_DATA);
    private readonly dialog_ref: MatDialogRef<CampingSuggestionDialogComponent> = inject<MatDialogRef<CampingSuggestionDialogComponent>>(MatDialogRef);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly MAX_CAMP_ITEMS_PER_CAMPER: number = MAX_CAMP_ITEMS_PER_CAMPER;
    protected readonly MAX_VALUE: number = MAX_VALUE;
    protected readonly toImprovements: (points: number) => number = toImprovements;

    /** Nom du lieu concerné ; nul pour toute la nuit. */
    protected readonly spot_title: string | null = this.store.spots().find((row: SpotRow): boolean => row.spot.id === this.data.spot_id)?.title ?? null;
    protected readonly ready_count: Signal<number> = computed((): number => this.data.spot_id === null
        ? this.store.spots().filter((row: SpotRow): boolean => row.spot.isDone).length
        : 0);

    protected readonly goal: WritableSignal<CampingSuggestionGoal> = signal<CampingSuggestionGoal>('Night');
    protected readonly limits: WritableSignal<Limits> = signal<Limits>(this.defaultLimits());

    /** Demande à envoyer ; nulle si une limite manque ou sort de ses bornes. */
    private readonly request: Signal<CampingSuggestionRequestDTO | null> = computed((): CampingSuggestionRequestDTO | null => {
        const { defenseObjects, campItems, campItemsPerCamper, actionPoints }: Limits = this.limits();
        return isWithin(defenseObjects, MAX_VALUE) && isWithin(campItems, MAX_VALUE) && isWithin(campItemsPerCamper, MAX_CAMP_ITEMS_PER_CAMPER)
        && (actionPoints === null || isWithin(actionPoints, MAX_VALUE))
            ? { goal: this.goal(), spotId: this.data.spot_id, defenseObjects, campItems, campItemsPerCamper, actionPoints }
            : null;
    });
    /** Nul tant que la demande n'est pas valable ou qu'une modification du plan s'enregistre. */
    private readonly target: Signal<SuggestionTarget | null> = computed((): SuggestionTarget | null => {
        const request: CampingSuggestionRequestDTO | null = this.request();
        const version: number | null = this.store.plan_version();
        return request === null || version === null || this.store.saving() ? null : { request, version };
    });
    private readonly answer: WritableSignal<SuggestionAnswer | null> = signal<SuggestionAnswer | null>(null);

    protected readonly is_valid: Signal<boolean> = computed((): boolean => this.request() !== null);
    protected readonly is_pending: Signal<boolean> = computed((): boolean => this.is_valid() && this.answer()?.target !== this.target());
    protected readonly has_failed: Signal<boolean> = computed((): boolean => !this.is_pending() && this.answer()?.suggestion === null);
    /** Dernière proposition reçue, encore affichée pendant le calcul de la suivante. */
    private readonly suggestion: WritableSignal<CampingSuggestionDTO | null> = signal<CampingSuggestionDTO | null>(null);

    /** Lieux dont l'équipement change, ou qui gardent un campeur sous son plafond. */
    protected readonly rows: Signal<SuggestionRow[]> = computed((): SuggestionRow[] => {
        const suggestion: CampingSuggestionDTO | null = this.suggestion();
        const rows: ReadonlyMap<number, SpotRow> = new Map<number, SpotRow>(this.store.spots().map((row: SpotRow): [number, SpotRow] => [row.spot.id, row]));
        return suggestion === null ? [] : compareSuggestion(suggestion, [...rows.values()].map((row: SpotRow): CampingSpotDTO => row.spot), this.store.night())
            .map((spot: SpotSuggestion): SuggestionRow => toRow(spot, rows.get(spot.spot.id)))
            .filter((row: SuggestionRow): boolean => row.is_changed || row.below_cap.length > 0);
    });
    protected readonly is_unchanged: Signal<boolean> = computed((): boolean => !this.rows().some((row: SuggestionRow): boolean => row.is_changed));

    protected readonly comparisons: Signal<Comparison[]> = computed((): Comparison[] => {
        const before: CampingNightDTO | null = this.store.night();
        const after: CampingNightDTO | undefined = this.suggestion()?.night;
        return before === null || after === undefined ? [] : [
            { key: 'expected', title: $localize`Survivants`, before: before.expectedSurvivors, after: after.expectedSurvivors, total: after.campersCount },
            { key: 'below-cap', title: $localize`Sous leur plafond`, before: before.campersBelowCap, after: after.campersBelowCap },
            { key: 'action-points', title: $localize`PA de camping`, before: before.actionPoints, after: after.actionPoints },
            { key: 'defense-objects', title: $localize`Objets de défense`, before: before.defenseObjects.planned, after: after.defenseObjects.planned },
            { key: 'camp-items', title: $localize`Objets de camping`, before: before.campItems.planned, after: after.campItems.planned }
        ];
    });

    public constructor() {
        toObservable(this.target).pipe(
            debounceTime(SUGGESTION_DELAY_MS),
            switchMap((target: SuggestionTarget | null): Observable<SuggestionAnswer | null> => target === null
                ? of(null)
                : this.store.suggest(target.request).pipe(
                    catchError((): Observable<null> => of(null)),
                    map((suggestion: CampingSuggestionDTO | null): SuggestionAnswer => ({ target, suggestion })))),
            takeUntilDestroyed()
        ).subscribe((answer: SuggestionAnswer | null): void => {
            this.answer.set(answer);
            this.suggestion.update((suggestion: CampingSuggestionDTO | null): CampingSuggestionDTO | null => answer?.suggestion ?? suggestion);
        });
        // Nuit supprimée entre-temps : plus rien à proposer.
        effect((): void => {
            if (this.store.plan_version() === null) {
                this.dialog_ref.close();
            }
        });
    }

    protected setLimit(limit: keyof Limits, value: string): void {
        this.limits.update((limits: Limits): Limits => ({ ...limits, [limit]: value.trim() === '' ? null : Number(value) }));
    }

    protected apply(): void {
        const suggestion: CampingSuggestionDTO | null = this.suggestion();
        if (suggestion !== null && !this.is_pending() && !this.is_unchanged()) {
            this.store.applyEquipment(suggestion.version, this.rows()
                .filter((row: SuggestionRow): boolean => row.is_changed)
                .map((row: SuggestionRow): SuggestionRow['equipment'] => row.equipment));
            this.dialog_ref.close();
        }
    }

    private defaultLimits(): Limits {
        const night: CampingNightDTO | null = this.store.night();
        return {
            defenseObjects: night === null ? 0 : availableObjects(night.defenseObjects),
            campItems: night === null ? 0 : availableObjects(night.campItems),
            campItemsPerCamper: DEFAULT_CAMP_ITEMS_PER_CAMPER,
            actionPoints: null
        };
    }
}

/**
 * Ouvre la proposition d'équipement.
 * @param {MatDialog} dialog Service des boîtes de dialogue.
 * @param {Injector} injector Injecteur de la page, qui porte son `CampingsStore`.
 * @param {number | null} spot_id Seul lieu concerné ; nul = tous ceux qui ne sont pas prêts.
 */
export function openSuggestion(dialog: MatDialog, injector: Injector, spot_id: number | null): void {
    dialog.open<CampingSuggestionDialogComponent, CampingSuggestionDialogData>(CampingSuggestionDialogComponent, {
        data: { spot_id }, injector, width: '52rem', maxWidth: '95vw'
    });
}

function isWithin(value: number | null, max: number): value is number {
    return value !== null && Number.isInteger(value) && value >= 0 && value <= max;
}

function toRow(suggestion: SpotSuggestion, row: SpotRow | undefined): SuggestionRow {
    const names: ReadonlyMap<number, string> = new Map<number, string>((row?.campers ?? []).map((camper: CamperRow): [number, string] => [camper.camper.userId, camper.name]));
    const nameOf: (user_id: number) => string = (user_id: number): string => names.get(user_id) ?? '?';
    const living: CampingCamperNightDTO[] = suggestion.after.campers.filter((camper: CampingCamperNightDTO): boolean => !camper.isDead);
    const living_ids: ReadonlySet<number> = new Set<number>(living.map((camper: CampingCamperNightDTO): number => camper.userId));
    return {
        ...suggestion,
        title: row?.title ?? '?',
        tombs: suggestion.equipment.campers
            .filter((camper: SpotSuggestion['equipment']['campers'][number]): boolean => camper.tomb && living_ids.has(camper.userId))
            .map((camper: SpotSuggestion['equipment']['campers'][number]): string => nameOf(camper.userId)),
        added_instructions: suggestion.is_changed ? missingHints(suggestion.spot.instructions, suggestion.after.hints).map(hintText) : [],
        camp_items: living.filter((camper: CampingCamperNightDTO): boolean => camper.objects > 0)
            .map((camper: CampingCamperNightDTO): CamperMention => ({ name: nameOf(camper.userId), value: camper.objects })),
        below_cap: living.flatMap(({ userId: user_id, odds }: CampingCamperNightDTO): CamperMention[] =>
            odds !== null && odds.boundedProbability < (odds.maxProbability ?? 100) ? [{ name: nameOf(user_id), value: odds.boundedProbability }] : []),
        camp_items_before: spotCampItems(suggestion.before),
        camp_items_after: spotCampItems(suggestion.after)
    };
}
