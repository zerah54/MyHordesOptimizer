import { ChangeDetectionStrategy, Component, computed, inject, input, InputSignal, Signal } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

import { HORDES_IMG_REPO } from '../../../_abstract_model/const';
import { Imports } from '../../../_abstract_model/types/_types';
import { CompactToggleComponent } from '../../../_shared/compact-toggle/compact-toggle.component';
import { NightwatchStore } from '../nightwatch.store';
import { StatusOption, statusOptions } from '../nightwatch-status-labels';
import { STRAPPED_SHIELD_KEY } from '../nightwatch-status-chain.util';
import { JobEnum } from '../../../_abstract_model/enum/job.enum';

const material_modules: Imports = [MatButtonToggleModule];
const components: Imports = [CompactToggleComponent];

/** Statuts du chien, exclusifs entre eux. */
const DOG_KEYS: readonly string[] = ['dog', 'dogSteak'];

/** Métier de l'Apprivoiseur (`jobUid`). */
const TAMER_JOB_UID: string = 'tamer';

/** Valeur du choix « Bouclier en main ». */
const SHIELD_HELD: string = 'held';

/** Valeur du choix « Sans chien ». */
const NO_DOG: string = 'none';

/** Statuts prévus d'un veilleur : puces cumulables, et choix exclusif du chien. */
@Component({
    selector: 'mho-nightwatch-statuses',
    templateUrl: './nightwatch-statuses.component.html',
    styleUrls: ['./nightwatch-statuses.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...components, ...material_modules]
})
export class NightwatchStatusesComponent {

    public readonly userId: InputSignal<number> = input.required<number>();
    public readonly disabled: InputSignal<boolean> = input<boolean>(false);

    protected readonly store: NightwatchStore = inject(NightwatchStore);
    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly NO_DOG: string = NO_DOG;
    protected readonly SHIELD_HELD: string = SHIELD_HELD;
    protected readonly STRAPPED_SHIELD_KEY: string = STRAPPED_SHIELD_KEY;
    protected readonly chip_options: readonly StatusOption[] = statusOptions().filter((option: StatusOption): boolean => !DOG_KEYS.includes(option.key));
    protected readonly dog_options: readonly StatusOption[] = statusOptions().filter((option: StatusOption): boolean => DOG_KEYS.includes(option.key));

    /** Statuts effectifs du veilleur au jour affiché (reportés compris). */
    private readonly statuses: Signal<readonly string[]> = computed((): readonly string[] => this.store.watcherStatuses(this.userId()));

    /** Seul l'Apprivoiseur a un chien ; métier inconnu : choix laissé. */
    protected readonly has_dog: Signal<boolean> = computed((): boolean => {
        const job_uid: string | null | undefined = this.store.citizenState(this.userId())?.jobUid;
        return job_uid === null || job_uid === undefined || job_uid === TAMER_JOB_UID;
    });

    /** Seul le Gardien a un bouclier (choix en main / sanglé). */
    protected readonly has_shield: Signal<boolean> = computed((): boolean => this.store.citizenState(this.userId())?.jobUid === JobEnum.GUARDIAN.key);

    /** Bouclier prévu : `held` en main, `strappedShield` sanglé. */
    protected readonly shield: Signal<string> = computed((): string => (this.statuses().includes(STRAPPED_SHIELD_KEY) ? STRAPPED_SHIELD_KEY : SHIELD_HELD));

    /** Chien prévu, `none` sans chien. */
    protected readonly dog: Signal<string> = computed((): string => DOG_KEYS.find((key: string): boolean => this.statuses().includes(key)) ?? NO_DOG);

    /**
     * Statut prévu coché.
     * @param {string} key Clé du statut.
     * @returns {boolean} Vrai s'il est prévu.
     */
    protected hasStatus(key: string): boolean {
        return key === 'ghoul' ? this.store.isGhoul(this.userId()) : this.statuses().includes(key);
    }

    /**
     * Change l'état prévu du bouclier.
     * @param {string} value `held` ou `strappedShield`.
     */
    protected setShield(value: string): void {
        if (value !== this.shield()) {
            this.store.toggleStatus(this.userId(), STRAPPED_SHIELD_KEY);
        }
    }

    /**
     * Change le chien prévu (le store retire l'autre chien).
     * @param {string} value Chien choisi, `none` pour aucun.
     */
    protected setDog(value: string): void {
        const current: string = this.dog();
        if (value === current) {
            return;
        }
        this.store.toggleStatus(this.userId(), value === NO_DOG ? current : value);
    }
}
