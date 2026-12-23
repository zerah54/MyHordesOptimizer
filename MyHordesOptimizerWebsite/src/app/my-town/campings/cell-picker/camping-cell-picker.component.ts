import { ChangeDetectionStrategy, Component, computed, input, InputSignal, output, OutputEmitterRef, Signal, signal, WritableSignal } from '@angular/core';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import { Imports } from '../../../_abstract_model/types/_types';
import { CampingCell, cellCoordinates, searchCells } from '../campings-cells.util';

const material_modules: Imports = [MatAutocompleteModule, MatFormFieldModule, MatIconModule, MatInputModule];

/** Résultats proposés au plus. */
const MAX_RESULTS: number = 60;

/** Choix d'une case où camper, par nom de bâtiment ou par coordonnées. */
@Component({
    selector: 'mho-camping-cell-picker',
    templateUrl: './camping-cell-picker.component.html',
    styleUrls: ['./camping-cell-picker.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...material_modules]
})
export class CampingCellPickerComponent {
    /** Cases proposées, dans l'ordre d'affichage. */
    public readonly cells: InputSignal<readonly CampingCell[]> = input.required<readonly CampingCell[]>();
    /** Intitulé du champ. */
    public readonly label: InputSignal<string> = input.required<string>();

    public readonly picked: OutputEmitterRef<CampingCell> = output<CampingCell>();

    protected readonly coordinates: (cell: CampingCell) => string = cellCoordinates;
    protected readonly query: WritableSignal<string> = signal('');
    protected readonly results: Signal<CampingCell[]> = computed((): CampingCell[] => searchCells(this.cells(), this.query(), MAX_RESULTS));

    /**
     * Choisit une case et vide le champ, prêt pour la suivante.
     * @param {CampingCell} cell Case choisie.
     * @param {HTMLInputElement} field Champ de recherche.
     */
    protected pick(cell: CampingCell, field: HTMLInputElement): void {
        field.value = '';
        this.query.set('');
        this.picked.emit(cell);
    }

    /** Texte du champ après un choix : vide, le choix part aussitôt. */
    protected clearDisplay(): string {
        return '';
    }
}
