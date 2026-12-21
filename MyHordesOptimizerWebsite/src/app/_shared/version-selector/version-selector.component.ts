import 'moment-timezone/builds/moment-timezone-with-data-10-year-range';

import { ChangeDetectionStrategy, Component, computed, input, InputSignal, model, ModelSignal, Signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';

import { Imports } from '../../_abstract_model/types/_types';
import { HistoryVersion } from './history-version.interface';

const material_modules: Imports = [MatButtonModule, MatIconModule, MatMenuModule, MatTooltipModule];

/** Navigation entre les versions d'un historique : voisine par les chevrons, n'importe laquelle par le menu du libellé. */
@Component({
    selector: 'mho-version-selector',
    templateUrl: './version-selector.component.html',
    styleUrls: ['./version-selector.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...material_modules]
})
export class VersionSelectorComponent {
    /** Versions accessibles, par `id` croissant. */
    public readonly versions: InputSignal<HistoryVersion[]> = input.required<HistoryVersion[]>();
    /** `id` de la version sélectionnée. */
    public readonly value: ModelSignal<number> = model.required<number>();

    private readonly index: Signal<number> = computed((): number =>
        this.versions().findIndex((version: HistoryVersion): boolean => version.id === this.value()));

    protected readonly current: Signal<HistoryVersion | null> = computed((): HistoryVersion | null =>
        this.versions()[this.index()] ?? null);

    protected readonly previous_version: Signal<HistoryVersion | null> = computed((): HistoryVersion | null =>
        this.index() > 0 ? this.versions()[this.index() - 1] : null);

    protected readonly next_version: Signal<HistoryVersion | null> = computed((): HistoryVersion | null =>
        this.index() >= 0 ? this.versions()[this.index() + 1] ?? null : null);

    protected readonly latest_id: Signal<number | null> = computed((): number | null => {
        const all: HistoryVersion[] = this.versions();
        return all.length > 0 ? all[all.length - 1].id : null;
    });

    /**
     * Sélectionne une version.
     * @param {HistoryVersion | null} version Version visée ; nulle = rien.
     */
    protected select(version: HistoryVersion | null): void {
        if (version !== null) {
            this.value.set(version.id);
        }
    }

    /**
     * Libellé d'une version : heure de Paris, puis auteur s'il est connu.
     * @param {HistoryVersion} version Version.
     * @returns {string} Libellé.
     */
    protected label(version: HistoryVersion): string {
        const time: string = version.update_time.clone().tz('Europe/Paris').format('HH:mm');
        return version.user_name === null ? time : `${time} · ${version.user_name}`;
    }
}
