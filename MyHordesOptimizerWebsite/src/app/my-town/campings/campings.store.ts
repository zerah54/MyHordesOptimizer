import { computed, DestroyRef, effect, inject, Injectable, Signal, signal, untracked, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import moment from 'moment';
import { catchError, EMPTY, forkJoin, map, Observable, of, Subject, switchMap, take } from 'rxjs';

import { CampingOddsDTO } from '../../_abstract_model/dto/camping-odds.dto';
import { RealtimeCampingPlansService } from '../../_abstract_model/realtime-services/realtime-camping-plans.service';
import { ApiService } from '../../_abstract_model/services/api.service';
import { CampingService } from '../../_abstract_model/services/camping.service';
import { CampingPlanService } from '../../_abstract_model/services/camping-plan.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { CampingBonus } from '../../_abstract_model/types/camping-bonus.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenInfo } from '../../_abstract_model/types/citizen-info.class';
import { HeroSkillLevels } from '../../_abstract_model/types/hero-skill-levels';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { Town } from '../../_abstract_model/types/town.class';
import { TownContextService } from '../../_core/services/town-context.service';
import { currentDeepLinkId, DEEP_LINK_PARAMS, linkedDay, replaceDeepLinkParams } from '../../_core/utilities/deep-link.util';
import { getTown } from '../../_core/utilities/localstorage.util';
import { cellKey } from '../expeditions/expedition-orders/expedition-orders.util';
import {
    CampingCamperNightDTO,
    CampingDayDTO,
    CampingDeletedDayDTO,
    CampingNightDTO,
    CampingPlanContentDTO,
    CampingPlanDTO,
    CampingPlansDTO,
    CampingSettingsDTO,
    CampingSimulationDTO,
    CampingSpotCamperDTO,
    CampingSpotDTO,
    CampingSpotEquipmentRequestDTO,
    CampingSpotNightDTO,
    CampingSuggestionDTO,
    CampingSuggestionRequestDTO
} from './campings.types';
import {
    CampingCamperChanges,
    CampingSpotChanges,
    canHost,
    ChanceView,
    chanceView,
    freePlaces,
    rankOf,
    spotOfCamper,
    withCamperIn,
    withCamperSettings,
    withEquipment,
    withOrder,
    withoutCamper,
    withoutSpot,
    withSettings,
    withSpot
} from './campings.util';
import { CampingCell, campingCells } from './campings-cells.util';

/** Délai d'enregistrement des campings et du niveau de Repos d'un citoyen : une rafale de clics n'en envoie qu'un. */
export const CITIZEN_EDIT_DELAY_MS: number = 400;
/** Jours à venir proposés d'office dans le choix du jour. */
const UPCOMING_DAYS: number = 7;

/** Modification du plan d'un jour, affichée tout de suite et envoyée à son tour. */
interface CampingOperation {
    readonly id: number;
    readonly simulation_id: number;
    readonly day: number;
    /** Deux modifications qui se suivent avec la même clé partent en un seul envoi. */
    readonly key: string;
    readonly apply: (content: CampingPlanContentDTO) => CampingPlanContentDTO;
    /** Envoi, à partir du plan modifié ; nul si sa cible a disparu entre-temps. */
    readonly send: (content: CampingPlanContentDTO, connection_id: string | null) => Observable<CampingDayDTO> | null;
}

/** Réglages saisis pour un citoyen (et non pour la nuit), en attente du calcul qui les prend en compte. */
export interface CitizenEdit {
    readonly campings?: number;
    readonly recluse_level?: number | null;
}

/** Campeur affiché. */
export interface CamperRow {
    readonly camper: CampingSpotCamperDTO;
    readonly citizen: Citizen | undefined;
    readonly name: string;
    readonly is_dead: boolean;
    /** Calcul de la nuit ; nul tant qu'il manque pour ce lieu. */
    readonly night: CampingCamperNightDTO | null;
    readonly campings: number;
    readonly recluse_level: number | null;
    /** Objets de camping portés : ceux saisis, sinon ceux du sac. */
    readonly objects: number;
    /** Chance de survie ; nulle pour un mort ou sans calcul. */
    readonly chance: ChanceView | null;
    /** Au-delà des places du bâtiment. */
    readonly outside: boolean;
}

/** Lieu affiché. */
export interface SpotRow {
    readonly spot: CampingSpotDTO;
    readonly cell: CampingCell | undefined;
    /** Nom du groupe, à défaut celui de la case. */
    readonly title: string;
    readonly campers: readonly CamperRow[];
    readonly living_count: number;
    /** Tombes et objets de camping de ses campeurs vivants. */
    readonly tombs: number;
    readonly objects: number;
    /** Calcul de la nuit ; nul tant qu'il manque. */
    readonly night: CampingSpotNightDTO | null;
    /** Noms des campeurs dans l'ordre conseillé ; vide si l'ordre affiché est le meilleur ou que le calcul ne porte plus sur ces campeurs. */
    readonly best_order: readonly string[];
}

/** Nuit d'un scénario. */
interface CampingNightRef {
    readonly simulation_id: number;
    readonly day: number;
}

/** Envoi d'une modification du plan, sur sa nuit. */
type CampingSend = (content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null) => Observable<CampingDayDTO> | null;

/** Données lues à l'ouverture. */
interface CampingsData {
    readonly plans: CampingPlansDTO;
    readonly town: Town;
    readonly citizens: CitizenInfo;
    readonly ruins: Ruin[];
    readonly bonus: CampingBonus;
}

/** État et actions de la page Campings. Fourni par le composant de la page (jamais `providedIn: 'root'` : il ouvre le hub temps réel). */
@Injectable()
export class CampingsStore {

    private readonly plan_service: CampingPlanService = inject(CampingPlanService);
    private readonly realtime: RealtimeCampingPlansService = inject(RealtimeCampingPlansService);
    private readonly town_service: TownService = inject(TownService);
    private readonly api: ApiService = inject(ApiService);
    private readonly camping_service: CampingService = inject(CampingService);
    private readonly router: Router = inject(Router);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly is_readonly_town: boolean = inject(TownContextService).isReadonly();
    /** Ville de la page, relevée à l'ouverture : les derniers envois partent après que le contexte a pu changer. */
    private readonly map_id: number = getTown()?.town_id ?? 0;

    private readonly locale: string = moment.locale();

    private readonly _loading: WritableSignal<boolean> = signal(true);
    private readonly _load_failed: WritableSignal<boolean> = signal(false);
    private readonly can_write: WritableSignal<boolean> = signal(false);
    private readonly _town_day: WritableSignal<number> = signal(getTown()?.day ?? 1);
    private readonly _selected_day: WritableSignal<number> = signal(linkedDay(this.router) ?? this._town_day());
    private readonly _simulations: WritableSignal<readonly CampingSimulationDTO[]> = signal<readonly CampingSimulationDTO[]>([]);
    /** Scénario affiché ; nul tant que la ville n'en a pas. */
    private readonly _selected_simulation_id: WritableSignal<number | null> = signal<number | null>(currentDeepLinkId(this.router, DEEP_LINK_PARAMS.simulation));
    /** Plans enregistrés, tous scénarios confondus. */
    private readonly plans: WritableSignal<readonly CampingPlanDTO[]> = signal<readonly CampingPlanDTO[]>([]);
    /** Dernier calcul reçu par jour du scénario affiché, toujours celui du plan enregistré. */
    private readonly nights: WritableSignal<ReadonlyMap<number, CampingNightDTO>> = signal<ReadonlyMap<number, CampingNightDTO>>(new Map<number, CampingNightDTO>());
    /** Modifications pas encore confirmées, la première étant en cours d'envoi. */
    private readonly operations: WritableSignal<readonly CampingOperation[]> = signal<readonly CampingOperation[]>([]);
    private readonly citizens: WritableSignal<readonly Citizen[]> = signal<readonly Citizen[]>([]);
    private readonly citizen_edits: WritableSignal<ReadonlyMap<number, CitizenEdit>> = signal<ReadonlyMap<number, CitizenEdit>>(new Map<number, CitizenEdit>());
    private readonly citizens_saving: WritableSignal<boolean> = signal(false);
    private readonly _busy: WritableSignal<boolean> = signal(false);

    private in_flight_id: number | null = null;
    private next_operation_id: number = 1;
    private citizen_edits_timer: ReturnType<typeof setTimeout> | null = null;
    /** Réglages de citoyens enregistrés, encore affichés le temps que le calcul arrive. */
    private readonly saved_edits: Set<CitizenEdit> = new Set<CitizenEdit>();
    /** Nuit dont le calcul est à lire ; nul annule la lecture en cours. */
    private readonly night_requests: Subject<CampingNightRef | null> = new Subject<CampingNightRef | null>();
    private is_night_pending: boolean = false;

    public readonly loading: Signal<boolean> = this._loading.asReadonly();
    public readonly load_failed: Signal<boolean> = this._load_failed.asReadonly();
    public readonly town_day: Signal<number> = this._town_day.asReadonly();
    public readonly selected_day: Signal<number> = this._selected_day.asReadonly();
    public readonly simulations: Signal<readonly CampingSimulationDTO[]> = this._simulations.asReadonly();
    public readonly selected_simulation_id: Signal<number | null> = this._selected_simulation_id.asReadonly();
    /** Les scénarios se modifient quel que soit le jour affiché. */
    public readonly can_edit_simulations: Signal<boolean> = this.can_write.asReadonly();
    /** Création ou suppression d'une nuit, ou modification d'un scénario, en cours. */
    public readonly busy: Signal<boolean> = this._busy.asReadonly();
    /** Cases où camper, les plus favorables d'abord. */
    public readonly cells: WritableSignal<readonly CampingCell[]> = signal<readonly CampingCell[]>([]);

    /** Des modifications attendent leur enregistrement. */
    public readonly saving: Signal<boolean> = computed((): boolean => this.operations().length > 0 || this.citizens_saving());

    /** Plans du scénario affiché, par jour. */
    private readonly day_plans: Signal<ReadonlyMap<number, CampingPlanDTO>> = computed((): ReadonlyMap<number, CampingPlanDTO> =>
        new Map<number, CampingPlanDTO>(this.plans().filter((plan: CampingPlanDTO): boolean => this.belongsTo(plan, this._selected_simulation_id()))
            .map((plan: CampingPlanDTO): [number, CampingPlanDTO] => [plan.day, plan])));

    /** Jours qui ont leur plan, croissants : le premier est CM1, le deuxième CM2… */
    private readonly planned_days: Signal<number[]> = computed((): number[] =>
        [...this.day_plans().keys()].sort((day_a: number, day_b: number): number => day_a - day_b));

    /** Jours du sélecteur : ceux qui ont un plan, le jour courant et les suivants, le jour affiché. */
    public readonly days: Signal<number[]> = computed((): number[] => {
        const upcoming: number[] = Array.from({ length: UPCOMING_DAYS + 1 }, (_: unknown, index: number): number => this._town_day() + index);
        return [...new Set<number>([...this.planned_days(), ...upcoming, this._selected_day()])].sort((day_a: number, day_b: number): number => day_a - day_b);
    });

    /** Rang de la nuit affichée parmi celles du plan (CM5 = 5) ; nul sans plan. */
    public readonly night_number: Signal<number | null> = computed((): number | null => {
        const index: number = this.planned_days().indexOf(this._selected_day());
        return index < 0 ? null : index + 1;
    });

    /** Dernière nuit prévue avant le jour affiché, à reprendre pour une nouvelle nuit. */
    public readonly previous_planned_day: Signal<number | null> = computed((): number | null =>
        this.planned_days().filter((day: number): boolean => day < this._selected_day()).at(-1) ?? null);

    /** Contenu affiché : le plan enregistré, plus les modifications en attente ; nul sans plan ce jour. */
    public readonly content: Signal<CampingPlanContentDTO | null> = computed((): CampingPlanContentDTO | null => {
        const day: number = this._selected_day();
        const plan: CampingPlanDTO | undefined = this.day_plans().get(day);
        return plan === undefined ? null : this.operations()
            .filter((operation: CampingOperation): boolean => operation.day === day && operation.simulation_id === this._selected_simulation_id())
            .reduce((content: CampingPlanContentDTO, operation: CampingOperation): CampingPlanContentDTO => operation.apply(content), plan.content);
    });

    /** Version enregistrée du plan affiché ; nulle sans plan. */
    public readonly plan_version: Signal<number | null> = computed((): number | null => this.day_plans().get(this._selected_day())?.version ?? null);

    /** Calcul de la nuit affichée ; nul tant qu'il manque. */
    public readonly night: Signal<CampingNightDTO | null> = computed((): CampingNightDTO | null => this.nights().get(this._selected_day()) ?? null);

    /** Un jour passé ne se modifie plus. */
    public readonly is_past_day: Signal<boolean> = computed((): boolean => this._selected_day() < this._town_day());
    /** Ville modifiable et jour pas encore passé. */
    public readonly can_edit: Signal<boolean> = computed((): boolean => this.can_write() && !this.is_past_day());

    private readonly citizens_by_id: Signal<ReadonlyMap<number, Citizen>> = computed((): ReadonlyMap<number, Citizen> =>
        new Map<number, Citizen>(this.citizens().map((citizen: Citizen): [number, Citizen] => [citizen.id, citizen])));

    private readonly cells_by_key: Signal<ReadonlyMap<string, CampingCell>> = computed((): ReadonlyMap<string, CampingCell> =>
        new Map<string, CampingCell>(this.cells().map((cell: CampingCell): [string, CampingCell] => [cellKey(cell), cell])));

    /** Lieux affichés, avec leurs campeurs et leur calcul. */
    public readonly spots: Signal<SpotRow[]> = computed((): SpotRow[] => {
        const nights: ReadonlyMap<number, CampingSpotNightDTO> = new Map<number, CampingSpotNightDTO>((this.night()?.spots ?? [])
            .map((night: CampingSpotNightDTO): [number, CampingSpotNightDTO] => [night.spotId, night]));
        return (this.content()?.spots ?? []).map((spot: CampingSpotDTO): SpotRow => this.spotRow(spot, nights.get(spot.id) ?? null));
    });

    /** Citoyens vivants qui ne sont dans aucun lieu, par nom. */
    public readonly unplaced_citizens: Signal<Citizen[]> = computed((): Citizen[] => {
        const placed: Set<number> = new Set<number>((this.content()?.spots ?? [])
            .flatMap((spot: CampingSpotDTO): number[] => spot.campers.map((camper: CampingSpotCamperDTO): number => camper.userId)));
        return this.citizens().filter((citizen: Citizen): boolean => citizen.is_dead !== true && !placed.has(citizen.id));
    });

    /** Places encore libres dans les bâtiments prévus. */
    public readonly free_places: Signal<number> = computed((): number => this.spots().reduce((total: number, row: SpotRow): number =>
        total + (row.night === null ? 0 : freePlaces(row.night, row.living_count) ?? 0), 0));

    /** Cases qui n'ont pas encore leur lieu dans le plan affiché. */
    public readonly available_cells: Signal<CampingCell[]> = computed((): CampingCell[] => {
        const used: Set<string> = new Set<string>((this.content()?.spots ?? []).map(cellKey));
        return this.cells().filter((cell: CampingCell): boolean => !used.has(cellKey(cell)));
    });

    public constructor() {
        // L'URL suit le scénario et le jour affichés (lien partageable), une fois les plans chargés.
        effect((): void => {
            const day: number = this._selected_day();
            const simulation_id: number | null = this._selected_simulation_id();
            if (!this._loading() && !this._load_failed()) {
                untracked((): void => replaceDeepLinkParams(this.router, { [DEEP_LINK_PARAMS.day]: day, [DEEP_LINK_PARAMS.simulation]: simulation_id }));
            }
        });
        this.night_requests.pipe(
            switchMap((night: CampingNightRef | null): Observable<CampingNightDTO> => night === null ? EMPTY
                : this.plan_service.getNight(this.map_id, night.simulation_id, night.day).pipe(catchError((): Observable<never> => EMPTY))),
            takeUntilDestroyed()
        ).subscribe((night: CampingNightDTO): void => {
            this.is_night_pending = false;
            this.setNight(night);
        });
        this.destroy_ref.onDestroy((): void => this.flushCitizenEdits());

        if (!this.is_readonly_town) {
            this.realtime.day_saved$.pipe(takeUntilDestroyed()).subscribe((day: CampingDayDTO): void => this.applyDay(day));
            this.realtime.day_deleted$.pipe(takeUntilDestroyed())
                .subscribe(({ simulationId, day }: CampingDeletedDayDTO): void => this.forgetDay({ simulation_id: simulationId, day }));
            this.realtime.simulations_changed$.pipe(takeUntilDestroyed()).subscribe((): void => this.refresh());
            this.realtime.reconnected$.pipe(takeUntilDestroyed()).subscribe((): void => this.refresh());
        }
    }

    /** Charge les plans, la carte, les citoyens et les bâtiments, puis le calcul du jour affiché. */
    public load(): void {
        this._loading.set(true);
        this._load_failed.set(false);
        // Ces lectures ne se terminent jamais d'elles-mêmes : take(1) avant de les réunir.
        forkJoin({
            plans: this.plan_service.getPlans(this.map_id),
            town: this.town_service.getMap().pipe(take(1)),
            citizens: this.town_service.getCitizens().pipe(take(1)),
            ruins: this.api.getRuins().pipe(take(1)),
            bonus: this.camping_service.getBonus().pipe(take(1))
        }).pipe(takeUntilDestroyed(this.destroy_ref)).subscribe({
            next: ({ plans, town, citizens, ruins, bonus }: CampingsData): void => {
                this.cells.set(campingCells(town.cells, ruins, bonus, this.locale));
                this.citizens.set(citizens.citizens);
                this.setPlans(plans);
                this._loading.set(false);
                if (!this.is_readonly_town) {
                    void this.realtime.ensureTown().catch((error: unknown): void => console.warn('EnsureTown', error));
                }
            },
            error: (): void => {
                this._loading.set(false);
                this._load_failed.set(true);
            }
        });
    }

    public selectDay(day: number): void {
        if (day !== this._selected_day()) {
            this._selected_day.set(day);
            this.requestNight();
        }
    }

    /** Affiche un autre scénario, au même jour. */
    public selectSimulation(simulation_id: number): void {
        if (simulation_id !== this._selected_simulation_id()) {
            this._selected_simulation_id.set(simulation_id);
            this.nights.set(new Map<number, CampingNightDTO>());
            this.requestNight();
        }
    }

    /** Crée un scénario sans nuit et l'affiche. */
    public createSimulation(name: string): void {
        this.changeSimulations(
            (connection_id: string | null): Observable<CampingSimulationDTO> => this.plan_service.createSimulation(this.map_id, name, connection_id),
            (simulation: CampingSimulationDTO): void => this.selectSimulation(simulation.id)
        );
    }

    /** Copie le scénario affiché, nuits à venir comprises, et affiche la copie. */
    public duplicateSimulation(name: string): void {
        this.changeSelectedSimulation(
            (simulation_id: number, connection_id: string | null): Observable<CampingSimulationDTO> =>
                this.plan_service.duplicateSimulation(this.map_id, simulation_id, name, connection_id),
            (simulation: CampingSimulationDTO): void => this.selectSimulation(simulation.id)
        );
    }

    public renameSimulation(name: string): void {
        this.changeSelectedSimulation((simulation_id: number, connection_id: string | null): Observable<CampingSimulationDTO> =>
            this.plan_service.renameSimulation(this.map_id, simulation_id, name, connection_id));
    }

    /** Retient le scénario affiché pour la ville. */
    public retainSimulation(): void {
        this.changeSelectedSimulation((simulation_id: number, connection_id: string | null): Observable<CampingSimulationDTO> =>
            this.plan_service.retainSimulation(this.map_id, simulation_id, connection_id));
    }

    /** Supprime le scénario affiché, puis affiche celui retenu. */
    public deleteSimulation(): void {
        this.changeSelectedSimulation((simulation_id: number, connection_id: string | null): Observable<void> =>
            this.plan_service.deleteSimulation(this.map_id, simulation_id, connection_id));
    }

    /**
     * Crée la nuit du jour affiché, et le premier scénario de la ville s'il manque.
     * @param {number | null} source_day Nuit à reprendre (lieux, campeurs, ordre) ; nul = nuit vide.
     */
    public createNight(source_day: number | null): void {
        const day: number = this._selected_day();
        const simulation_id: number | null = this._selected_simulation_id();
        if (!this.can_edit()) {
            return;
        }
        const target_id: Observable<number> = simulation_id === null ? this.createFirstSimulation() : of(simulation_id);
        this.whileBusy(
            target_id.pipe(switchMap((id: number): Observable<CampingDayDTO> =>
                this.plan_service.createPlan(this.map_id, id, day, source_day, this.realtime.connectionId()))),
            (created: CampingDayDTO): void => this.applyDay(created)
        );
    }

    /** Supprime la nuit affichée. */
    public deleteNight(): void {
        const night: CampingNightRef | null = this.selectedNight();
        if (this.can_edit() && night !== null) {
            this.whileBusy(this.plan_service.deletePlan(this.map_id, night.simulation_id, night.day, this.realtime.connectionId()), (): void => this.forgetDay(night));
        }
    }

    /** Nom proposé pour un nouveau scénario. */
    public nextSimulationName(): string {
        return $localize`Scénario ${this._simulations().length + 1}:number:`;
    }

    public updateSettings(changes: Partial<CampingSettingsDTO>): void {
        this.enqueue('settings',
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withSettings(content, changes),
                     (content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> =>
                         this.plan_service.saveSettings(this.map_id, night.simulation_id, night.day, { phare: content.phare, devastated: content.devastated, night: content.night }, connection_id));
    }

    /** Ajoute un lieu sur une case ; il n'apparaît qu'une fois enregistré, c'est l'API qui lui donne son identifiant. */
    public addSpot(cell: CampingCell): void {
        this.enqueue(`add-spot:${cellKey(cell)}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => content,
                     (_content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> => this.plan_service.saveSpot(this.map_id, night.simulation_id, night.day, {
                         id: null, x: cell.x, y: cell.y, label: null, isDone: false, previousImprovement: null, improvements: 0, defenseObjects: 0, zombies: null, instructions: null
                     }, connection_id));
    }

    public updateSpot(spot_id: number, changes: CampingSpotChanges): void {
        this.enqueue(`spot:${spot_id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withSpot(content, spot_id, changes),
                     (content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> | null => {
                         const spot: CampingSpotDTO | undefined = content.spots.find((candidate: CampingSpotDTO): boolean => candidate.id === spot_id);
                         if (spot === undefined) {
                             return null;
                         }
                         const { campers: _campers, ...request }: CampingSpotDTO = spot;
                         return this.plan_service.saveSpot(this.map_id, night.simulation_id, night.day, request, connection_id);
                     });
    }

    /** Déplace un lieu sur une autre case : campeurs et prévisions suivent, pas ce qui décrivait l'ancienne case. */
    public moveSpot(spot_id: number, cell: CampingCell): void {
        this.updateSpot(spot_id, { x: cell.x, y: cell.y, previousImprovement: null, zombies: null });
    }

    public deleteSpot(spot_id: number): void {
        this.enqueue(`delete-spot:${spot_id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withoutSpot(content, spot_id),
                     (_content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> =>
                         this.plan_service.deleteSpot(this.map_id, night.simulation_id, night.day, spot_id, connection_id));
    }

    /**
     * Place un citoyen dans un lieu ; il quitte l'ancien et garde ses réglages.
     * @param {number} user_id Citoyen.
     * @param {number} spot_id Lieu ; sans effet s'il est complet.
     * @param {number | null} rank Rang dans le lieu ; nul = en dernier.
     */
    public placeCamper(user_id: number, spot_id: number, rank: number | null = null): void {
        const target: CampingSpotDTO | undefined = this.content()?.spots.find((spot: CampingSpotDTO): boolean => spot.id === spot_id);
        if (target === undefined || !canHost(target, user_id)) {
            return;
        }
        this.enqueue(`place:${user_id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withCamperIn(content, user_id, spot_id, rank),
                     (content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> | null =>
                         this.sendCamper(content, night, user_id, true, connection_id));
    }

    public updateCamper(user_id: number, changes: CampingCamperChanges): void {
        this.enqueue(`camper:${user_id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withCamperSettings(content, user_id, changes),
                     (content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> | null =>
                         this.sendCamper(content, night, user_id, false, connection_id));
    }

    public removeCamper(user_id: number): void {
        this.enqueue(`remove:${user_id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withoutCamper(content, user_id),
                     (_content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> =>
                         this.plan_service.deleteCamper(this.map_id, night.simulation_id, night.day, user_id, connection_id));
    }

    /** Range les campeurs d'un lieu dans l'ordre conseillé. */
    public applyBestOrder(row: SpotRow): void {
        if (row.best_order.length === 0 || row.night === null) {
            return;
        }
        const user_ids: readonly number[] = row.night.bestOrder;
        this.enqueue(`order:${row.spot.id}`,
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withOrder(content, row.spot.id, user_ids),
                     (_content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> =>
                         this.plan_service.saveOrder(this.map_id, night.simulation_id, night.day, row.spot.id, user_ids, connection_id));
    }

    /** Équipement proposé pour la nuit affichée, à partir du plan enregistré. */
    public suggest(request: CampingSuggestionRequestDTO): Observable<CampingSuggestionDTO> {
        const night: CampingNightRef | null = this.selectedNight();
        return night === null ? EMPTY : this.plan_service.suggest(this.map_id, night.simulation_id, night.day, request);
    }

    /**
     * Enregistre l'équipement de plusieurs lieux.
     * @param {number} version Version du plan sur laquelle il a été calculé : l'API le refuse si le plan a changé depuis.
     * @param {readonly CampingSpotEquipmentRequestDTO[]} spots Lieux à équiper.
     */
    public applyEquipment(version: number, spots: readonly CampingSpotEquipmentRequestDTO[]): void {
        this.enqueue('equipment',
                     (content: CampingPlanContentDTO): CampingPlanContentDTO => withEquipment(content, spots),
                     (_content: CampingPlanContentDTO, night: CampingNightRef, connection_id: string | null): Observable<CampingDayDTO> =>
                         this.plan_service.saveEquipment(this.map_id, night.simulation_id, night.day, version, spots, connection_id));
    }

    /**
     * Campings ou niveau de Repos d'un citoyen : enregistrés sur sa fiche, comme depuis la liste des citoyens, puis la nuit est recalculée.
     * @param {number} user_id Citoyen.
     * @param {CitizenEdit} edit Valeurs saisies ; les campings hors nuits du plan.
     */
    public editCitizen(user_id: number, edit: CitizenEdit): void {
        if (!this.can_edit() || !this.citizens_by_id().has(user_id)) {
            return;
        }
        this.citizen_edits.update((edits: ReadonlyMap<number, CitizenEdit>): ReadonlyMap<number, CitizenEdit> =>
            new Map<number, CitizenEdit>(edits).set(user_id, { ...edits.get(user_id), ...edit }));
        this.citizens_saving.set(true);
        if (this.citizen_edits_timer !== null) {
            clearTimeout(this.citizen_edits_timer);
        }
        this.citizen_edits_timer = setTimeout((): void => this.flushCitizenEdits(), CITIZEN_EDIT_DELAY_MS);
    }

    private spotRow(spot: CampingSpotDTO, night: CampingSpotNightDTO | null): SpotRow {
        const cell: CampingCell | undefined = this.cells_by_key().get(cellKey(spot));
        const nights: ReadonlyMap<number, CampingCamperNightDTO> = new Map<number, CampingCamperNightDTO>((night?.campers ?? [])
            .map((camper: CampingCamperNightDTO): [number, CampingCamperNightDTO] => [camper.userId, camper]));
        let living_count: number = 0;
        const campers: CamperRow[] = spot.campers.map((camper: CampingSpotCamperDTO): CamperRow => {
            const row: CamperRow = this.camperRow(camper, nights.get(camper.userId) ?? null);
            if (row.is_dead) {
                return row;
            }
            living_count++;
            return { ...row, outside: night !== null && night.capacity > 0 && living_count > night.capacity };
        });
        const names: ReadonlyMap<number, string> = new Map<number, string>(campers.map((row: CamperRow): [number, string] => [row.camper.userId, row.name]));
        const best_order: string[] = (night?.bestOrder ?? [])
            .map((user_id: number): string | undefined => names.get(user_id))
            .filter((name: string | undefined): name is string => name !== undefined);
        const living: CamperRow[] = campers.filter((row: CamperRow): boolean => !row.is_dead);
        return {
            spot, cell, campers, living_count, night,
            tombs: living.filter((row: CamperRow): boolean => row.camper.tomb).length,
            objects: living.reduce((total: number, row: CamperRow): number => total + row.objects, 0),
            title: spot.label ?? cell?.place ?? '?',
            best_order: best_order.length === campers.length ? best_order : []
        };
    }

    private camperRow(camper: CampingSpotCamperDTO, night: CampingCamperNightDTO | null): CamperRow {
        const citizen: Citizen | undefined = this.citizens_by_id().get(camper.userId);
        const edit: CitizenEdit | undefined = this.citizen_edits().get(camper.userId);
        const planned_nights: number = night?.plannedNights ?? 0;
        const odds: CampingOddsDTO | null = night?.odds ?? null;
        return {
            camper, citizen, night,
            objects: camper.objects ?? night?.objects ?? 0,
            chance: odds === null ? null : chanceView(odds, this.locale),
            outside: false,
            name: citizen?.name ?? '?',
            is_dead: night?.isDead ?? (citizen?.is_dead === true && !this.is_past_day()),
            campings: edit?.campings === undefined ? night?.campings ?? citizen?.camping_count ?? 0 : edit.campings + planned_nights,
            recluse_level: edit?.recluse_level === undefined ? citizen?.hero_skills.r ?? null : edit.recluse_level
        };
    }

    /** Envoie la place (si `with_rank`) et les réglages d'un campeur, tels que dans le contenu ; nul s'il n'y est plus. */
    private sendCamper(content: CampingPlanContentDTO, night: CampingNightRef, user_id: number, with_rank: boolean, connection_id: string | null): Observable<CampingDayDTO> | null {
        const spot: CampingSpotDTO | null = spotOfCamper(content, user_id);
        if (spot === null) {
            return null;
        }
        const rank: number = rankOf(spot, user_id);
        const { userId: _user_id, ...settings }: CampingSpotCamperDTO = spot.campers[rank];
        return this.plan_service.saveCamper(this.map_id, night.simulation_id, night.day, user_id, { ...settings, spotId: spot.id, rank: with_rank ? rank : null }, connection_id);
    }

    /**
     * Affiche une modification du jour affiché et la met en file d'envoi, regroupée avec la dernière en attente si elle a la même clé.
     * @param {string} key Cible de la modification.
     * @param {Function} apply Effet sur le contenu.
     * @param {Function} send Envoi à partir du contenu modifié.
     */
    private enqueue(key: string, apply: CampingOperation['apply'], send: CampingSend): void {
        const night: CampingNightRef | null = this.selectedNight();
        if (!this.can_edit() || night === null) {
            return;
        }
        const operation: CampingOperation = {
            id: this.next_operation_id++, ...night, key, apply,
            send: (content: CampingPlanContentDTO, connection_id: string | null): Observable<CampingDayDTO> | null => send(content, night, connection_id)
        };
        this.operations.update((operations: readonly CampingOperation[]): readonly CampingOperation[] => {
            const last: CampingOperation | undefined = operations.at(-1);
            if (last === undefined || last.id === this.in_flight_id || last.key !== key || last.day !== night.day || last.simulation_id !== night.simulation_id) {
                return [...operations, operation];
            }
            return [...operations.slice(0, -1), {
                ...operation,
                apply: (content: CampingPlanContentDTO): CampingPlanContentDTO => apply(last.apply(content))
            }];
        });
        this.sendNext();
    }

    /** Envoie la première modification en attente, une à la fois : chacune part du plan que la précédente a rendu. */
    private sendNext(): void {
        const operation: CampingOperation | undefined = this.operations()[0];
        if (this.in_flight_id !== null || operation === undefined) {
            return;
        }
        const plan: CampingPlanDTO | undefined = this.plans()
            .find((candidate: CampingPlanDTO): boolean => candidate.day === operation.day && candidate.simulationId === operation.simulation_id);
        const request: Observable<CampingDayDTO> | null = plan === undefined ? null : operation.send(operation.apply(plan.content), this.realtime.connectionId());
        if (request === null) {
            this.settle(operation);
            return;
        }
        this.in_flight_id = operation.id;
        // Sans takeUntilDestroyed : quitter la page n'annule pas un enregistrement.
        request.subscribe({
            next: (day: CampingDayDTO): void => {
                this.applyDay(day);
                this.settle(operation);
            },
            error: (): void => {
                // Message déjà affiché par l'intercepteur ; le plan a pu changer entre-temps.
                this.settle(operation);
                this.refresh();
            }
        });
    }

    private settle(operation: CampingOperation): void {
        this.in_flight_id = null;
        this.operations.update((operations: readonly CampingOperation[]): readonly CampingOperation[] =>
            operations.filter((candidate: CampingOperation): boolean => candidate.id !== operation.id));
        this.sendNext();
    }

    /** Le plan compte pour le scénario : les nuits passées sont communes à tous. */
    private belongsTo(plan: CampingPlanDTO, simulation_id: number | null): boolean {
        return plan.day < this._town_day() || plan.simulationId === simulation_id;
    }

    /** Nuit affichée ; nulle sans plan. */
    private selectedNight(): CampingNightRef | null {
        const simulation_id: number | null = this._selected_simulation_id();
        const day: number = this._selected_day();
        return simulation_id !== null && this.day_plans().has(day) ? { simulation_id, day } : null;
    }

    /**
     * Modifie les scénarios puis relit les plans.
     * @param {Function} request Envoi.
     * @param {Function} apply Effet, une fois les plans relus.
     */
    private changeSimulations<T>(request: (connection_id: string | null) => Observable<T>, apply: (result: T) => void = (): void => undefined): void {
        // Une modification pas encore enregistrée manquerait à la copie, ou viserait un scénario supprimé.
        if (!this.can_write() || this.saving()) {
            return;
        }
        const change: Observable<[T, CampingPlansDTO]> = request(this.realtime.connectionId()).pipe(switchMap((result: T): Observable<[T, CampingPlansDTO]> =>
            this.plan_service.getPlans(this.map_id).pipe(map((plans: CampingPlansDTO): [T, CampingPlansDTO] => [result, plans]))));
        this.whileBusy(change, ([result, plans]: [T, CampingPlansDTO]): void => {
            this.setPlans(plans);
            apply(result);
        });
    }

    /** Crée le premier scénario de la ville et rend son identifiant. */
    private createFirstSimulation(): Observable<number> {
        return this.plan_service.createSimulation(this.map_id, this.nextSimulationName(), this.realtime.connectionId()).pipe(map((simulation: CampingSimulationDTO): number => {
            this._simulations.set([simulation]);
            this._selected_simulation_id.set(simulation.id);
            return simulation.id;
        }));
    }

    private changeSelectedSimulation<T>(request: (simulation_id: number, connection_id: string | null) => Observable<T>, apply?: (result: T) => void): void {
        const simulation_id: number | null = this._selected_simulation_id();
        if (simulation_id !== null) {
            this.changeSimulations((connection_id: string | null): Observable<T> => request(simulation_id, connection_id), apply);
        }
    }

    /** Envoie une demande à la fois ; un échec relit les plans (message déjà affiché par l'intercepteur). */
    private whileBusy<T>(request: Observable<T>, apply: (result: T) => void): void {
        if (this._busy()) {
            return;
        }
        this._busy.set(true);
        request.subscribe({
            next: (result: T): void => {
                this._busy.set(false);
                apply(result);
            },
            error: (): void => {
                this._busy.set(false);
                this.refresh();
            }
        });
    }

    /** Range un plan et son calcul, sauf s'ils sont plus anciens que ceux connus. */
    private applyDay({ plan, night }: CampingDayDTO): void {
        if (this.plans().some((known: CampingPlanDTO): boolean => known.id === plan.id && known.version > plan.version)) {
            return;
        }
        this.plans.update((plans: readonly CampingPlanDTO[]): readonly CampingPlanDTO[] =>
            [...plans.filter((known: CampingPlanDTO): boolean => known.day !== plan.day || known.simulationId !== plan.simulationId), plan]);
        if (!this.belongsTo(plan, this._selected_simulation_id())) {
            return;
        }
        this.forgetNightsAfter(plan.day);
        this.setNight(night);
        if (this.is_night_pending) {
            // La lecture en cours peut dater d'avant ce plan : elle repart.
            this.requestNight();
        }
    }

    private forgetDay({ simulation_id, day }: CampingNightRef): void {
        this.plans.update((plans: readonly CampingPlanDTO[]): readonly CampingPlanDTO[] =>
            plans.filter((plan: CampingPlanDTO): boolean => plan.day !== day || plan.simulationId !== simulation_id));
        if (simulation_id !== this._selected_simulation_id()) {
            return;
        }
        this.nights.update((nights: ReadonlyMap<number, CampingNightDTO>): ReadonlyMap<number, CampingNightDTO> => {
            const remaining: Map<number, CampingNightDTO> = new Map<number, CampingNightDTO>(nights);
            remaining.delete(day);
            return remaining;
        });
        this.forgetNightsAfter(day);
    }

    /** Les nuits suivantes dépendent de celle qui vient de changer (campings, aménagement) : celle affichée est relue. */
    private forgetNightsAfter(day: number): void {
        this.nights.update((nights: ReadonlyMap<number, CampingNightDTO>): ReadonlyMap<number, CampingNightDTO> =>
            new Map<number, CampingNightDTO>([...nights].filter(([night_day]: [number, CampingNightDTO]): boolean => night_day <= day || night_day === this._selected_day())));
        if (this._selected_day() > day) {
            this.requestNight();
        }
    }

    private setNight(night: CampingNightDTO): void {
        this.nights.update((nights: ReadonlyMap<number, CampingNightDTO>): ReadonlyMap<number, CampingNightDTO> =>
            new Map<number, CampingNightDTO>(nights).set(night.day, night));
        if (this.saved_edits.size > 0) {
            this.citizen_edits.update((edits: ReadonlyMap<number, CitizenEdit>): ReadonlyMap<number, CitizenEdit> =>
                new Map<number, CitizenEdit>([...edits].filter(([, edit]: [number, CitizenEdit]): boolean => !this.saved_edits.has(edit))));
            this.saved_edits.clear();
        }
    }

    /** Lit le calcul du jour affiché, s'il a son plan. */
    private requestNight(): void {
        const night: CampingNightRef | null = this.selectedNight();
        this.is_night_pending = night !== null;
        this.night_requests.next(night);
    }

    private setPlans(dto: CampingPlansDTO): void {
        this.can_write.set(dto.access.canEdit && !this.is_readonly_town);
        this._town_day.set(dto.townDay);
        const known: ReadonlyMap<number, CampingPlanDTO> = new Map<number, CampingPlanDTO>(this.plans().map((plan: CampingPlanDTO): [number, CampingPlanDTO] => [plan.id, plan]));
        this.plans.set(dto.plans.map((plan: CampingPlanDTO): CampingPlanDTO => {
            const current: CampingPlanDTO | undefined = known.get(plan.id);
            return current !== undefined && current.version > plan.version ? current : plan;
        }));
        this._simulations.set(dto.simulations);
        if (!dto.simulations.some((simulation: CampingSimulationDTO): boolean => simulation.id === this._selected_simulation_id())) {
            // Pas encore choisi, ou supprimé : celui retenu pour la ville.
            this._selected_simulation_id.set(dto.simulations.find((simulation: CampingSimulationDTO): boolean => simulation.isRetained)?.id ?? null);
            this.nights.set(new Map<number, CampingNightDTO>());
        }
        this.requestNight();
    }

    /** Relit les plans et le calcul affiché. */
    private refresh(): void {
        if (this._loading() || this._load_failed() || this.destroy_ref.destroyed) {
            return;
        }
        this.plan_service.getPlans(this.map_id).pipe(takeUntilDestroyed(this.destroy_ref), catchError((): Observable<never> => EMPTY))
            .subscribe((plans: CampingPlansDTO): void => this.setPlans(plans));
    }

    /** Enregistre les campings et niveaux de Repos saisis, puis relit le calcul. */
    private flushCitizenEdits(): void {
        if (this.citizen_edits_timer === null) {
            return;
        }
        clearTimeout(this.citizen_edits_timer);
        this.citizen_edits_timer = null;
        const sent: [number, CitizenEdit][] = [...this.citizen_edits()].filter(([, edit]: [number, CitizenEdit]): boolean => !this.saved_edits.has(edit));
        // Sans takeUntilDestroyed : quitter la page n'annule pas un enregistrement.
        forkJoin(sent.map(([user_id, edit]: [number, CitizenEdit]): Observable<boolean> => this.saveCitizen(user_id, edit))).subscribe((saved: boolean[]): void => {
            sent.forEach(([user_id, edit]: [number, CitizenEdit], index: number): void => {
                if (saved[index]) {
                    this.saved_edits.add(edit);
                } else if (this.citizen_edits().get(user_id) === edit) {
                    this.citizen_edits.update((edits: ReadonlyMap<number, CitizenEdit>): ReadonlyMap<number, CitizenEdit> =>
                        new Map<number, CitizenEdit>([...edits].filter(([id]: [number, CitizenEdit]): boolean => id !== user_id)));
                }
            });
            this.citizens_saving.set(this.citizen_edits_timer !== null);
            if (!this.destroy_ref.destroyed) {
                this.requestNight();
            }
        });
    }

    /** Enregistre les réglages saisis pour un citoyen ; faux en cas d'échec (message déjà affiché par l'intercepteur). */
    private saveCitizen(user_id: number, edit: CitizenEdit): Observable<boolean> {
        const citizen: Citizen | undefined = this.citizens_by_id().get(user_id);
        if (citizen === undefined) {
            return of(false);
        }
        const hero_skills: HeroSkillLevels = edit.recluse_level === undefined ? citizen.hero_skills : { ...citizen.hero_skills, r: edit.recluse_level };
        const requests: Observable<void>[] = [];
        if (edit.campings !== undefined) {
            requests.push(this.town_service.updateCampingCount(user_id, edit.campings));
        }
        if (edit.recluse_level !== undefined) {
            requests.push(this.town_service.updateHeroSkills(user_id, hero_skills));
        }
        return forkJoin(requests).pipe(
            map((): boolean => {
                citizen.camping_count = edit.campings ?? citizen.camping_count;
                citizen.hero_skills = hero_skills;
                return true;
            }),
            catchError((): Observable<boolean> => of(false))
        );
    }
}
