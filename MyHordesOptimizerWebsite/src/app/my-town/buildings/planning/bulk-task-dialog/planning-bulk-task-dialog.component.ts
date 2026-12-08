import { ChangeDetectionStrategy, Component, computed, effect, inject, Signal, signal, untracked, WritableSignal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import moment from 'moment';
import { forkJoin, take } from 'rxjs';

import { DailyActionEnum, dailyActionMaxUses } from '../../../../_abstract_model/enum/daily-action.enum';
import { NightwatchPlanService } from '../../../../_abstract_model/services/nightwatch-plan.service';
import { Imports } from '../../../../_abstract_model/types/_types';
import { Item } from '../../../../_abstract_model/types/item.class';
import { NightwatchPlansDTO, NightwatchReferentialDTO } from '../../../nightwatch/nightwatch.types';
import { bulkAddTask, BulkTaskTemplate } from '../bulk-task.util';
import { HomeUpgradeRef } from '../home-upgrades.util';
import { BuildingPlanContentDTO, isPoolTask, PlanCitizenDTO, PlanItemDTO, PlanPool, PlanRepairKit, PlanTaskDTO, PlanTaskKind } from '../plan.types';
import { CitizenRef, HomeLevelRef } from '../plan-evaluation.util';
import { PlanningStore } from '../planning.store';
import { toNonNegativeInt } from '../planning-input.util';
import { itemLabel } from '../planning-labels.util';
import {
    citizenPool,
    citizenUpgradesAllowed,
    taskAction,
    taskActionAllowed,
    taskCalculatedPa,
    tasksBeforePoolTask,
    taskTargetLevel,
    taskUses
} from '../pool-tasks.util';
import { nightwatchRepairCount, REPAIR_KIT_UIDS } from '../repair-task.util';
import { plannableActions } from '../task-edit.util';
import { PlanningTaskFieldsComponent, TaskFieldsHomeLevel } from '../task-fields/planning-task-fields.component';

const material_modules: Imports = [MatButtonModule, MatCheckboxModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatMenuModule, MatSelectModule];

/** Source du pré-remplissage du nombre d'objets à réparer. */
export type RepairFillSource = 'bank' | 'bags' | 'nightwatch';

/** Citoyens à qui donner la consigne (ceux cochés à l'ouverture), ou poche entière (la fenêtre se ferme alors sur la tâche décrite, à prérégler avec `task`). */
export type PlanningBulkTaskDialogData = { user_ids: number[] } | { pool: PlanPool; task?: PlanTaskDTO };

/** Fenêtre « Ajouter une consigne » aux citoyens cochés, mêmes champs que l'édition en ligne ; se ferme sur le nombre de citoyens servis. */
@Component({
    selector: 'mho-planning-bulk-task-dialog',
    templateUrl: './planning-bulk-task-dialog.component.html',
    styleUrls: ['./planning-bulk-task-dialog.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [PlanningTaskFieldsComponent, ...material_modules]
})
export class PlanningBulkTaskDialogComponent {

    protected readonly store: PlanningStore = inject(PlanningStore);
    protected readonly data: PlanningBulkTaskDialogData = inject<PlanningBulkTaskDialogData>(MAT_DIALOG_DATA);
    private readonly nightwatch_service: NightwatchPlanService = inject(NightwatchPlanService);
    private readonly dialog_ref: MatDialogRef<PlanningBulkTaskDialogComponent, number | PlanTaskDTO> = inject<MatDialogRef<PlanningBulkTaskDialogComponent, number | PlanTaskDTO>>(MatDialogRef);

    /** Poche visée en mode « consigne pour tous », absente pour des citoyens cochés. */
    protected readonly pool: PlanPool | null = 'pool' in this.data ? this.data.pool : null;

    /** Vrai en modification d'une consigne globale existante. */
    protected readonly editing: boolean = 'pool' in this.data && this.data.task !== undefined;

    /** Citoyens visés : ceux cochés, ou ceux de la poche. */
    protected readonly user_ids: Signal<number[]> = computed((): number[] => {
        if (!('pool' in this.data)) {
            return this.data.user_ids;
        }
        const draft: BuildingPlanContentDTO | null = this.store.draft();
        const pool: PlanPool = this.data.pool;
        return draft === null ? [] : this.store.citizens()
            .filter((citizen: CitizenRef): boolean => citizenPool(draft, citizen) === pool)
            .map((citizen: CitizenRef): number => citizen.userId);
    });

    /** Actions proposables ce jour et permises à au moins un citoyen visé, comme dans l'édition en ligne. */
    protected readonly action_options: Signal<DailyActionEnum[]> = computed((): DailyActionEnum[] => plannableActions(this.store.displayable_actions())
        .filter((action: DailyActionEnum): boolean => this.user_ids().some((user_id: number): boolean => this.actionAllowed(action, user_id))));

    /** Niveaux de maison proposés en plus du niveau suivant de chacun : tous en chaos ou en Pandémonium, aucun sinon (un agrandissement par jour). */
    protected readonly home_levels: Signal<TaskFieldsHomeLevel[]> = computed((): TaskFieldsHomeLevel[] => !this.store.unlimited_home_levels() ? []
        : Array.from(this.store.homes().values())
            .filter((home: HomeLevelRef): boolean => home.level >= 1)
            .sort((a: HomeLevelRef, b: HomeLevelRef): number => a.level - b.level));

    /** Travaux personnels permis à au moins un citoyen visé (héros, habitation au niveau 1 ou plus, consignes globales comprises). */
    protected readonly upgrade_allowed: Signal<boolean> = computed((): boolean =>
        this.user_ids().some((user_id: number): boolean => citizenUpgradesAllowed(this.citizenRef(user_id), this.draftTasks(user_id))));

    protected readonly uses_default_label: string = $localize`Proposées à chacun`;
    protected readonly level_default_label: string = $localize`Niveau suivant de chacun`;

    protected readonly kind: WritableSignal<PlanTaskKind> = signal<PlanTaskKind>(this.action_options().length > 0 ? 'action' : 'free');
    protected readonly action_key: WritableSignal<string | null> = signal<string | null>(this.action_options()[0]?.key ?? null);
    protected readonly upgrade_key: WritableSignal<string | null> = signal<string | null>(this.store.home_upgrades()[0]?.key ?? null);
    /** Niveau visé (maison ou amélioration) ; nul = niveau suivant de chacun. */
    protected readonly level: WritableSignal<number | null> = signal<number | null>(null);
    protected readonly label: WritableSignal<string> = signal('');
    /** Utilisations de l'action, bornées aux possibilités de chacun ; nulles = celles proposées à chacun. */
    protected readonly uses: WritableSignal<number | null> = signal<number | null>(null);
    /** PA imposés à tous ; nuls = calculés pour chacun (0 pour une consigne libre). */
    protected readonly pa: WritableSignal<number | null> = signal<number | null>(null);

    /** Nombre d'objets à réparer. */
    protected readonly repair_count: WritableSignal<number | null> = signal<number | null>(null);
    protected readonly repair_kit: WritableSignal<PlanRepairKit> = signal<PlanRepairKit>('red');
    /** Une scie est portée pour remettre les kits rouges en état. */
    protected readonly repair_saw: WritableSignal<boolean> = signal(true);
    /** Objets à réparer après la veille d'hier ; nul tant qu'ils ne sont pas chargés. */
    protected readonly nightwatch_repairs: WritableSignal<number | null> = signal<number | null>(null);
    private nightwatch_requested: boolean = false;

    /** Libellés des kits, tirés du référentiel des objets. */
    protected readonly kit_labels: Signal<Record<PlanRepairKit, string>> = computed((): Record<PlanRepairKit, string> => {
        const items: readonly Item[] = this.store.items();
        const label = (kit: PlanRepairKit): string => {
            const item: Item | undefined = items.find((candidate: Item): boolean => candidate.uid === REPAIR_KIT_UIDS[kit]);
            return item === undefined ? REPAIR_KIT_UIDS[kit] : itemLabel(items, item.id, moment.locale());
        };
        return { red: label('red'), green: label('green') };
    });

    /** PA imposés proposés : consigne libre ou ajout à des citoyens cochés (en mode poche, les autres types sont toujours calculés). */
    protected readonly pa_shown: Signal<boolean> = computed((): boolean => this.pool === null || this.kind() === 'free');

    protected readonly upgrade: Signal<HomeUpgradeRef | undefined> = computed((): HomeUpgradeRef | undefined =>
        this.store.home_upgrades().find((candidate: HomeUpgradeRef): boolean => candidate.key === this.upgrade_key()));

    /** Utilisations possibles au plus parmi les citoyens visés, pour l'action choisie. */
    protected readonly max_uses: Signal<number> = computed((): number => {
        const action: DailyActionEnum | undefined = taskAction(this.action_key());
        return action === undefined ? 1 : Math.max(1, ...this.user_ids().map((user_id: number): number => {
            const citizen: CitizenRef | undefined = this.citizenRef(user_id);
            return dailyActionMaxUses(action, citizen?.jobKey ?? null, citizen?.heroSkills ?? null);
        }));
    });

    /** Choix proposés pour le nombre d'utilisations. */
    protected readonly use_options: Signal<number[]> = computed((): number[] =>
        Array.from({ length: this.max_uses() }, (_: unknown, index: number): number => index + 1));

    /** Formulaire complet et écriture permise. */
    protected readonly valid: Signal<boolean> = computed((): boolean => {
        if (!this.store.can_edit() || (this.pool === null && this.user_ids().length === 0)) {
            return false;
        }
        switch (this.kind()) {
            case 'action':
                return this.action_key() !== null;
            case 'homeUpgrade':
                return this.upgrade() !== undefined;
            case 'home':
                return true;
            case 'repair':
                return (this.repair_count() ?? 0) > 0;
            default:
                return this.label().trim() !== '';
        }
    });

    public constructor() {
        effect((): void => {
            if (this.kind() === 'repair') {
                untracked((): void => this.loadNightwatchRepairs());
            }
        });
        const task: PlanTaskDTO | undefined = 'pool' in this.data ? this.data.task : undefined;
        if (task !== undefined) {
            this.kind.set(task.kind);
            this.action_key.set(task.kind === 'action' ? (task.ref ?? null) : this.action_key());
            this.upgrade_key.set(task.kind === 'homeUpgrade' ? (task.ref ?? null) : this.upgrade_key());
            this.level.set(task.level ?? null);
            this.uses.set(task.count ?? null);
            this.label.set(task.label ?? '');
            this.pa.set(task.kind === 'free' ? task.pa : null);
            if (task.kind === 'repair') {
                this.repair_count.set(task.count ?? null);
                this.repair_kit.set(task.kit ?? 'red');
                this.repair_saw.set(task.saw ?? true);
            }
        }
    }

    /**
     * Pré-remplit le nombre d'objets à réparer.
     * @param {RepairFillSource} source Objets cassés en banque, en banque et dans les sacs, ou portés pendant la veille d'hier.
     */
    protected fillRepair(source: RepairFillSource): void {
        const broken: { bank: number; bags: number } = this.store.broken_items();
        switch (source) {
            case 'bank':
                this.repair_count.set(broken.bank);
                break;
            case 'bags':
                this.repair_count.set(broken.bank + broken.bags);
                break;
            default:
                this.repair_count.set(this.nightwatch_repairs());
        }
    }

    /**
     * Retient le nombre d'objets saisi.
     * @param {unknown} value Valeur saisie.
     */
    protected onRepairCount(value: unknown): void {
        this.repair_count.set(value === '' || value === null || value === undefined ? null : toNonNegativeInt(value));
    }

    /** Charge une fois les objets à réparer après la veille d'hier (proposition effective). */
    private loadNightwatchRepairs(): void {
        if (this.nightwatch_requested) {
            return;
        }
        this.nightwatch_requested = true;
        const day: number = this.store.selected_day() - 1;
        forkJoin({ plans: this.nightwatch_service.getPlans(), referential: this.nightwatch_service.getReferential() }).pipe(take(1))
            .subscribe(({ plans, referential }: { plans: NightwatchPlansDTO; referential: NightwatchReferentialDTO }): void =>
                this.nightwatch_repairs.set(nightwatchRepairCount(plans.plans, day, referential.items)));
    }

    /**
     * Change le type de consigne ; niveau et utilisations sont à rechoisir.
     * @param {PlanTaskKind} kind Type.
     */
    protected setKind(kind: PlanTaskKind): void {
        this.kind.set(kind);

        this.level.set(null);
        this.uses.set(null);
    }

    /**
     * Change l'action ; utilisations à rechoisir.
     * @param {string} key Clé de l'action.
     */
    protected setAction(key: string): void {
        this.action_key.set(key);
        this.uses.set(null);
    }

    /**
     * Change l'amélioration ; niveau à rechoisir.
     * @param {string} key Clé de l'amélioration.
     */
    protected setUpgrade(key: string): void {
        this.upgrade_key.set(key);
        this.level.set(null);
    }

    /**
     * Retient les PA saisis ; vide = PA calculés pour chacun.
     * @param {unknown} value Valeur saisie.
     */
    protected onPa(value: unknown): void {
        this.pa.set(value === '' || value === null || value === undefined ? null : toNonNegativeInt(value));
    }

    /** Ajoute la consigne aux citoyens visés et ferme la fenêtre sur le nombre de citoyens servis. */
    protected confirm(): void {
        if (!this.valid()) {
            return;
        }
        const template: BulkTaskTemplate = this.template();
        if (this.pool !== null) {
            this.dialog_ref.close(this.kind() === 'repair'
                ? { kind: 'repair', count: this.repair_count(), kit: this.repair_kit(), saw: this.repair_saw(), pa: 0 }
                : this.poolTask(template));
            return;
        }
        const pa_of: (user_id: number) => number = this.paOf();
        const count_of: ((user_id: number) => number) | undefined = this.countOf();
        const level_of: ((user_id: number) => number | null) | undefined = this.levelOf();
        const action: DailyActionEnum | undefined = this.kind() === 'action' ? taskAction(this.action_key()) : undefined;
        const user_ids: number[] = this.user_ids().filter((user_id: number): boolean => action === undefined || this.actionAllowed(action, user_id));
        let added: number = 0;
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            added = bulkAddTask(content, user_ids, template, pa_of, count_of, level_of);
        });
        this.dialog_ref.close(added);
    }

    /**
     * Tâche de poche décrite par le formulaire : niveau et utilisations nuls = ceux de chacun, PA calculés pour chacun sauf consigne libre.
     * @param {BulkTaskTemplate} template Consigne décrite.
     * @returns {PlanTaskDTO} Tâche.
     */
    private poolTask(template: BulkTaskTemplate): PlanTaskDTO {
        switch (template.kind) {
            case 'action':
                return { kind: 'action', ref: template.ref, count: this.uses(), pa: 0 };
            case 'homeUpgrade':
                return { kind: 'homeUpgrade', ref: template.ref, level: this.level(), pa: 0 };
            case 'home':
                return { kind: 'home', level: this.level(), pa: 0 };
            default:
                return { kind: 'free', label: this.label().trim(), pa: this.pa() ?? 0 };
        }
    }

    /**
     * Consigne décrite par le formulaire.
     * @returns {BulkTaskTemplate} Consigne sans PA.
     */
    private template(): BulkTaskTemplate {
        switch (this.kind()) {
            case 'action':
                return { kind: 'action', ref: this.action_key() };
            case 'homeUpgrade':
                return { kind: 'homeUpgrade', ref: this.upgrade_key(), level: this.level() };
            case 'home':
                return { kind: 'home', level: this.level() };
            default:
                return { kind: 'free', label: this.label() };
        }
    }

    /**
     * Utilisations prévues d'une action pour un citoyen : celles choisies dans la limite de ses possibilités, sinon celles proposées.
     * @returns {((user_id: number) => number) | undefined} Calcul des utilisations, absent hors action.
     */
    private countOf(): ((user_id: number) => number) | undefined {
        const action: DailyActionEnum | undefined = this.kind() === 'action' ? taskAction(this.action_key()) : undefined;
        if (action === undefined) {
            return undefined;
        }
        const uses: number | null = this.uses();
        return (user_id: number): number => taskUses(action, uses, this.citizenRef(user_id));
    }

    /**
     * Niveau visé de chaque citoyen pour un travail de maison (comme dans l'édition en ligne).
     * @returns {((user_id: number) => number | null) | undefined} Calcul du niveau, absent hors travaux de maison.
     */
    private levelOf(): ((user_id: number) => number | null) | undefined {
        const kind: PlanTaskKind = this.kind();
        if (kind !== 'home' && kind !== 'homeUpgrade') {
            return undefined;
        }
        const upgrade: HomeUpgradeRef | undefined = kind === 'homeUpgrade' ? this.upgrade() : undefined;
        const target: number | null = this.level();
        const homes: ReadonlyMap<number, HomeLevelRef> = this.store.homes();
        return (user_id: number): number | null => taskTargetLevel(kind, upgrade, target, this.citizenRef(user_id), this.draftTasks(user_id), homes);
    }

    /**
     * PA de la consigne pour un citoyen : ceux saisis s'il y en a, sinon les PA calculés pour lui.
     * @returns {(user_id: number) => number} Calcul des PA.
     */
    private paOf(): (user_id: number) => number {
        const imposed: number | null = this.pa();
        if (imposed !== null) {
            return (): number => imposed;
        }
        const level_of: ((user_id: number) => number | null) | undefined = this.levelOf();
        const count_of: ((user_id: number) => number) | undefined = this.countOf();
        const kind: PlanTaskKind = this.kind();
        const action: DailyActionEnum | undefined = taskAction(this.action_key());
        const upgrade: HomeUpgradeRef | undefined = this.upgrade();
        const homes: ReadonlyMap<number, HomeLevelRef> = this.store.homes();
        return (user_id: number): number =>
            taskCalculatedPa(kind, action, upgrade, level_of?.(user_id) ?? 0, count_of?.(user_id) ?? null, this.citizenRef(user_id), homes);
    }

    /**
     * Action permise à un citoyen (Fouiller les déchets : bannis, ou tous en chaos).
     * @param {DailyActionEnum} action Action.
     * @param {number} user_id Identifiant du citoyen.
     * @returns {boolean} Vrai si permise.
     */
    private actionAllowed(action: DailyActionEnum, user_id: number): boolean {
        return taskActionAllowed(action, this.citizenRef(user_id), this.store.chaos());
    }

    /**
     * Citoyen retenu dans le budget, avec son métier et ses compétences héroïques.
     * @param {number} user_id Identifiant du citoyen.
     * @returns {CitizenRef | undefined} Citoyen, absent s'il est inconnu.
     */
    private citizenRef(user_id: number): CitizenRef | undefined {
        return this.store.citizens().find((citizen: CitizenRef): boolean => citizen.userId === user_id);
    }

    /**
     * Consignes vues par la consigne décrite pour un citoyen, comme au gel : les siennes puis les copies des consignes globales
     * placées avant elle (à son rang en modification, en fin de poche sinon).
     * @param {number} user_id Identifiant du citoyen.
     * @returns {PlanTaskDTO[]} Consignes.
     */
    private draftTasks(user_id: number): PlanTaskDTO[] {
        const draft: BuildingPlanContentDTO | null = this.store.draft();
        const citizen: CitizenRef | undefined = this.citizenRef(user_id);
        if (draft === null || citizen === undefined) {
            return draft?.citizens.find((entry: PlanCitizenDTO): boolean => entry.userId === user_id)?.tasks ?? [];
        }
        const pool: PlanPool = this.pool ?? citizenPool(draft, citizen);
        const id: string | null | undefined = 'pool' in this.data ? this.data.task?.id : undefined;
        const index: number | undefined = typeof id === 'string' ? draft.programs[pool].findIndex((item: PlanItemDTO): boolean => isPoolTask(item) && item.task.id === id) : undefined;
        return tasksBeforePoolTask(draft, pool, citizen, this.store.pool_task_context(), index);
    }
}
