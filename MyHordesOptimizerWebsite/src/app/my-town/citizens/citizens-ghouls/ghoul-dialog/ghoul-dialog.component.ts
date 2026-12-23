import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { GhoulRequestDTO } from '../../../../_abstract_model/dto/ghoul.dto';
import { Imports } from '../../../../_abstract_model/types/_types';
import { Citizen } from '../../../../_abstract_model/types/citizen.class';
import { SelectComponent } from '../../../../_shared/select/select.component';

const angular_common: Imports = [ReactiveFormsModule];
const components: Imports = [SelectComponent];
const material_modules: Imports = [MatButtonModule, MatDialogModule, MatFormFieldModule, MatInputModule];

export interface GhoulDialogData {
    /** Citoyens proposés ; un seul quand on modifie une goule déjà déclarée. */
    citizens: Citizen[];
    /** Suivi à modifier ; nul = nouvelle goule. */
    ghoul: GhoulRequestDTO | null;
    today: number;
}

export interface GhoulDialogResult {
    user_id: number;
    request: GhoulRequestDTO;
}

interface GhoulForm {
    citizen: FormControl<Citizen | null>;
    start_day: FormControl<number | null>;
    end_day: FormControl<number | null>;
}

/**
 * Le dernier jour suivi ne précède pas la goulification.
 * @param {AbstractControl} control Formulaire.
 * @returns {ValidationErrors | null} Erreur `end_before_start`.
 */
function endAfterStart(control: AbstractControl): ValidationErrors | null {
    const start_day: number | null = control.get('start_day')?.value ?? null;
    const end_day: number | null = control.get('end_day')?.value ?? null;
    return start_day !== null && end_day !== null && end_day < start_day ? { end_before_start: true } : null;
}

/** Déclaration d'une goule, ou modification de ses jours de suivi. */
@Component({
    selector: 'mho-ghoul-dialog',
    templateUrl: './ghoul-dialog.component.html',
    styleUrls: ['./ghoul-dialog.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules]
})
export class GhoulDialogComponent {
    protected readonly data: GhoulDialogData = inject<GhoulDialogData>(MAT_DIALOG_DATA);

    protected readonly form: FormGroup<GhoulForm> = new FormGroup<GhoulForm>({
        citizen: new FormControl<Citizen | null>(this.data.ghoul === null ? null : this.data.citizens[0], Validators.required),
        start_day: new FormControl<number | null>(this.data.ghoul?.startDay ?? this.data.today, [Validators.required, Validators.min(1), Validators.max(365)]),
        end_day: new FormControl<number | null>(this.data.ghoul?.endDay ?? null, [Validators.min(1), Validators.max(365)])
    }, endAfterStart);

    private readonly dialog_ref: MatDialogRef<GhoulDialogComponent, GhoulDialogResult> = inject<MatDialogRef<GhoulDialogComponent, GhoulDialogResult>>(MatDialogRef);

    protected save(): void {
        const { citizen, start_day, end_day }: Partial<{
            citizen: Citizen | null; start_day: number | null; end_day: number | null;
        }> = this.form.value;
        if (this.form.invalid || !citizen || typeof start_day !== 'number') {
            return;
        }
        this.dialog_ref.close({
            user_id: citizen.id,
            request: { startDay: Math.trunc(start_day), endDay: typeof end_day === 'number' ? Math.trunc(end_day) : null }
        });
    }
}
