import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Signal, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Observable } from 'rxjs';

import { UserWishlistZoneDTO } from '../../_abstract_model/dto/user-wishlist-zone.dto';
import { Imports } from '../../_abstract_model/types/_types';
import { zoneLabel } from '../../_abstract_model/types/wishlist-zone';
import { MyZonesStore } from '../../_core/services/my-zones-store.service';

const material_modules: Imports = [MatButtonModule, MatDialogModule, MatFormFieldModule, MatIconModule, MatInputModule];

/** Mes zones de liste de courses : ajout, modification et suppression, sans quitter la page qui l'ouvre. */
@Component({
    selector: 'mho-my-zones-dialog',
    templateUrl: './my-zones-dialog.component.html',
    styleUrls: ['./my-zones-dialog.component.scss'],
    imports: [FormsModule, ...material_modules],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class MyZonesDialogComponent {
    protected readonly store: MyZonesStore = inject(MyZonesStore);
    /** Zone en cours de modification, null pour un ajout. */
    protected readonly edited_id: WritableSignal<number | null> = signal(null);
    protected readonly name: WritableSignal<string> = signal('');
    protected readonly min: WritableSignal<number | null> = signal(null);
    /** Fin de la zone, vide : sans limite. */
    protected readonly max: WritableSignal<number | null> = signal(null);
    protected readonly saving: WritableSignal<boolean> = signal(false);
    protected readonly can_save: Signal<boolean> = computed((): boolean => {
        const min: number = this.min() ?? 0;
        const max: number = this.max() ?? 0;
        return !this.saving() && this.name().trim() !== '' && Number.isInteger(min) && Number.isInteger(max)
            && min >= 0 && max >= 0 && (max === 0 || min <= max);
    });

    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    public constructor() {
        this.store.load();
    }

    /** Bornes d'une zone. */
    protected labelOf(zone: UserWishlistZoneDTO): string {
        return zoneLabel({ min: zone.zoneMin, max: zone.zoneMax });
    }

    /** Préremplit la saisie avec une zone à modifier. */
    protected edit(zone: UserWishlistZoneDTO): void {
        this.edited_id.set(zone.id);
        this.name.set(zone.name);
        this.min.set(zone.zoneMin);
        this.max.set(zone.zoneMax > 0 ? zone.zoneMax : null);
    }

    /** Vide la saisie et revient à l'ajout. */
    protected reset(): void {
        this.edited_id.set(null);
        this.name.set('');
        this.min.set(null);
        this.max.set(null);
    }

    /** Enregistre la zone saisie ; en cas d'échec, la saisie est conservée. */
    protected save(): void {
        if (!this.can_save()) return;
        const id: number | null = this.edited_id();
        const name: string = this.name().trim();
        const bounds: { min: number; max: number } = { min: this.min() ?? 0, max: this.max() ?? 0 };
        const save$: Observable<UserWishlistZoneDTO> = id === null ? this.store.create(name, bounds) : this.store.update(id, name, bounds);
        this.saving.set(true);
        save$.pipe(takeUntilDestroyed(this.destroy_ref)).subscribe({
            next: (): void => {
                this.saving.set(false);
                this.reset();
            },
            error: (): void => this.saving.set(false)
        });
    }

    /** Supprime une zone ; les lignes de liste qui l'utilisaient gardent leurs bornes. */
    protected remove(zone: UserWishlistZoneDTO): void {
        this.store.remove(zone.id)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((): void => {
                if (this.edited_id() === zone.id) this.reset();
            });
    }
}
