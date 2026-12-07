import { CommonModule, DecimalPipe, formatNumber } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import moment from 'moment';
import { catchError, debounceTime, forkJoin, of, Subject, take } from 'rxjs';

import { RefinementViewDTO } from '../../_abstract_model/dto/refinement.dto';
import { HomeEnum } from '../../_abstract_model/enum/home.enum';
import { BuildingPlanService } from '../../_abstract_model/services/building-plan.service';
import { BuiltBuildingsService } from '../../_abstract_model/services/built-buildings.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { TownStatisticsService } from '../../_abstract_model/services/town-statistics.service';
import { I18nLabels, Imports } from '../../_abstract_model/types/_types';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../_abstract_model/types/citizen-info.class';
import { EstimationsResult } from '../../_abstract_model/types/estimations-result.class';
import { HomeWithValue } from '../../_abstract_model/types/home.class';
import { TownDetails } from '../../_abstract_model/types/town-details.class';
import { computeReconstructedHomeDefense } from '../../_abstract_model/utils/citizen-home-defense.util';
import { SnackbarService } from '../../_core/services/snackbar.service';
import { getTown } from '../../_core/utilities/localstorage.util';
import { decodeSnapshot, toBoundedNumber, TOOL_SNAPSHOT_PARAM } from '../../_core/utilities/tool-snapshot.util';
import { PageTitleComponent } from '../../_shared/page-title/page-title.component';
import { ToolPresetsComponent } from '../../_shared/tool-presets/tool-presets.component';
import { FORTIFIED_HOMES_UID } from '../../my-town/buildings/planning/defense-rules.const';
import { HomeReferentialDTO } from '../../my-town/buildings/planning/home-referential.types';
import { BuildingPlanDTO, BuildingPlansDTO, BuildingPlanStateDTO, TownDefenseStateDTO } from '../../my-town/buildings/planning/plan.types';
import { PlanDefenseService } from '../../my-town/buildings/planning/plan-defense.service';
import { CitizenRef, homeDefenseGainsByCitizen } from '../../my-town/buildings/planning/plan-evaluation.util';
import { citizenRefs, homeLevelRefs } from '../../my-town/buildings/planning/planning-data.util';

/** Nombre de paliers d'habitation dans le jeu (niveaux 0 à 8 : Lit de camp → Château). */
const HOUSE_LEVEL_COUNT: number = 9;

/** Délai d'inactivité avant de relancer la simulation, pour ne pas recalculer à chaque frappe. */
const COMPUTE_DEBOUNCE_MS: number = 400;

/** Version du format de snapshot ; un snapshot d'une autre version est refusé. */
const SNAPSHOT_VERSION: number = 1;

/** Bornes d'un snapshot : il vient d'un lien ou d'un preset, donc d'ailleurs que de la saisie bornée par le gabarit. */
const SNAPSHOT_MAX_VALUE: number = 1_000_000;
const SNAPSHOT_MAX_CITIZENS: number = 100;
const SNAPSHOT_MAX_DAY: number = 1000;
const SNAPSHOT_MAX_ITERATIONS: number = 100_000;
const MIN_ITERATIONS: number = 100;

/** Graine fixe du risque estimé (une par nuit simulée) : chaque essai de la dichotomie rejoue les mêmes nuits. */
const RISK_SEED: number = 0x4d484f;

/** Générateur pseudo-aléatoire déterministe (mulberry32), même contrat que Math.random. */
function seededRandom(seed: number): () => number {
    let state: number = seed >>> 0;
    return (): number => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t: number = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const angular_common: Imports = [CommonModule, FormsModule];
const components: Imports = [ToolPresetsComponent, PageTitleComponent];
const pipes: Imports = [DecimalPipe];
const material_modules: Imports = [
    MatButtonModule, MatButtonToggleModule, MatCardModule, MatCheckboxModule,
    MatExpansionModule,
    MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule, MatSlideToggleModule, MatTooltipModule
];

type DoorState = 'closed' | 'open' | 'open_long';

const DOOR_STATES: readonly DoorState[] = ['closed', 'open', 'open_long'];

function isDoorState(value: unknown): value is DoorState {
    return DOOR_STATES.some((state: DoorState): boolean => state === value);
}

/** Statistiques agrégées d'un rang (citoyen le plus attaqué = rang 1). */
interface RankStat {
    rank: number;
    mean: number;
    min: number;
    max: number;
    p5: number;
    p95: number;
    death_probability: number;
}

/** Ligne éditable de défense personnelle, une par citoyen ciblable. */
interface CitizenDefenseRow {
    label: string;
    /** Vrai si {@link label} est un nom réel (mode « Ma ville »), faux si c'est un libellé générique. */
    named: boolean;
    defense: number;
}

/** Statistiques agrégées d'un citoyen nommé (identité réelle, contrairement au rang). */
interface CitizenStat {
    label: string;
    named: boolean;
    defense: number;
    mean: number;
    death_probability: number;
}

/** Statistiques agrégées de tous les citoyens ciblables partageant la même défense. */
interface DefenseGroupStat {
    defense: number;
    count: number;
    mean: number;
    death_probability: number;
    /** Noms des citoyens nommés du groupe (mode « Ma ville »), vide si aucun (pas d'infobulle dans ce cas). */
    names: string[];
}

/** Probabilité d'obtenir exactement / au moins `deaths` morts sur l'ensemble des citoyens ciblés. */
interface DeathHistogramEntry {
    deaths: number;
    probability: number;
    at_least_probability: number;
}

/** Miroir de {@link DeathHistogramEntry} : probabilité d'obtenir exactement / au moins `survivors` survivants. */
interface SurvivorHistogramEntry {
    survivors: number;
    probability: number;
    at_least_probability: number;
}

/** Résultat d'un scénario (favorable ou défavorable selon le tirage 45..55). */
export interface ScenarioResult {
    label: string;
    factor: number;
    max_active: number;
    attacking: number;
    ranks: RankStat[];
    citizens: CitizenStat[];
    defense_groups: DefenseGroupStat[];
    death_histogram: DeathHistogramEntry[];
    survivor_histogram: SurvivorHistogramEntry[];
    touched_mean: number;
    touched_min: number;
    touched_max: number;
    deaths_mean: number;
    deaths_min: number;
    deaths_max: number;
    death_at_least_one: number;
    survivor_at_least_one: number;
}

@Component({
    selector: 'mho-overflow',
    templateUrl: './overflow.component.html',
    styleUrls: ['./overflow.component.scss'],
    imports: [...angular_common, ...components, ...material_modules, ...pipes],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class OverflowComponent implements OnInit {

    protected readonly locale: string = moment.locale();
    protected readonly my_town: TownDetails | null = getTown();

    /** Mode « Ma ville » (valeurs pré-remplies et verrouillées) vs « Hors ville » (tout manuel). */
    protected in_town: boolean = !!this.my_town;
    // --- Chaîne d'attaque ---
    /** Attaque estimée (nombre de zombies, après facteur d'âmes rouges). Signal : réassignée depuis
     *  {@link applyTownValues} (forkJoin asynchrone), lue par le propre template. */
    protected readonly attack: WritableSignal<number> = signal(500);
    /** Défense totale de la ville (telle qu'affichée en jeu). */
    protected town_defense: number = 300;
    /** État de la porte au moment de l'attaque. */
    protected door_state: DoorState = 'closed';
    /** Défense de veille collective des veilleurs. */
    protected watch_defense: number = 0;
    // --- Contexte ville (pour le facteur de zombies actifs et le ciblage) ---
    /** Jour d'attaque (détermine le nombre de citoyens ciblés). */
    protected day: number = 1;
    /** Nombre de citoyens vivants et présents en ville (cibles potentielles). Signal : voir {@link attack}. */
    protected readonly nb_alive: WritableSignal<number> = signal(40);
    /** Population de la ville (nombre de places, dénominateur du facteur actif). */
    protected population: number = 40;
    /** Nombre d'habitations par niveau (index = niveau, 0 = Lit de camp ... 8 = Château). Signal : voir {@link attack}. */
    protected readonly house_counts: WritableSignal<number[]> = signal(new Array(HOUSE_LEVEL_COUNT).fill(0));
    /** Libellés des paliers d'habitation, dans la langue courante. */
    protected readonly house_labels: string[] = (HomeEnum.HOUSE_LEVEL.value.house_options ?? [])
        .map((labels: I18nLabels) => (<Record<string, string>><unknown>labels)[this.locale] ?? labels['en']);
    protected chaos: boolean = false;
    protected devastated: boolean = false;
    // --- Répartition / mortalité ---
    /** Défense de maison par défaut, mort si zombies > def. Sert aussi à pré-remplir {@link citizen_defenses}. */
    protected home_defense: number = 0;
    /** Nombre d'itérations Monte-Carlo. */
    protected iterations: number = 10000;
    /** Affichage de la répartition finale : nombre de morts ou de survivants (même distribution, lue dans l'autre sens). */
    protected histogram_view: 'deaths' | 'survivors' = 'deaths';
    /** Risque accepté (en %) d'avoir au moins un mort, pour le calcul inverse ; `null` (champ vidé) le désactive. */
    protected risk_threshold: number | null = 0;
    /** Plus grand débordement dont le risque d'au moins un mort reste sous {@link risk_threshold} ; `null` si désactivé. */
    protected readonly allowed_overflow: WritableSignal<number | null> = signal(null);
    /** Défense à atteindre pour ce débordement (de ville porte fermée, de veille porte ouverte) ; `null` si désactivé. */
    protected readonly required_defense: WritableSignal<number | null> = signal(null);
    // --- Résultats de compute(), tous mutés depuis un .subscribe() (debounce ou forkJoin) : signaux. ---
    protected readonly overflow_after_watch: WritableSignal<number> = signal(0);
    protected readonly targeted_count: WritableSignal<number> = signal(0);
    private factor_min: number = 0;
    private factor_max: number = 0;
    /** Nombre de zombies actifs (bornes), déduit du facteur et plafonné par le débordement. */
    protected readonly active_zombies_min: WritableSignal<number> = signal(0);
    protected readonly active_zombies_max: WritableSignal<number> = signal(0);
    /** Vrai si le débordement plafonne déjà l'attaque au minimum du facteur : favorable et défavorable sont alors identiques. */
    protected readonly bounds_saturated: WritableSignal<boolean> = signal(false);
    /** Défense personnelle éditable par citoyen ciblable, pré-remplie avec {@link home_defense}. */
    protected readonly citizen_defenses: WritableSignal<CitizenDefenseRow[]> = signal([]);
    /** Scénario détaillé (facteur retiré à chaque itération), affiché avec le détail complet (rangs, citoyens, histogramme). */
    protected readonly scenarios: WritableSignal<ScenarioResult[]> = signal([]);
    /** Bornes encadrantes (facteur figé à 45 % / 55 %), affichées en complément du réaliste sans onglet séparé. */
    protected readonly favorable: WritableSignal<ScenarioResult | null> = signal(null);
    protected readonly defavorable: WritableSignal<ScenarioResult | null> = signal(null);
    /** Le scénario réaliste, celui dont le bandeau de chiffres clés rend compte. */
    protected readonly realistic: Signal<ScenarioResult | null> = computed((): ScenarioResult | null => this.scenarios()[0] ?? null);
    /**
     * Étendue des défenses personnelles, montrée sur l'en-tête replié du panneau : elle suffit à
     * voir qu'une valeur est aberrante sans dérouler quarante champs. Mise en forme ici plutôt que
     * dans le gabarit, où les espaces entre blocs `@if` s'additionnaient en blancs doubles.
     * `null` tant qu'il n'y a personne — une étendue sur une liste vide ne veut rien dire.
     */
    protected readonly defenseRangeLabel: Signal<string | null> = computed((): string | null => {
        const rows: CitizenDefenseRow[] = this.citizen_defenses();
        if (rows.length === 0) return null;
        let min: number = rows[0].defense;
        let max: number = rows[0].defense;
        for (const row of rows) {
            if (row.defense < min) min = row.defense;
            if (row.defense > max) max = row.defense;
        }
        const format: (value: number) => string = (value: number): string => formatNumber(value, this.locale, '1.0-0');
        return min === max ? format(min) : `${format(min)}–${format(max)}`;
    });
    /** Fournit {@link toSnapshot} au menu de presets, qui l'appelle à la demande (copie du lien, enregistrement). */
    protected readonly snapshot_provider: () => Record<string, unknown> = (): Record<string, unknown> => this.toSnapshot();
    private readonly town_statistics_service: TownStatisticsService = inject(TownStatisticsService);
    private readonly town_service: TownService = inject(TownService);
    private readonly built_buildings_service: BuiltBuildingsService = inject(BuiltBuildingsService);
    private readonly building_plan_service: BuildingPlanService = inject(BuildingPlanService);
    private readonly plan_defense_service: PlanDefenseService = inject(PlanDefenseService);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly router: Router = inject(Router);
    private readonly snackbar_service: SnackbarService = inject(SnackbarService);
    /** Niveau d'habitation au tercile, dérivé de house_counts (formule du jeu). */
    private habitation_level: number = 0;
    /** Citoyens vivants connus (mode « Ma ville »), pour étiqueter et pré-remplir {@link citizen_defenses}. */
    private known_citizens: Citizen[] = [];
    /** Chantier « Habitations fortifiées » construit ; faux s'il est inconnu (état non synchronisé). */
    private fortified_homes: boolean = false;
    /** Défense de maison gagnée par citoyen avec le plan de chantiers choisi ; nulle sans plan choisi. */
    protected planned_home_gains: ReadonlyMap<number, number> | null = null;
    /** Ajoute à la défense des citoyens les travaux de maison du plan de chantiers choisi. */
    protected use_plan_homes: boolean = true;
    /** Plan de chantiers dont la défense projetée remplace la défense réelle ; nul = défense réelle. */
    protected selected_plan_id: number | null = null;
    /** Défense réelle synchronisée de la ville ; nulle si indisponible. */
    private real_defense: TownDefenseStateDTO | null = null;
    /** Plans de chantiers de la ville. */
    private town_plans: BuildingPlanDTO[] = [];
    /** Référentiel des habitations, pour les travaux de maison du plan choisi. */
    private home_referential: HomeReferentialDTO | null = null;
    // --- Résultats déterministes ---
    private overflow_after_defense: number = 0;
    /** Demandes de recalcul émises par les champs de saisie, regroupées par {@link COMPUTE_DEBOUNCE_MS}. */
    private readonly compute_request: Subject<void> = new Subject<void>();

    public constructor() {
        this.compute_request
            .pipe(debounceTime(COMPUTE_DEBOUNCE_MS), takeUntilDestroyed(this.destroy_ref))
            .subscribe(() => this.compute());
    }

    public ngOnInit(): void {
        const shared: string | null = this.router.routerState.snapshot.root.queryParamMap.get(TOOL_SNAPSHOT_PARAM);
        if (shared !== null && this.loadSnapshot(decodeSnapshot(shared))) {
            return;
        }
        if (this.in_town && this.my_town) {
            this.applyTownValues();
        } else {
            this.compute();
        }
    }

    /** Configuration saisie, sans les noms de citoyens : de quoi la rejouer via un lien ou un preset. */
    protected toSnapshot(): Record<string, unknown> {
        return {
            v: SNAPSHOT_VERSION,
            attack: this.attack(),
            town_defense: this.town_defense,
            door_state: this.door_state,
            watch_defense: this.watch_defense,
            day: this.day,
            nb_alive: this.nb_alive(),
            population: this.population,
            house_counts: [...this.house_counts()],
            chaos: this.chaos,
            devastated: this.devastated,
            home_defense: this.home_defense,
            iterations: this.iterations,
            risk_threshold: this.risk_threshold,
            defenses: this.citizen_defenses().map((row: CitizenDefenseRow): number => row.defense)
        };
    }

    /**
     * Remplace la configuration par celle du snapshot et relance la simulation. Le snapshot est une entrée
     * non fiable : tout est borné, et une valeur absente ou invalide garde la valeur courante.
     * @returns `false` (état intact) si la version du snapshot n'est pas reconnue
     */
    protected applySnapshot(raw: Record<string, unknown>): boolean {
        if (raw['v'] !== SNAPSHOT_VERSION) {
            return false;
        }
        // Le snapshot ne connaît ni la ville ni ses citoyens : « Ma ville » ne doit ni le recouvrir ni le renommer.
        this.in_town = false;
        this.known_citizens = [];
        this.selected_plan_id = null;
        this.planned_home_gains = null;
        this.attack.set(toBoundedNumber(raw['attack'], 0, SNAPSHOT_MAX_VALUE, this.attack()));
        this.town_defense = toBoundedNumber(raw['town_defense'], 0, SNAPSHOT_MAX_VALUE, this.town_defense);
        this.door_state = isDoorState(raw['door_state']) ? raw['door_state'] : this.door_state;
        this.watch_defense = toBoundedNumber(raw['watch_defense'], 0, SNAPSHOT_MAX_VALUE, this.watch_defense);
        this.day = Math.round(toBoundedNumber(raw['day'], 1, SNAPSHOT_MAX_DAY, this.day));
        this.nb_alive.set(Math.round(toBoundedNumber(raw['nb_alive'], 1, SNAPSHOT_MAX_CITIZENS, this.nb_alive())));
        this.population = Math.round(toBoundedNumber(raw['population'], 1, SNAPSHOT_MAX_CITIZENS, this.population));
        this.house_counts.set(this.parseHouseCounts(raw['house_counts']));
        this.devastated = raw['devastated'] === true;
        this.chaos = this.devastated || raw['chaos'] === true;
        this.home_defense = toBoundedNumber(raw['home_defense'], 0, SNAPSHOT_MAX_VALUE, this.home_defense);
        this.iterations = Math.round(toBoundedNumber(raw['iterations'], MIN_ITERATIONS, SNAPSHOT_MAX_ITERATIONS, this.iterations));
        const raw_risk: unknown = raw['risk_threshold'];
        this.risk_threshold = raw_risk === null ? null : toBoundedNumber(raw_risk, 0, 100, this.risk_threshold ?? 0);
        this.citizen_defenses.set(this.parseDefenses(raw['defenses']));
        this.compute();
        return true;
    }

    /** Applique un snapshot venu d'un lien ou d'un preset, et avertit l'utilisateur s'il est illisible ou d'une version inconnue. */
    protected loadSnapshot(raw: Record<string, unknown> | null): boolean {
        const applied: boolean = raw !== null && this.applySnapshot(raw);
        if (!applied) {
            this.snackbar_service.warningSnackbar($localize`Configuration illisible ou d'une version incompatible.`);
        }
        return applied;
    }

    /** Bascule entre le mode pré-rempli « Ma ville » et le mode manuel « Hors ville » (citoyens génériques à la défense par défaut). */
    protected changeInTownMode(): void {
        if (this.in_town && this.my_town) {
            this.applyTownValues();
        } else {
            this.known_citizens = [];
            this.selected_plan_id = null;
            this.planned_home_gains = null;
            this.citizen_defenses.set([]);
            this.compute();
        }
    }

    /** Plans de chantiers du jour saisi, à partir du jour courant de la ville. */
    protected dayPlans(): BuildingPlanDTO[] {
        const current_day: number = this.my_town?.day ?? Infinity;
        return this.day >= current_day ? this.town_plans.filter((plan: BuildingPlanDTO): boolean => plan.day === this.day) : [];
    }

    /** Nouveau jour : un plan d'un autre jour ne s'applique plus, on revient à la défense réelle. */
    protected changeDay(): void {
        const selected: BuildingPlanDTO | undefined = this.town_plans.find((plan: BuildingPlanDTO): boolean => plan.id === this.selected_plan_id);
        if (selected !== undefined && selected.day !== this.day) {
            this.selectPlan(null);
        } else {
            this.scheduleCompute();
        }
    }

    /**
     * Défense de ville tirée du plan choisi (défense projetée et travaux de maison) ou, sans plan, de la défense réelle.
     * @param {number | null} plan_id Plan choisi ; nul = défense réelle.
     */
    protected selectPlan(plan_id: number | null): void {
        this.selected_plan_id = plan_id;
        const plan: BuildingPlanDTO | undefined = this.town_plans.find((candidate: BuildingPlanDTO): boolean => candidate.id === plan_id);
        this.planned_home_gains = plan === undefined || this.home_referential === null
            ? null
            : homeDefenseGainsByCitizen(plan.content, this.plannableCitizens(this.known_citizens), homeLevelRefs(this.home_referential, new Map<string, number>(), this.locale));
        this.citizen_defenses.set([]);
        if (plan === undefined || this.my_town === null) {
            this.applyRealDefense();
            this.compute();
            return;
        }
        this.plan_defense_service.projectedDefense(plan.id, this.my_town.day)
            .pipe(take(1), takeUntilDestroyed(this.destroy_ref))
            .subscribe((projected: number | null): void => {
                if (this.selected_plan_id !== plan.id) {
                    return;
                }
                if (projected === null) {
                    this.selectPlan(null);
                    return;
                }
                this.town_defense = Math.max(0, projected - (this.real_defense?.watchmen ?? 0));
                this.compute();
            });
    }

    /** Défense réelle : le total affiché en jeu compte les veilleurs, que le calcul retire à part via la défense de veille. */
    private applyRealDefense(): void {
        const total: number | null | undefined = this.real_defense?.total;
        if (total === null || total === undefined) {
            return;
        }
        const watchmen: number = this.real_defense?.watchmen ?? 0;
        this.town_defense = Math.max(0, total - watchmen);
        this.watch_defense = watchmen;
    }

    /** Recalcule la défense des citoyens connus avec ou sans les travaux de maison du plan de chantiers. */
    protected changePlanHomes(): void {
        this.citizen_defenses.set([]);
        this.compute();
    }

    /**
     * Citoyens vus par le plan de chantiers ; une habitation de niveau inconnu (-1) n'est pas comptée de 0, car sa défense est
     * déjà dans `house_defense`.
     * @param {Citizen[]} citizens Citoyens vivants.
     * @returns {CitizenRef[]} Citoyens du plan.
     */
    private plannableCitizens(citizens: Citizen[]): CitizenRef[] {
        const unknown_level: Set<number> = new Set<number>(citizens
            .filter((citizen: Citizen): boolean => (this.houseLevelOf(citizen) ?? -1) < 0)
            .map((citizen: Citizen): number => citizen.id));
        return citizenRefs(citizens).map((ref: CitizenRef): CitizenRef => unknown_level.has(ref.userId) ? { ...ref, homeLevel: null } : ref);
    }

    /**
     * Défense reconstituée d'un citoyen connu, plus ses travaux de maison du plan de chantiers effectif si la case est cochée.
     * @param {Citizen} citizen Citoyen.
     * @returns {number} Défense.
     */
    private knownCitizenDefense(citizen: Citizen): number {
        const planned: number = this.use_plan_homes ? this.planned_home_gains?.get(citizen.id) ?? 0 : 0;
        return computeReconstructedHomeDefense(citizen, this.fortified_homes) + planned;
    }

    /** Écrase la défense de chaque citoyen par la défense par défaut. Sans effet si le champ est vidé. */
    protected applyHomeDefenseToAll(): void {
        const defense: number = this.home_defense;
        if (typeof defense !== 'number' || Number.isNaN(defense)) {
            return;
        }
        this.citizen_defenses.update((rows: CitizenDefenseRow[]): CitizenDefenseRow[] =>
            rows.map((row: CitizenDefenseRow): CitizenDefenseRow => ({ ...row, defense })));
        this.compute();
    }

    /** Demande un recalcul différé : utilisé par les champs saisis au clavier, où chaque frappe est une valeur intermédiaire. */
    /**
     * Nouvelle défense par défaut. Les citoyens génériques qui avaient encore l'ancienne valeur par
     * défaut la suivent ; une défense saisie à la main, ou reconstituée pour un citoyen connu, reste.
     */
    protected changeHomeDefense(value: number | null): void {
        const previous: number = this.home_defense;
        this.home_defense = value as number;
        if (typeof value === 'number' && !Number.isNaN(value) && value !== previous) {
            this.citizen_defenses.update((rows: CitizenDefenseRow[]): CitizenDefenseRow[] => rows.map((row: CitizenDefenseRow): CitizenDefenseRow =>
                !row.named && row.defense === previous ? { ...row, defense: value } : row));
        }
        this.scheduleCompute();
    }

    protected scheduleCompute(): void {
        this.compute_request.next();
    }

    /**
     * Écrit la défense du citoyen `index` dans la liste courante, puis planifie un recalcul. Passe par l'index et non par la
     * ligne du gabarit : un recalcul remplace les lignes, et une frappe traitée avant le rendu suivant viserait une ligne périmée.
     */
    protected setCitizenDefense(index: number, value: number | null): void {
        this.citizen_defenses.update((rows: CitizenDefenseRow[]): CitizenDefenseRow[] =>
            rows.map((row: CitizenDefenseRow, i: number): CitizenDefenseRow => i === index ? { ...row, defense: value as number } : row));
        this.scheduleCompute();
    }

    /** La dévastation implique toujours le chaos en jeu (TownHandler::devastateTown coche les deux ensemble) : les cases sont donc liées. */
    protected changeDevastated(): void {
        if (this.devastated) {
            this.chaos = true;
        }
        this.compute();
    }

    /** Nombre total d'habitations renseignées (pour vérifier qu'aucune n'est oubliée ou comptée deux fois). */
    protected totalHouses(): number {
        return this.house_counts().reduce((a: number, b: number) => a + b, 0);
    }

    /** Met à jour le nombre d'habitations d'un niveau donné (réassignation immuable du tableau signal). */
    protected setHouseCount(level: number, value: number): void {
        const counts: number[] = [...this.house_counts()];
        counts[level] = value;
        this.house_counts.set(counts);
        this.scheduleCompute();
    }

    /**
     * Rejoue la chaîne du jeu (NightlyHandler::stage2) :
     * attaque → défenses ville → veilleurs → zombies actifs → répartition dans les maisons.
     */
    protected compute(): void {
        const attack: number = Math.max(0, Math.round(this.attack()));
        // La dévastation force la porte ouverte (TownHandler::devastateTown) ; passé la nuit même,
        // elle est toujours ouverte depuis plus de 30 min (aucun code ne la referme jamais).
        const door_open: boolean = this.devastated || this.door_state !== 'closed';
        const door_long: boolean = this.devastated || this.door_state === 'open_long';

        // 1. Défenses de la ville : ignorées si la porte est ouverte.
        this.overflow_after_defense = door_open
            ? attack
            : Math.max(0, attack - Math.max(0, this.town_defense));

        // 2. Veilleurs : leur défense de veille collective est soustraite.
        const overflow_after_watch: number = Math.max(0, this.overflow_after_defense - Math.max(0, this.watch_defense));
        this.overflow_after_watch.set(overflow_after_watch);

        // 3. Nombre de citoyens ciblés : croît avec le jour, plafonné par la population vivante.
        this.targeted_count.set(Math.min(
            10 + 2 * Math.floor(Math.max(0, this.day - 10) / 2),
            Math.max(0, Math.ceil(this.nb_alive()))
        ));

        // 3 bis. Niveau d'habitation au tercile. La dévastation ramène tous les logements au niveau 0
        // (CitizenHomePrototype lv0 = défense 0), donc le tercile aussi.
        this.habitation_level = this.devastated ? 0 : this.computeHabitationLevel();

        // 3 ter. Lignes de défense personnelle, une par citoyen ciblable.
        this.syncCitizenDefenses();

        // 4. Facteur de zombies actifs (base tirée entre 45 et 55 en jeu).
        this.factor_min = this.activeFactor(45, door_open, door_long);
        this.factor_max = this.activeFactor(55, door_open, door_long);
        const active_zombies_min: number = Math.min(Math.round(attack * this.factor_min), overflow_after_watch);
        const active_zombies_max: number = Math.min(Math.round(attack * this.factor_max), overflow_after_watch);
        this.active_zombies_min.set(active_zombies_min);
        this.active_zombies_max.set(active_zombies_max);
        // Si le minimum atteint déjà le débordement, le maximum aussi (monotone) : le facteur ne change plus rien,
        // favorable/défavorable/réaliste finissent avec la même attaque servie.
        this.bounds_saturated.set(active_zombies_min >= overflow_after_watch);

        // Calcul inverse : débordement autorisé pour le risque accepté, puis défense qui le garantit.
        const risk: number | null = this.risk_threshold;
        if (typeof risk === 'number' && Number.isFinite(risk)) {
            const allowed_overflow: number = this.findAllowedOverflow(Math.min(100, Math.max(0, risk)) / 100, attack, door_open, door_long);
            this.allowed_overflow.set(allowed_overflow);
            this.required_defense.set(Math.max(0, attack - allowed_overflow - (door_open ? 0 : Math.max(0, this.watch_defense))));
        } else {
            this.allowed_overflow.set(null);
            this.required_defense.set(null);
        }

        // Scénario détaillé : le facteur est retiré aléatoirement (45–55, un entier comme mt_rand en jeu) à chaque itération.
        this.scenarios.set([
            this.runScenario(
                $localize`Distribution réaliste`,
                () => this.activeFactor(this.drawFactorBase(), door_open, door_long),
                attack
            )
        ]);
        // Bornes encadrantes : facteur figé au minimum (45) et au maximum (55), calculées à côté (pas de bascule).
        this.favorable.set(this.runScenario($localize`Scénario favorable`, () => this.factor_min, attack));
        this.defavorable.set(this.runScenario($localize`Scénario défavorable`, () => this.factor_max, attack));
    }

    /** Détail du facteur de zombies actifs (% de l'attaque et % du débordement réellement servi), pour affichage au survol. */
    protected activeZombiesTooltip(): string {
        const overflow_after_watch: number = this.overflow_after_watch();
        const overflow_min: number = overflow_after_watch > 0 ? this.active_zombies_min() / overflow_after_watch : 0;
        const overflow_max: number = overflow_after_watch > 0 ? this.active_zombies_max() / overflow_after_watch : 0;
        return $localize`${this.formatPercent(this.factor_min)} – ${this.formatPercent(this.factor_max)} de l'attaque
${this.formatPercent(overflow_min)} – ${this.formatPercent(overflow_max)} du débordement`;
    }

    private formatPercent(ratio: number): string {
        return `${Math.round(ratio * 1000) / 10}%`;
    }

    /** Reprend les valeurs connues de la ville courante (jour, chaos, dévastation, attaque affinée ou estimée et habitations). */
    private applyTownValues(): void {
        const town: TownDetails = <TownDetails>this.my_town;
        this.day = town.day;
        this.chaos = town.is_chaos;
        this.devastated = town.is_devaste;

        // Un seul compute() une fois les deux réponses arrivées : sinon la première à résoudre
        // pré-remplit citizen_defenses (noms/défenses) avant que les données réelles soient là.
        forkJoin({
            attack: this.town_statistics_service.getAttackCalculation(town.day, false)
                .pipe(take(1), catchError(() => of(null))),
            citizens: this.town_service.getCitizens()
                .pipe(take(1), catchError(() => of(null))),
            refinement: this.town_statistics_service.getRefinement(town.day)
                .pipe(take(1), catchError(() => of(null))),
            built: this.built_buildings_service.builtUids()
                .pipe(take(1), catchError(() => of(null))),
            plans: this.building_plan_service.getPlans()
                .pipe(take(1), catchError(() => of(null))),
            homes: this.building_plan_service.getHomeReferential()
                .pipe(take(1), catchError(() => of(null))),
            state: this.building_plan_service.getState(true)
                .pipe(take(1), catchError(() => of(null)))
        })
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(({ attack, citizens: citizensInfo, refinement, built, plans, homes, state }: {
                attack: EstimationsResult | null; citizens: CitizenInfo | null; refinement: RefinementViewDTO | null; built: ReadonlySet<string> | null;
                plans: BuildingPlansDTO | null; homes: HomeReferentialDTO | null; state: BuildingPlanStateDTO | null
            }) => {
                this.fortified_homes = built?.has(FORTIFIED_HOMES_UID) ?? false;
                this.town_plans = plans?.plans ?? [];
                this.home_referential = homes;
                this.real_defense = state?.defense ?? null;
                // Le max affiné est la plus basse valeur sûre : il prime sur le max estimé.
                if (refinement?.status === 'Valid' && refinement.attackMax !== null) {
                    this.attack.set(refinement.attackMax);
                } else if (attack?.result?.max) {
                    this.attack.set(attack.result.max);
                }
                if (citizensInfo) {
                    const counts: number[] = new Array(HOUSE_LEVEL_COUNT).fill(0);
                    const citizens: Citizen[] = [];
                    for (const citizen of citizensInfo.citizens) {
                        if (citizen.is_dead) {
                            continue;
                        }
                        citizens.push(citizen);
                        const level: number | null = this.houseLevelOf(citizen);
                        if (level !== null && level >= 0 && level < HOUSE_LEVEL_COUNT) {
                            counts[level]++;
                        }
                    }
                    this.house_counts.set(counts);
                    this.known_citizens = citizens;
                    this.nb_alive.set(citizens.length);
                }
                this.selectPlan(null);
            });
    }

    /** Un effectif par palier ; une liste de mauvaise longueur n'a pas de sens, on repart de zéro. */
    private parseHouseCounts(raw: unknown): number[] {
        if (!Array.isArray(raw) || raw.length !== HOUSE_LEVEL_COUNT) {
            return new Array(HOUSE_LEVEL_COUNT).fill(0);
        }
        return raw.map((value: unknown): number => Math.round(toBoundedNumber(value, 0, SNAPSHOT_MAX_CITIZENS, 0)));
    }

    /** Lignes génériques (jamais nommées) ; la défense par défaut remplace une valeur invalide. {@link syncCitizenDefenses} ajuste ensuite leur nombre. */
    private parseDefenses(raw: unknown): CitizenDefenseRow[] {
        if (!Array.isArray(raw)) {
            return [];
        }
        return raw.slice(0, SNAPSHOT_MAX_CITIZENS).map((value: unknown, index: number): CitizenDefenseRow => ({
            label: this.genericCitizenLabel(index),
            named: false,
            defense: toBoundedNumber(value, 0, SNAPSHOT_MAX_VALUE, this.home_defense)
        }));
    }

    private genericCitizenLabel(index: number): string {
        return $localize`Citoyen ${index + 1}`;
    }

    /** Niveau d'habitation d'un citoyen, extrait de son foyer (null si inconnu). */
    private houseLevelOf(citizen: Citizen): number | null {
        const entry: HomeWithValue | undefined = citizen.home?.content
            ?.find((content: HomeWithValue) => content.element?.key === HomeEnum.HOUSE_LEVEL.key);
        if (!entry) {
            return null;
        }
        return typeof entry.value === 'number' ? entry.value : null;
    }

    /**
     * Facteur de zombies actifs, d'après calculateMaxActiveZombies (BuildingQueryListener).
     * @param base valeur de base tirée aléatoirement entre 45 et 55 en jeu
     */
    private activeFactor(base: number, door_open: boolean, door_long: boolean): number {
        const door_bonus: number = !door_open ? 0 : door_long ? 25 : 10;
        const population: number = Math.max(1, this.population);
        const citizen_factor: number = (Math.max(15, this.nb_alive()) + Math.max(0, this.habitation_level) * 2) / population;
        const extra: number = (this.chaos ? 10 : 0) + (this.devastated ? 10 : 0);
        const level: number = (base + door_bonus) * citizen_factor + extra;
        return Math.max(0, Math.min(level / 100, 1));
    }

    /** Tirage de la base du facteur de zombies actifs : un entier 45–55, comme mt_rand(45, 55) en jeu. */
    private drawFactorBase(random: () => number = Math.random): number {
        return 45 + Math.floor(random() * 11);
    }

    /**
     * Plus grand débordement dont le risque d'au moins un mort (facteur tiré comme en jeu) reste sous
     * `target`. Le risque croît avec le débordement : recherche par dichotomie.
     * @param target risque accepté, entre 0 et 1
     */
    private findAllowedOverflow(target: number, attack: number, door_open: boolean, door_long: boolean): number {
        // Au-delà du facteur maximal, le surplus de débordement n'attaque personne : le risque ne bouge plus.
        const ceiling: number = Math.min(attack, Math.round(attack * this.activeFactor(55, door_open, door_long)));
        if (this.deathRiskAt(ceiling, attack, door_open, door_long) <= target) {
            return attack;
        }
        let safe: number = 0;
        let unsafe: number = ceiling;
        while (unsafe - safe > 1) {
            const middle: number = Math.floor((safe + unsafe) / 2);
            if (this.deathRiskAt(middle, attack, door_open, door_long) <= target) {
                safe = middle;
            } else {
                unsafe = middle;
            }
        }
        return safe;
    }

    /** Probabilité d'au moins un mort pour un débordement donné, sur des tirages à graine fixe. */
    private deathRiskAt(overflow: number, attack: number, door_open: boolean, door_long: boolean): number {
        const n: number = this.targeted_count();
        const thresholds: number[] = this.citizen_defenses().map((row: CitizenDefenseRow): number => Math.max(0, row.defense));
        if (overflow <= 0 || n <= 0 || thresholds.length === 0) {
            return 0;
        }
        const iterations: number = Math.max(MIN_ITERATIONS, Math.round(this.iterations));
        let nights_with_death: number = 0;
        for (let iter: number = 0; iter < iterations; iter++) {
            const random: () => number = seededRandom(RISK_SEED + iter);
            const factor: number = this.activeFactor(this.drawFactorBase(random), door_open, door_long);
            const attacking: number = Math.min(Math.round(attack * factor), overflow);
            if (attacking <= 0) {
                continue;
            }
            const chosen: number[] = this.pickTargets(thresholds.length, n, random);
            const received: number[] = this.distribute(attacking, n, random);
            if (chosen.some((citizen: number, slot: number): boolean => received[slot] > thresholds[citizen])) {
                nights_with_death++;
            }
        }
        return nights_with_death / iterations;
    }

    /**
     * Ajuste {@link citizen_defenses} au nombre de citoyens vivants : conserve les défenses déjà saisies,
     * complète avec le nom réel (mode « Ma ville ») ou générique et la défense par défaut ({@link home_defense}).
     */
    private syncCitizenDefenses(): void {
        const count: number = Math.max(0, Math.ceil(this.nb_alive()));
        let citizen_defenses: CitizenDefenseRow[] = this.citizen_defenses();
        if (citizen_defenses.length > count) {
            citizen_defenses = citizen_defenses.slice(0, count);
        } else if (citizen_defenses.length < count) {
            const additions: CitizenDefenseRow[] = [];
            for (let i: number = citizen_defenses.length; i < count; i++) {
                additions.push({
                    label: this.known_citizens[i]?.name ?? this.genericCitizenLabel(i),
                    named: !!this.known_citizens[i],
                    defense: this.known_citizens[i] ? this.knownCitizenDefense(this.known_citizens[i]) : this.home_defense
                });
            }
            citizen_defenses = citizen_defenses.concat(additions);
        }
        // Le libellé n'est jamais saisi par l'utilisateur : on le réaligne toujours sur le nom connu.
        this.citizen_defenses.set(citizen_defenses.map((row: CitizenDefenseRow, i: number) => {
            const known_name: string | undefined = this.known_citizens[i]?.name;
            return known_name ? { ...row, label: known_name, named: true } : { ...row, named: false };
        }));
    }

    /**
     * Niveau d'habitation retenu pour le facteur de zombies actifs, d'après calculateMaxActiveZombies :
     * plus haut niveau atteint par au moins un tiers des citoyens (tercile) ; à défaut, le plus haut niveau présent.
     */
    private computeHabitationLevel(): number {
        const total: number = this.totalHouses();
        if (total <= 0) {
            return 0;
        }
        const threshold: number = Math.ceil(total / 3);

        let highest_present: number = 0;
        let tercile: number = 0;
        let at_least: number = total; // nombre de citoyens de niveau >= au niveau courant
        const house_counts: number[] = this.house_counts();
        for (let level: number = 0; level < house_counts.length; level++) {
            if (house_counts[level] > 0) {
                highest_present = level;
            }
            if (at_least >= threshold) {
                tercile = level;
            }
            at_least -= house_counts[level];
        }
        return tercile > 0 ? tercile : highest_present;
    }

    /**
     * @param sampleFactor renvoie le facteur de zombies actifs pour une itération
     *        (constant en mode bornes, retiré aléatoirement en mode réaliste)
     */
    private runScenario(label: string, sampleFactor: () => number, attack: number): ScenarioResult {
        const n: number = this.targeted_count();
        const citizen_defenses: CitizenDefenseRow[] = this.citizen_defenses();
        const pool_size: number = citizen_defenses.length;
        const iterations: number = Math.max(100, Math.round(this.iterations));
        const citizen_thresholds: number[] = citizen_defenses.map((row: CitizenDefenseRow) => Math.max(0, row.defense));
        const overflow_after_watch: number = this.overflow_after_watch();

        if (overflow_after_watch <= 0 || n <= 0 || pool_size <= 0) {
            return {
                label, factor: 0, max_active: 0, attacking: 0, ranks: [], citizens: [], defense_groups: [],
                death_histogram: [], survivor_histogram: [],
                touched_mean: 0, touched_min: 0, touched_max: 0,
                deaths_mean: 0, deaths_min: 0, deaths_max: 0, death_at_least_one: 0, survivor_at_least_one: 0
            };
        }

        // Valeurs par rang, sur toutes les itérations (rang manquant = 0 zombie reçu).
        const rank_values: number[][] = Array.from({ length: n }, () => []);
        // Valeurs par citoyen nommé : 0 les itérations où il n'est pas tiré parmi les ciblés.
        const citizen_values: number[][] = Array.from({ length: pool_size }, () => []);
        const citizen_death_count: number[] = new Array(pool_size).fill(0);
        const rank_death_count: number[] = new Array(n).fill(0);
        const death_counts: number[] = new Array(n + 1).fill(0);
        const touched: number[] = [];
        const deaths: number[] = [];
        const attackings: number[] = [];
        let factor_sum: number = 0;
        let at_least_one_death: number = 0;
        let at_least_one_survivor: number = 0;

        for (let iter: number = 0; iter < iterations; iter++) {
            const factor: number = sampleFactor();
            const attacking: number = Math.min(Math.round(attack * factor), overflow_after_watch);
            factor_sum += factor;
            attackings.push(attacking);

            // Identité réelle des citoyens ciblés cette itération (tirage sans remise, comme random->pick en jeu).
            const chosen: number[] = this.pickTargets(pool_size, n);
            const raw: number[] = attacking > 0 ? this.distribute(attacking, n) : new Array(n).fill(0);

            // Chaque rang porte la défense du citoyen réellement tiré, pas une défense par défaut.
            const paired: { value: number; threshold: number }[] = raw
                .map((value: number, slot: number) => ({ value, threshold: citizen_thresholds[chosen[slot]] }))
                .filter((entry: { value: number; threshold: number }) => entry.value > 0)
                .sort((a: { value: number }, b: { value: number }) => b.value - a.value);

            touched.push(paired.length);

            let dead: number = 0;
            for (let r: number = 0; r < n; r++) {
                const value: number = r < paired.length ? paired[r].value : 0;
                rank_values[r].push(value);
                if (r < paired.length && paired[r].value > paired[r].threshold) {
                    dead++;
                    rank_death_count[r]++;
                }
            }
            deaths.push(dead);
            death_counts[dead]++;
            if (dead > 0) {
                at_least_one_death++;
            }
            if (dead < paired.length) {
                at_least_one_survivor++;
            }

            const iteration_values: number[] = new Array(pool_size).fill(0);
            chosen.forEach((citizen_index: number, slot: number) => {
                iteration_values[citizen_index] = slot < raw.length ? raw[slot] : 0;
            });
            for (let c: number = 0; c < pool_size; c++) {
                citizen_values[c].push(iteration_values[c]);
                if (iteration_values[c] > citizen_thresholds[c]) {
                    citizen_death_count[c]++;
                }
            }
        }

        const ranks: RankStat[] = rank_values.map((values: number[], index: number) => {
            values.sort((a: number, b: number) => a - b);
            const mean: number = values.reduce((a: number, b: number) => a + b, 0) / values.length;
            return {
                rank: index + 1,
                mean,
                min: values[0],
                max: values[values.length - 1],
                p5: this.percentile(values, 5),
                p95: this.percentile(values, 95),
                death_probability: rank_death_count[index] / values.length
            };
        });

        const citizens: CitizenStat[] = citizen_defenses.map((row: CitizenDefenseRow, index: number) => ({
            label: row.label,
            named: row.named,
            defense: citizen_thresholds[index],
            mean: this.mean(citizen_values[index]),
            death_probability: citizen_death_count[index] / iterations
        }));
        const defense_groups: DefenseGroupStat[] = this.buildDefenseGroups(citizens);

        const death_histogram: DeathHistogramEntry[] = new Array(n + 1);
        let cumulative_from_top: number = 0;
        for (let k: number = n; k >= 0; k--) {
            cumulative_from_top += death_counts[k];
            death_histogram[k] = {
                deaths: k,
                probability: death_counts[k] / iterations,
                at_least_probability: cumulative_from_top / iterations
            };
        }

        // Miroir du précédent : survivants = citoyens ciblés (n) moins les morts.
        const survivor_histogram: SurvivorHistogramEntry[] = new Array(n + 1);
        let cumulative_from_bottom: number = 0;
        for (let k: number = 0; k <= n; k++) {
            cumulative_from_bottom += death_counts[k];
            const survivors: number = n - k;
            survivor_histogram[survivors] = {
                survivors,
                probability: death_counts[k] / iterations,
                at_least_probability: cumulative_from_bottom / iterations
            };
        }

        const factor: number = factor_sum / iterations;
        return {
            label, factor, max_active: Math.round(attack * factor), attacking: Math.round(this.mean(attackings)), ranks, citizens,
            defense_groups, death_histogram, survivor_histogram,
            touched_mean: this.mean(touched),
            touched_min: Math.min(...touched),
            touched_max: Math.max(...touched),
            deaths_mean: this.mean(deaths),
            deaths_min: Math.min(...deaths),
            deaths_max: Math.max(...deaths),
            death_at_least_one: at_least_one_death / iterations,
            survivor_at_least_one: at_least_one_survivor / iterations
        };
    }

    /**
     * Regroupe les citoyens ciblables par défense identique : la probabilité de mort est la même en
     * espérance pour une même défense (sélection et répartition uniformes entre citoyens), la moyenne
     * du groupe est donc une estimation moins bruitée que celle de chaque citoyen pris isolément.
     */
    private buildDefenseGroups(citizens: CitizenStat[]): DefenseGroupStat[] {
        const groups: Map<number, CitizenStat[]> = new Map<number, CitizenStat[]>();
        for (const citizen of citizens) {
            const bucket: CitizenStat[] = groups.get(citizen.defense) ?? [];
            bucket.push(citizen);
            groups.set(citizen.defense, bucket);
        }
        return Array.from(groups.entries())
            .map(([defense, group]: [number, CitizenStat[]]) => ({
                defense,
                count: group.length,
                mean: this.mean(group.map((c: CitizenStat) => c.mean)),
                death_probability: this.mean(group.map((c: CitizenStat) => c.death_probability)),
                names: group.filter((c: CitizenStat) => c.named).map((c: CitizenStat) => c.label)
            }))
            .sort((a: DefenseGroupStat, b: DefenseGroupStat) => a.defense - b.defense);
    }

    /**
     * Répartition d'`attacking` zombies entre `n` emplacements, fidèle à l'algorithme du jeu :
     * poids aléatoires, un citoyen « malchanceux » (+0,3), normalisation puis distribution du reliquat.
     * @returns une valeur par emplacement, dans l'ordre d'entrée (correspond à l'ordre de {@link pickTargets})
     */
    private distribute(attacking: number, n: number, random: () => number = Math.random): number[] {
        const rep: number[] = Array.from({ length: n }, () => random());
        rep[Math.floor(random() * n)] += 0.3;

        const sum: number = rep.reduce((a: number, b: number) => a + b, 0);

        let remaining: number = attacking;
        for (let i: number = 0; i < n; i++) {
            const value: number = Math.max(0, Math.min(remaining, Math.round((rep[i] / sum) * attacking)));
            rep[i] = value;
            remaining -= value;
        }
        while (remaining > 0) {
            rep[Math.floor(random() * n)] += 1;
            remaining--;
        }

        return rep;
    }

    /**
     * Tire `count` emplacements distincts parmi `[0, pool_size)` (mélange de Fisher-Yates partiel),
     * pour reproduire le tirage aléatoire des citoyens ciblés (NightlyHandler::random->pick).
     */
    private pickTargets(pool_size: number, count: number, random: () => number = Math.random): number[] {
        const indices: number[] = Array.from({ length: pool_size }, (_: unknown, i: number) => i);
        const picked: number = Math.min(count, pool_size);
        for (let i: number = 0; i < picked; i++) {
            const j: number = i + Math.floor(random() * (pool_size - i));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        return indices.slice(0, picked);
    }

    private percentile(sorted_ascending: number[], p: number): number {
        if (sorted_ascending.length === 0) return 0;
        const index: number = Math.min(
            sorted_ascending.length - 1,
            Math.max(0, Math.round((p / 100) * (sorted_ascending.length - 1)))
        );
        return sorted_ascending[index];
    }

    private mean(values: number[]): number {
        if (values.length === 0) return 0;
        return values.reduce((a: number, b: number) => a + b, 0) / values.length;
    }
}
