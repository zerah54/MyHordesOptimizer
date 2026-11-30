import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, Injector, output, OutputEmitterRef, Signal, signal, WritableSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../../_abstract_model/const';
import { Imports } from '../../../../_abstract_model/types/_types';
import { Building } from '../../../../_abstract_model/types/building.class';
import { IconApComponent } from '../../../../_shared/icon-ap/icon-ap.component';
import { repairLifeAfterPa, repairPaFor, StepIssue, StepResult } from '../building-progress.util';
import { BuildingUpgradesDTO, upgradeLevelText } from '../building-upgrades.types';
import { PlanningBulkTaskDialogComponent, PlanningBulkTaskDialogData } from '../bulk-task-dialog/planning-bulk-task-dialog.component';
import {
    BuildingPlanContentDTO,
    isBuildingStep,
    isPoolTask,
    PlanFrozenTargetDTO,
    PlanItemDTO,
    PlanPool,
    PlanStepDTO,
    PlanStepKind,
    PlanStepMode,
    PlanTaskDTO,
    PlanTaskItemDTO,
    stepMode
} from '../plan.types';
import { stepIssueLabel } from '../plan-alerts.util';
import { BuildingRef, DayEvaluation, EveningVote, WORKSHOP_UID } from '../plan-evaluation.util';
import { PlanningStore } from '../planning.store';
import { toNonNegativeInt } from '../planning-input.util';
import { taskIcon, taskLabel } from '../planning-labels.util';
import { freezePoolTask, poolTaskAutoPa, PoolTaskContext, sameFreezeTarget } from '../pool-tasks.util';
import {
    addInstruction,
    addPoolTask,
    ItemPosition,
    moveItem,
    removeItem,
    replacePoolTask,
    setInstructions,
    setInstructionText,
    setPoolTaskBudgetPa,
    setPoolTaskNote,
    setStepMode,
    setStepNote
} from '../program-edit.util';
import { repairHpPerAp } from '../workshop.util';

const angular_common: Imports = [FormsModule, NgTemplateOutlet];
const components: Imports = [IconApComponent];
const cdk_modules: Imports = [DragDropModule];
const material_modules: Imports = [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatSelectModule, MatTooltipModule];

/** Action proposée dans le menu d'une étape : nature et mode, encodés `kind:mode`. */
interface ModeOption {
    value: string;
    label: string;
}

/** Gain de l'évolution votée le soir : niveau atteint, défense gagnée pour la nuit et texte du niveau. */
interface VoteGain {
    level: number;
    defense: number;
    water: number;
    text: string | null;
}

/** PV avant et après une réparation évaluée. */
interface RepairLives {
    before: number;
    after: number;
    max: number;
}

/** Programme du jour : consignes du jour, sections non-bannis et bannis, étapes et consignes réordonnables. */
@Component({
    selector: 'mho-planning-program',
    templateUrl: './planning-program.component.html',
    styleUrls: ['./planning-program.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...cdk_modules, ...material_modules]
})
export class PlanningProgramComponent {

    /** Demande d'ouverture du tiroir de choix des chantiers pour une section. */
    public readonly choose: OutputEmitterRef<PlanPool> = output<PlanPool>();

    protected readonly store: PlanningStore = inject(PlanningStore);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly injector: Injector = inject(Injector);
    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly issueLabel: (issue: StepIssue) => string = stepIssueLabel;
    private readonly locale: string = moment.locale();
    /** Aide de la défense d'un chantier, suivie de sa défense propre. */
    protected readonly defenceTooltip: string = $localize`Défense réellement gagnée par la ville une fois terminé (objets de défense consommés, effets sur les maisons, cercueils…). Défense propre :`;

    /** Sections dont le champ « nouvelle consigne » est ouvert. */
    protected readonly adding: WritableSignal<ReadonlySet<PlanPool>> = signal<ReadonlySet<PlanPool>>(new Set<PlanPool>());
    /** Étapes dont le champ de note est ouvert (`pool:index`). */
    protected readonly noting: WritableSignal<ReadonlySet<string>> = signal<ReadonlySet<string>>(new Set<string>());

    /** Icône de chaque chantier du référentiel. */
    private readonly icons: Signal<ReadonlyMap<number, string>> = computed((): ReadonlyMap<number, string> =>
        new Map<number, string>(this.store.catalog().map((building: Building): [number, string] => [building.id, building.img])));



    /**
     * Éléments d'une section (étapes et consignes).
     * @param {PlanPool} pool Section.
     * @returns {PlanItemDTO[]} Éléments dans l'ordre d'exécution.
     */
    protected items(pool: PlanPool): PlanItemDTO[] {
        return this.store.draft()?.programs[pool] ?? [];
    }

    /**
     * Étape de chantier, ou nul pour une consigne.
     * @param {PlanItemDTO} item Élément.
     * @returns {PlanStepDTO | null} Étape.
     */
    protected asStep(item: PlanItemDTO): PlanStepDTO | null {
        return isBuildingStep(item) ? item : null;
    }

    /**
     * Consigne globale, ou nul pour un autre élément.
     * @param {PlanItemDTO} item Élément.
     * @returns {PlanTaskItemDTO | null} Consigne globale.
     */
    protected asPoolTask(item: PlanItemDTO): PlanTaskItemDTO | null {
        return isPoolTask(item) ? item : null;
    }

    /**
     * Libellé d'une consigne globale.
     * @param {PlanTaskDTO} task Tâche.
     * @returns {string} Libellé.
     */
    protected taskText(task: PlanTaskDTO): string {
        return taskLabel(task, this.store.homes());
    }

    /**
     * Icône d'une consigne globale, vide sans icône.
     * @param {PlanTaskDTO} task Tâche.
     * @returns {string} Chemin de l'icône.
     */
    protected taskImage(task: PlanTaskDTO): string {
        const img: string = taskIcon(task);
        return img === '' ? '' : HORDES_IMG_REPO + img;
    }

    /** PA calculés de chaque consigne globale pour sa poche (par identifiant), recalculés une fois par changement du contenu. */
    private readonly auto_pa: Signal<ReadonlyMap<string, number>> = computed((): ReadonlyMap<string, number> => {
        const draft: BuildingPlanContentDTO | null = this.store.draft();
        const result: Map<string, number> = new Map<string, number>();
        if (draft === null) {
            return result;
        }
        const context: PoolTaskContext = this.store.pool_task_context();
        for (const pool of ['banned', 'regular'] as PlanPool[]) {
            for (const item of draft.programs[pool]) {
                if (isPoolTask(item) && typeof item.task.id === 'string') {
                    result.set(item.task.id, poolTaskAutoPa(draft, pool, item, context));
                }
            }
        }
        return result;
    });

    /**
     * PA calculés d'une consigne globale pour sa poche, proposés quand « PA comptés » est vide.
     * @param {PlanTaskDTO} task Tâche.
     * @returns {number} PA.
     */
    protected autoPa(task: PlanTaskDTO): number {
        return this.auto_pa().get(task.id ?? '') ?? 0;
    }

    /**
     * Ouvre la fenêtre de consigne globale ; la tâche validée est passée à `apply`.
     * @param {PlanPool} pool Poche.
     * @param {PlanTaskDTO | undefined} task Tâche à modifier, absente pour un ajout.
     * @param {(task: PlanTaskDTO) => void} apply Application de la tâche validée.
     */
    private openPoolTask(pool: PlanPool, task: PlanTaskDTO | undefined, apply: (task: PlanTaskDTO) => void): void {
        this.dialog.open<PlanningBulkTaskDialogComponent, PlanningBulkTaskDialogData, PlanTaskDTO | number>(PlanningBulkTaskDialogComponent, {
            injector: this.injector,
            data: { pool, task },
            width: '28rem',
            maxWidth: '95vw'
        }).afterClosed().subscribe((result: PlanTaskDTO | number | undefined): void => {
            if (typeof result === 'object') {
                apply(result);
            }
        });
    }

    /**
     * Gel d'une consigne globale à son rang, seulement le jour courant (un jour à venir reste en calcul direct jusqu'à ce jour).
     * @param {BuildingPlanContentDTO} content Copie de travail.
     * @param {PlanPool} pool Poche.
     * @param {PlanTaskDTO} task Consigne.
     * @param {number} [index] Rang dans le programme de la poche ; absent = en fin.
     * @returns {Record<string, PlanFrozenTargetDTO> | null} Gel, nul hors jour courant ou pour une consigne libre.
     */
    private freeze(content: BuildingPlanContentDTO, pool: PlanPool, task: PlanTaskDTO, index?: number): Record<string, PlanFrozenTargetDTO> | null {
        return this.store.selected_day() === this.store.current_day ? freezePoolTask(content, pool, task, this.store.pool_task_context(), index) : null;
    }

    /**
     * Ajoute une consigne globale en fin de poche.
     * @param {PlanPool} pool Poche.
     */
    protected addPoolTask(pool: PlanPool): void {
        this.openPoolTask(pool, undefined, (task: PlanTaskDTO): void => {
            this.store.updateDraft((content: BuildingPlanContentDTO): void => addPoolTask(content, pool, task, this.freeze(content, pool, task)));
        });
    }

    /**
     * Rouvre la fenêtre prérempli pour modifier une consigne globale.
     * @param {PlanPool} pool Poche.
     * @param {number} index Rang.
     */
    protected editPoolTask(pool: PlanPool, index: number): void {
        const item: PlanItemDTO | undefined = this.items(pool)[index];
        if (item === undefined || !isPoolTask(item)) {
            return;
        }
        const id: string | null | undefined = item.task.id;
        this.openPoolTask(pool, item.task, (task: PlanTaskDTO): void => {
            this.store.flushEdits();
            this.store.updateDraft((content: BuildingPlanContentDTO): void => {
                for (const candidate of ['banned', 'regular'] as PlanPool[]) {
                    const position: number = content.programs[candidate].findIndex((entry: PlanItemDTO): boolean => isPoolTask(entry) && entry.task.id === id);
                    if (position >= 0) {
                        const item: PlanTaskItemDTO = content.programs[candidate][position] as PlanTaskItemDTO;
                        const fresh: Record<string, PlanFrozenTargetDTO> | null = this.freeze(content, candidate, task, position);
                        // Même cible : un travail déjà fait n'est pas reciblé, seuls les citoyens sans entrée sont gelés.
                        replacePoolTask(content, { pool: candidate, index: position }, task, fresh !== null && sameFreezeTarget(item.task, task) ? { ...fresh, ...item.frozen } : fresh);
                        return;
                    }
                }
            });
        });
    }

    /**
     * Note d'une consigne globale, appliquée après un court délai.
     * @param {PlanPool} pool Poche.
     * @param {number} index Rang.
     * @param {string} value Saisie.
     */
    protected onPoolTaskNote(pool: PlanPool, index: number, value: string): void {
        this.store.deferEdit(`note:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setPoolTaskNote(content, { pool, index }, value);
        });
    }

    /**
     * PA comptés d'une consigne globale, appliqués après un court délai ; vide = calcul automatique.
     * @param {PlanPool} pool Poche.
     * @param {number} index Rang.
     * @param {unknown} value Saisie.
     * @param {HTMLInputElement} input Champ, resynchronisé sur la valeur retenue.
     */
    protected onBudgetPa(pool: PlanPool, index: number, value: unknown, input: HTMLInputElement): void {
        const parsed: number | null = value === '' || value === null || value === undefined ? null : toNonNegativeInt(value);
        if (parsed !== null && String(parsed) !== String(value)) {
            input.value = String(parsed);
        }
        this.store.deferEdit(`budget:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setPoolTaskBudgetPa(content, { pool, index }, parsed);
        });
    }

    /**
     * Vrai si le champ de note d'une consigne globale est visible : note existante ou saisie en cours.
     * @param {PlanPool} pool Poche.
     * @param {number} index Rang.
     * @param {PlanTaskItemDTO} item Consigne globale.
     * @returns {boolean} Vrai si visible.
     */
    protected showsPoolTaskNote(pool: PlanPool, index: number, item: PlanTaskItemDTO): boolean {
        return (item.note ?? '') !== '' || this.noting().has(`${pool}:${index}`);
    }

    /**
     * Résultat évalué d'une étape.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang dans la section.
     * @returns {StepResult | undefined} Résultat, absent sans évaluation (jour passé).
     */
    protected result(pool: PlanPool, index: number): StepResult | undefined {
        return this.store.evaluation()?.results.find((result: StepResult): boolean => result.pool === pool && result.index === index);
    }

    /**
     * Libellé d'un chantier ; son identifiant s'il est introuvable.
     * @param {number} building_id Chantier.
     * @returns {string} Libellé.
     */
    protected label(building_id: number): string {
        return this.store.buildings().get(building_id)?.label ?? `#${building_id}`;
    }

    /**
     * Icône d'un chantier, vide s'il est inconnu.
     * @param {number} building_id Chantier.
     * @returns {string} Chemin de l'icône.
     */
    protected icon(building_id: number): string {
        const img: string | undefined = this.icons().get(building_id);
        return img === undefined ? '' : HORDES_IMG_REPO + img;
    }

    /**
     * Défense propre d'un chantier (référentiel).
     * @param {number} building_id Chantier.
     * @returns {number} Défense du référentiel, 0 s'il est inconnu.
     */
    protected defence(building_id: number): number {
        return this.store.buildings().get(building_id)?.defence ?? 0;
    }

    /**
     * Défense réellement gagnée par la ville une fois le chantier terminé (objets de défense consommés, effets sur les maisons,
     * cercueils…) ; sa défense propre sans évaluation.
     * @param {number} building_id Chantier.
     * @returns {number} Gain réel, négatif si le chantier consomme plus de défense qu'il n'en apporte.
     */
    protected realDefence(building_id: number): number {
        return this.store.evaluation()?.realDefense.get(building_id) ?? this.defence(building_id);
    }

    /**
     * Un chantier sans état synchronisé n'est pas débloqué dans la ville.
     * @param {number} building_id Chantier.
     * @returns {boolean} Vrai s'il n'est pas débloqué.
     */
    protected isLocked(building_id: number): boolean {
        return !this.store.synced_ids().has(building_id);
    }

    /**
     * Actions proposées pour une étape selon l'état du chantier au début du jour (construire s'il ne l'est pas, réparer s'il l'est ;
     * tout sur un jour passé) ; « passer la nuit » seulement pour un chantier qui peut perdre des PV. L'action en cours reste proposée.
     * @param {PlanStepDTO} step Étape.
     * @returns {ModeOption[]} Options du menu.
     */
    protected modeOptions(step: PlanStepDTO): ModeOption[] {
        const current: string = this.modeValue(step);
        const built: boolean | undefined = this.store.evaluation()?.progressBefore.get(step.buildingId)?.built;
        const options: ModeOption[] = [];
        if (built !== true || current.startsWith('build:')) {
            options.push({ value: 'build:finish', label: $localize`Terminer` }, { value: 'build:leave', label: $localize`Laisser à N PA` });
        }
        if (built !== false || current.startsWith('repair:')) {
            options.push({ value: 'repair:finish', label: $localize`Réparer entièrement` });
            if ((this.store.evaluation()?.nightLoss.get(step.buildingId) ?? 0) > 0 || current === 'repair:survive') {
                options.push({ value: 'repair:survive', label: $localize`Réparer pour passer la nuit` });
            }
            options.push({ value: 'repair:leave', label: $localize`Réparer jusqu'à N PV` });
        }
        return options;
    }

    /**
     * Valeur courante du menu d'action.
     * @param {PlanStepDTO} step Étape.
     * @returns {string} `kind:mode`.
     */
    protected modeValue(step: PlanStepDTO): string {
        return `${step.kind}:${stepMode(step)}`;
    }

    /**
     * Vrai si l'étape attend une cible saisie (« laisser à N » ou « réparer jusqu'à N »).
     * @param {PlanStepDTO} step Étape.
     * @returns {boolean} Vrai en mode `leave`.
     */
    protected isLeave(step: PlanStepDTO): boolean {
        return stepMode(step) === 'leave';
    }

    /**
     * Change la nature et le mode d'une étape.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {string} value `kind:mode` choisi.
     */
    protected setMode(pool: PlanPool, index: number, value: string): void {
        const [kind, mode]: string[] = value.split(':');
        this.store.flushEdits();
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            const item: PlanItemDTO | undefined = content.programs[pool][index];
            if (item !== undefined && isBuildingStep(item)) {
                item.kind = kind as PlanStepKind;
                setStepMode(content, { pool, index }, mode as PlanStepMode, 0);
            }
        });
    }

    /**
     * PA restants visés (« laisser à N PA »), appliqués après un court délai.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {unknown} value Saisie.
     */
    protected onTarget(pool: PlanPool, index: number, value: unknown): void {
        const target: number = toNonNegativeInt(value);
        this.store.deferEdit(`target:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setStepMode(content, { pool, index }, 'leave', target);
        });
    }

    /**
     * PV avant et après une réparation évaluée.
     * @param {PlanStepDTO} step Étape de réparation.
     * @param {StepResult | undefined} result Résultat évalué.
     * @returns {RepairLives | null} PV, nuls sans évaluation.
     */
    protected repairLives(step: PlanStepDTO, result: StepResult | undefined): RepairLives | null {
        const max: number = this.maxLifeOf(step.buildingId);
        if (result === undefined || max <= 0) {
            return null;
        }
        const after: number = max - result.remainingAfter;
        return { before: after - result.points, after, max };
    }

    /**
     * PV max d'un chantier tels que le calcul les utilise : état de la ville au début du jour, sinon référentiel.
     * @param {number} building_id Chantier.
     * @returns {number} PV max.
     */
    protected maxLifeOf(building_id: number): number {
        return this.store.evaluation()?.progressBefore.get(building_id)?.maxLife || (this.store.buildings().get(building_id)?.maxLife ?? 0);
    }

    /**
     * PV visés d'une réparation « jusqu'à N PV ».
     * @param {PlanStepDTO} step Étape.
     * @returns {number} PV visés.
     */
    protected targetLife(step: PlanStepDTO): number {
        const max: number = this.maxLifeOf(step.buildingId);
        return Math.max(0, max - step.targetRemaining);
    }

    /**
     * PA nécessaires pour atteindre les PV visés, selon l'atelier du jour.
     * @param {PlanStepDTO} step Étape.
     * @param {StepResult | undefined} result Résultat évalué.
     * @returns {number | null} PA, nuls sans évaluation.
     */
    protected targetPa(step: PlanStepDTO, result: StepResult | undefined): number | null {
        const lives: RepairLives | null = this.repairLives(step, result);
        if (lives === null) {
            return null;
        }
        return repairPaFor(lives.before, this.targetLife(step), this.store.evaluation()?.workshopLevel ?? 0);
    }

    /**
     * PV visés saisis : cible = PV max − PV visés, appliquée après un court délai.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {PlanStepDTO} step Étape.
     * @param {unknown} value Saisie.
     */
    protected onTargetLife(pool: PlanPool, index: number, step: PlanStepDTO, value: unknown): void {
        const max: number = this.maxLifeOf(step.buildingId);
        const life: number = Math.min(max, toNonNegativeInt(value));
        this.store.deferEdit(`target:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setStepMode(content, { pool, index }, 'leave', max - life);
        });
    }

    /**
     * PA saisis : PV visés = PV avant + PA × PV/PA (atelier), plafonnés aux PV max ; appliqués après un court délai.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {PlanStepDTO} step Étape.
     * @param {StepResult | undefined} result Résultat évalué.
     * @param {unknown} value Saisie.
     */
    protected onTargetPa(pool: PlanPool, index: number, step: PlanStepDTO, result: StepResult | undefined, value: unknown): void {
        const lives: RepairLives | null = this.repairLives(step, result);
        if (lives === null) {
            return;
        }
        const life: number = repairLifeAfterPa(lives.before, lives.max, toNonNegativeInt(value), this.store.evaluation()?.workshopLevel ?? 0);
        this.store.deferEdit(`target:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setStepMode(content, { pool, index }, 'leave', lives.max - life);
        });
    }

    /**
     * PV rendus par PA aujourd'hui (atelier compris).
     * @returns {number} PV par PA.
     */
    protected hpPerAp(): number {
        return repairHpPerAp(this.store.evaluation()?.workshopLevel ?? 0);
    }

    /**
     * PA à laisser pour qu'un vote d'atelier termine le chantier gratuitement demain ; nul hors vote d'atelier.
     * @param {number} building_id Chantier.
     * @returns {number | null} Seuil strictement positif, sinon nul.
     */
    protected freeThreshold(building_id: number): number | null {
        const evaluation: DayEvaluation | null = this.store.evaluation();
        if (evaluation?.vote?.uid !== WORKSHOP_UID && evaluation?.secondVote?.uid !== WORKSHOP_UID) {
            return null;
        }
        const threshold: number = evaluation.freeThresholds.get(building_id) ?? 0;
        return threshold > 0 ? threshold : null;
    }

    /**
     * Brasier Sacrificiel construit au soir : la nuit applique une seconde évolution.
     * @returns {boolean} Vrai si le second vote est proposé.
     */
    protected doubleVote(): boolean {
        return this.store.evaluation()?.doubleVote === true;
    }

    /** Chantiers votables le soir : à évolution et construits en fin de journée (déjà ou par le programme), plus le chantier déjà voté. */
    protected voteOptions(): BuildingRef[] {
        return this.upgradableOptions(this.store.draft()?.eveningVoteBuildingId ?? null, null);
    }

    /** Chantiers votables en second : comme le premier vote, sans le chantier déjà voté en premier (jamais deux fois le même). */
    protected secondVoteOptions(): BuildingRef[] {
        const draft: BuildingPlanContentDTO | null = this.store.draft();
        return this.upgradableOptions(draft?.eveningSecondVoteBuildingId ?? null, draft?.eveningVoteBuildingId ?? null);
    }

    /**
     * Gain de l'évolution votée : niveau atteint, défense gagnée pour la nuit (l'évolution s'applique avant l'attaque) et texte du
     * niveau dans la langue du site ; nul sans vote ou sans évaluation.
     * @returns {VoteGain | null} Gain.
     */
    protected voteGain(): VoteGain | null {
        return this.gainOf(this.store.evaluation()?.vote ?? null);
    }

    /**
     * Gain de la seconde évolution, comme {@link voteGain}.
     * @returns {VoteGain | null} Gain.
     */
    protected secondVoteGain(): VoteGain | null {
        return this.gainOf(this.store.evaluation()?.secondVote ?? null);
    }

    /**
     * Choisit le chantier voté le soir ; s'il était le second vote, celui-ci est vidé (jamais deux fois le même chantier).
     * @param {number | null} building_id Chantier, nul pour aucun.
     */
    protected onVote(building_id: number | null): void {
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            content.eveningVoteBuildingId = building_id;
            if (building_id !== null && content.eveningSecondVoteBuildingId === building_id) {
                content.eveningSecondVoteBuildingId = null;
            }
        });
    }

    /**
     * Choisit le second chantier voté le soir.
     * @param {number | null} building_id Chantier, nul pour aucun.
     */
    protected onSecondVote(building_id: number | null): void {
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            content.eveningSecondVoteBuildingId = building_id;
        });
    }

    /**
     * Chantiers votables : à évolution, sous leur niveau maximum et construits en fin de journée (déjà ou par le programme), plus le
     * chantier déjà choisi.
     * @param {number | null} kept_id Chantier déjà choisi, toujours proposé.
     * @param {number | null} excluded_id Chantier à écarter.
     * @returns {BuildingRef[]} Chantiers triés par nom.
     */
    private upgradableOptions(kept_id: number | null, excluded_id: number | null): BuildingRef[] {
        const evaluation: DayEvaluation | null = this.store.evaluation();
        const upgrades: BuildingUpgradesDTO = this.store.upgrades();
        const upgradable: ReadonlySet<number> = new Set<number>(this.store.catalog().filter((building: Building): boolean => building.has_upgrade).map((building: Building): number => building.id));
        const maxed: (building: BuildingRef) => boolean = (building: BuildingRef): boolean =>
            (evaluation?.buildingLevelsBefore.get(building.uid) ?? 0) >= (upgrades[building.uid]?.maxLevel ?? Number.MAX_SAFE_INTEGER);
        return [...this.store.plannable_buildings()]
            .sort((a: BuildingRef, b: BuildingRef): number => a.label.localeCompare(b.label))
            .filter((building: BuildingRef): boolean => building.id !== excluded_id && (building.id === kept_id
                || (upgradable.has(building.id) && !maxed(building) && (evaluation === null || evaluation.progressAfter.get(building.id)?.built === true))));
    }

    /**
     * Gain d'une évolution votée, avec le texte du niveau dans la langue du site.
     * @param {EveningVote | null} vote Évolution évaluée.
     * @returns {VoteGain | null} Gain, nul sans vote.
     */
    private gainOf(vote: EveningVote | null): VoteGain | null {
        if (vote === null) {
            return null;
        }
        return { level: vote.level, defense: vote.defense, water: vote.water, text: upgradeLevelText(this.store.upgrades(), vote.uid, vote.level, this.locale) };
    }

    /**
     * Ouvre ou ferme le champ de note d'une étape.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     */
    protected toggleNote(pool: PlanPool, index: number): void {
        const key: string = `${pool}:${index}`;
        const next: Set<string> = new Set<string>(this.noting());
        if (next.has(key)) {
            next.delete(key);
        } else {
            next.add(key);
        }
        this.noting.set(next);
    }

    /**
     * Vrai si le champ de note d'une étape est visible.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {PlanStepDTO} step Étape.
     * @returns {boolean} Vrai si la note existe ou est en cours de saisie.
     */
    protected showsNote(pool: PlanPool, index: number, step: PlanStepDTO): boolean {
        return (step.note ?? '') !== '' || this.noting().has(`${pool}:${index}`);
    }

    /**
     * Note d'une étape, appliquée après un court délai.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {string} value Saisie.
     */
    protected onNote(pool: PlanPool, index: number, value: string): void {
        this.store.deferEdit(`note:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setStepNote(content, { pool, index }, value);
        });
    }

    /**
     * Texte d'une consigne, appliqué après un court délai.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     * @param {string} value Saisie.
     */
    protected onInstructionText(pool: PlanPool, index: number, value: string): void {
        this.store.deferEdit(`instruction:${pool}:${index}`, (content: BuildingPlanContentDTO): void => {
            setInstructionText(content, { pool, index }, value);
        });
    }

    /**
     * Consignes du jour, appliquées après un court délai.
     * @param {string} value Saisie.
     */
    protected onInstructions(value: string): void {
        this.store.deferEdit('instructions', (content: BuildingPlanContentDTO): void => {
            setInstructions(content, value);
        });
    }

    /**
     * Ouvre ou ferme le champ « nouvelle consigne » d'une section.
     * @param {PlanPool} pool Section.
     */
    protected toggleAdding(pool: PlanPool): void {
        const next: Set<PlanPool> = new Set<PlanPool>(this.adding());
        if (next.has(pool)) {
            next.delete(pool);
        } else {
            next.add(pool);
        }
        this.adding.set(next);
    }

    /**
     * Ajoute la consigne saisie en fin de section.
     * @param {PlanPool} pool Section.
     * @param {HTMLInputElement} input Champ de saisie.
     */
    protected addInstruction(pool: PlanPool, input: HTMLInputElement): void {
        const text: string = input.value;
        if (text.trim() === '') {
            return;
        }
        this.store.updateDraft((content: BuildingPlanContentDTO): void => addInstruction(content, pool, text));
        input.value = '';
    }

    /**
     * Passe un élément dans l'autre section (en fin de liste).
     * @param {PlanPool} pool Section actuelle.
     * @param {number} index Rang.
     */
    protected switchPool(pool: PlanPool, index: number): void {
        const target: PlanPool = pool === 'regular' ? 'banned' : 'regular';
        this.move({ pool, index }, { pool: target, index: this.items(target).length });
    }

    /**
     * Supprime un élément.
     * @param {PlanPool} pool Section.
     * @param {number} index Rang.
     */
    protected remove(pool: PlanPool, index: number): void {
        this.store.flushEdits();
        this.noting.set(new Set<string>());
        this.store.updateDraft((content: BuildingPlanContentDTO): void => removeItem(content, { pool, index }));
    }

    /**
     * Glisser-déposer d'un élément, dans sa section ou vers l'autre.
     * @param {CdkDragDrop<PlanPool>} event Dépôt.
     */
    protected onDrop(event: CdkDragDrop<PlanPool>): void {
        this.move({ pool: event.previousContainer.data, index: event.previousIndex }, { pool: event.container.data, index: event.currentIndex });
    }

    /**
     * Déplace un élément ; les saisies en attente sont appliquées avant (leurs rangs changent) et les champs de note refermés.
     * Une consigne globale qui change de poche refige ses niveaux pour sa nouvelle poche.
     * @param {ItemPosition} from Position actuelle.
     * @param {ItemPosition} to Position voulue.
     */
    private move(from: ItemPosition, to: ItemPosition): void {
        if (from.pool === to.pool && from.index === to.index) {
            return;
        }
        this.store.flushEdits();
        this.noting.set(new Set<string>());
        this.store.updateDraft((content: BuildingPlanContentDTO): void => {
            const item: PlanItemDTO | undefined = content.programs[from.pool][from.index];
            moveItem(content, from, to);
            if (item !== undefined && from.pool !== to.pool && isPoolTask(item)) {
                item.frozen = this.freeze(content, to.pool, item.task, content.programs[to.pool].indexOf(item));
            }
        });
    }
}
