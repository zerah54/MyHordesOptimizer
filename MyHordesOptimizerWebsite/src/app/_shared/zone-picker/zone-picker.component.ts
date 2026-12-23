import { ChangeDetectionStrategy, Component, inject, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatTooltipModule } from '@angular/material/tooltip';

import { UserWishlistZoneDTO } from '../../_abstract_model/dto/user-wishlist-zone.dto';
import { Imports } from '../../_abstract_model/types/_types';
import { isSameZone, WHOLE_ZONE, WishlistZone, zoneLabel } from '../../_abstract_model/types/wishlist-zone';
import { MyZonesStore } from '../../_core/services/my-zones-store.service';
import { MyZonesDialogComponent } from '../my-zones-dialog/my-zones-dialog.component';

const material_modules: Imports = [MatButtonModule, MatDividerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatMenuModule, MatTooltipModule];

/** Zone en PA : deux bornes à saisir (fin vide = sans limite) ou une de mes zones à choisir dans le menu. */
@Component({
    selector: 'mho-zone-picker',
    templateUrl: './zone-picker.component.html',
    styleUrls: ['./zone-picker.component.scss'],
    imports: [...material_modules],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ZonePickerComponent {
    /** Début de la zone. */
    public readonly min: InputSignal<number> = input.required();
    /** Fin de la zone, 0 : sans limite. */
    public readonly max: InputSignal<number> = input.required();
    public readonly zoneChange: OutputEmitterRef<WishlistZone> = output();

    protected readonly store: MyZonesStore = inject(MyZonesStore);
    private readonly dialog: MatDialog = inject(MatDialog);

    public constructor() {
        this.store.load();
    }

    /** Fixe le début ; au-delà de la fin, il l'entraîne avec lui. */
    protected setMin(field: HTMLInputElement): void {
        const min: number = readBound(field);
        this.emit({ min, max: this.max() > 0 ? Math.max(min, this.max()) : 0 });
        field.value = String(min);
    }

    /** Fixe la fin (vide ou 0 : sans limite) ; en deçà du début, elle l'entraîne avec elle. */
    protected setMax(field: HTMLInputElement): void {
        const max: number = readBound(field);
        this.emit({ min: max > 0 ? Math.min(this.min(), max) : this.min(), max });
        field.value = max > 0 ? String(max) : '';
    }

    /** Applique toute la carte. */
    protected pickWhole(): void {
        this.emit(WHOLE_ZONE);
    }

    /** Applique une de mes zones. */
    protected pick(zone: UserWishlistZoneDTO): void {
        this.emit({ min: zone.zoneMin, max: zone.zoneMax });
    }

    /** Bornes d'une de mes zones. */
    protected labelOf(zone: UserWishlistZoneDTO): string {
        return zoneLabel({ min: zone.zoneMin, max: zone.zoneMax });
    }

    /** Ouvre la gestion de mes zones ; le menu suit ses changements. */
    protected openMyZones(): void {
        this.dialog.open<MyZonesDialogComponent>(MyZonesDialogComponent);
    }

    private emit(zone: WishlistZone): void {
        if (isSameZone(zone, { min: this.min(), max: this.max() })) return;
        this.zoneChange.emit({ min: zone.min, max: zone.max });
    }
}

/** Borne saisie : entier positif, 0 si le champ est vide ou invalide. */
function readBound(field: HTMLInputElement): number {
    const value: number = Math.trunc(Number(field.value));
    return Number.isFinite(value) && value > 0 ? value : 0;
}
