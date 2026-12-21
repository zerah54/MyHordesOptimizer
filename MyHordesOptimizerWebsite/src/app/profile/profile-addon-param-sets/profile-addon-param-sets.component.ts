import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectChange, MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { forkJoin, Observable } from 'rxjs';

import { AddonParamSetDTO, ForumStyleSetDTO } from '../../_abstract_model/dto/addon-param-set.dto';
import { AddonParamSetService } from '../../_abstract_model/services/addon-param-set.service';
import { Imports } from '../../_abstract_model/types/_types';
import { ConfirmDialogComponent, ConfirmDialogData } from '../../_shared/confirm-dialog/confirm-dialog.component';

const angular_common: Imports = [DatePipe, NgTemplateOutlet];
const material_modules: Imports = [MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatSelectModule, MatTooltipModule];

/** Longueur maximale d'un nom de set, identique à l'API. */
const MAX_NAME_LENGTH: number = 64;

type SetKind = 'options' | 'styles';

interface NamedSet {
    id: number;
    name: string;
}

function byName(a: NamedSet, b: NamedSet): number {
    return a.name.localeCompare(b.name);
}

/**
 * Gestion des sets de l'addon : renommage, suppression et lien d'un set d'options vers un set de styles forum.
 * Leur contenu se crée et se modifie depuis l'addon, seul à connaître les options et le format des règles.
 */
@Component({
    selector: 'mho-profile-addon-param-sets',
    imports: [...angular_common, ...material_modules],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './profile-addon-param-sets.component.html',
    styleUrl: './profile-addon-param-sets.component.scss'
})
export class ProfileAddonParamSetsComponent implements OnInit {
    protected readonly max_name_length: number = MAX_NAME_LENGTH;
    protected readonly sets: WritableSignal<AddonParamSetDTO[]> = signal<AddonParamSetDTO[]>([]);
    protected readonly style_sets: WritableSignal<ForumStyleSetDTO[]> = signal<ForumStyleSetDTO[]>([]);
    protected readonly loading: WritableSignal<boolean> = signal<boolean>(true);
    /** Set en cours de renommage, `null` sinon. */
    protected readonly renaming: WritableSignal<{ kind: SetKind; id: number } | null> = signal<{ kind: SetKind; id: number } | null>(null);
    protected readonly draft_name: WritableSignal<string> = signal<string>('');
    private readonly service: AddonParamSetService = inject(AddonParamSetService);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);

    public ngOnInit(): void {
        forkJoin({ sets: this.service.getMine(), style_sets: this.service.getMyForumStyleSets() })
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: ({ sets, style_sets }: { sets: AddonParamSetDTO[]; style_sets: ForumStyleSetDTO[] }): void => {
                    this.sets.set(sets);
                    this.style_sets.set(style_sets);
                    this.loading.set(false);
                },
                error: (): void => this.loading.set(false)
            });
    }

    /** Nombre d'options activées par le set. */
    protected activeCount(set: AddonParamSetDTO): number {
        return Object.values(set.parameters).filter((value: boolean): boolean => value).length;
    }

    protected isRenaming(kind: SetKind, set: NamedSet): boolean {
        const renaming: { kind: SetKind; id: number } | null = this.renaming();
        return renaming?.kind === kind && renaming.id === set.id;
    }

    protected startRename(kind: SetKind, set: NamedSet): void {
        this.draft_name.set(set.name);
        this.renaming.set({ kind, id: set.id });
    }

    protected cancelRename(): void {
        this.renaming.set(null);
    }

    protected onName(event: Event): void {
        this.draft_name.set((event.target as HTMLInputElement).value);
    }

    protected submitRename(kind: SetKind, set: AddonParamSetDTO | ForumStyleSetDTO): void {
        const name: string = this.draft_name().trim();
        if (name.length === 0 || name === set.name) {
            this.renaming.set(null);
            return;
        }
        if (kind === 'options') {
            this.saveSet({ ...set as AddonParamSetDTO, name }, (): void => this.renaming.set(null));
        } else {
            this.service.updateForumStyleSet({ ...set as ForumStyleSetDTO, name })
                .pipe(takeUntilDestroyed(this.destroy_ref))
                .subscribe({
                    next: (updated: ForumStyleSetDTO): void => {
                        this.style_sets.update((sets: ForumStyleSetDTO[]): ForumStyleSetDTO[] => sets
                            .map((current: ForumStyleSetDTO): ForumStyleSetDTO => current.id === updated.id ? updated : current)
                            .sort(byName));
                        this.renaming.set(null);
                    },
                    error: (): void => undefined
                });
        }
    }

    /** Lie le set d'options à un set de styles forum, ou retire le lien. */
    protected link(set: AddonParamSetDTO, event: MatSelectChange): void {
        this.saveSet({ ...set, forumStyleSetId: event.value as number | null });
    }

    protected remove(kind: SetKind, set: NamedSet): void {
        this.dialog
            .open<ConfirmDialogComponent, ConfirmDialogData>(ConfirmDialogComponent, {
                data: {
                    title: $localize`Confirmer`,
                    text: kind === 'options'
                        ? $localize`Êtes-vous sûr de vouloir supprimer ce set d'options ?`
                        : $localize`Êtes-vous sûr de vouloir supprimer ce set de styles ? Les sets d'options qui l'utilisent n'appliqueront plus de styles.`
                }
            })
            .afterClosed()
            .subscribe((confirm: boolean | undefined): void => {
                if (!confirm) return;
                const request: Observable<void> = kind === 'options' ? this.service.remove(set.id) : this.service.removeForumStyleSet(set.id);
                request.pipe(takeUntilDestroyed(this.destroy_ref)).subscribe({
                    next: (): void => {
                        if (kind === 'options') {
                            this.sets.update((sets: AddonParamSetDTO[]): AddonParamSetDTO[] => sets.filter((current: AddonParamSetDTO): boolean => current.id !== set.id));
                        } else {
                            this.style_sets.update((sets: ForumStyleSetDTO[]): ForumStyleSetDTO[] => sets.filter((current: ForumStyleSetDTO): boolean => current.id !== set.id));
                            // L'API retire le lien des sets d'options : même effet en local
                            this.sets.update((sets: AddonParamSetDTO[]): AddonParamSetDTO[] => sets
                                .map((current: AddonParamSetDTO): AddonParamSetDTO => current.forumStyleSetId === set.id ? { ...current, forumStyleSetId: null } : current));
                        }
                        if (this.isRenaming(kind, set)) this.renaming.set(null);
                    },
                    error: (): void => undefined
                });
            });
    }

    private saveSet(set: AddonParamSetDTO, done?: () => void): void {
        this.service.update(set)
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe({
                next: (updated: AddonParamSetDTO): void => {
                    this.sets.update((sets: AddonParamSetDTO[]): AddonParamSetDTO[] => sets
                        .map((current: AddonParamSetDTO): AddonParamSetDTO => current.id === updated.id ? updated : current)
                        .sort(byName));
                    done?.();
                },
                error: (): void => undefined
            });
    }
}
