import { CommonModule } from '@angular/common';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    InputSignal,
    OnInit,
    Signal,
    signal,
    viewChild,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSort, MatSortModule, Sort, SortDirection } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Router } from '@angular/router';
import { catchError, debounceTime, EMPTY, finalize, forkJoin, of } from 'rxjs';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { NoteDTO } from '../../_abstract_model/dto/note.dto';
import { SeasonPhaseDTO } from '../../_abstract_model/dto/season-phase.dto';
import { TownListQuery } from '../../_abstract_model/dto/town-list-page.dto';
import { AdminService } from '../../_abstract_model/services/admin.service';
import { NoteService } from '../../_abstract_model/services/note.service';
import { TownService } from '../../_abstract_model/services/town.service';
import { Dictionary, Imports, TownState, TownTypeId } from '../../_abstract_model/types/_types';
import { TownListItem, TownListPageResult, TownPublicCitizen } from '../../_abstract_model/types/town-list-item.model';
import { MiddleClickLinkDirective, RouteCommands } from '../../_core/directives/middle-click-link.directive';
import { TypedCellDefDirective } from '../../_core/directives/typed-cell-def.directive';
import { getTown, getUserId } from '../../_core/utilities/localstorage.util';
import { DeferredCellComponent } from '../../_shared/deferred-cell/deferred-cell.component';
import { NoteDialogComponent, NoteDialogData } from '../../_shared/note-dialog/note-dialog.component';
import { NoteIconComponent } from '../../_shared/note-icon/note-icon.component';
import { PageTitleComponent } from '../../_shared/page-title/page-title.component';

const angular_common: Imports = [CommonModule, ReactiveFormsModule];
const components: Imports = [DeferredCellComponent, NoteIconComponent, PageTitleComponent];
const directives: Imports = [MiddleClickLinkDirective, TypedCellDefDirective];
const pipes: Imports = [];
const material_modules: Imports = [
    MatTableModule, MatSortModule, MatIconModule, MatButtonModule, MatProgressSpinnerModule,
    MatTooltipModule, MatCardModule, MatFormFieldModule, MatPaginatorModule,
    MatSelectModule, MatInputModule, MatCheckboxModule, MatDialogModule
];

@Component({
    selector: 'mho-town-list',
    imports: [...angular_common, ...components, ...directives, ...material_modules, ...pipes],
    changeDetection: ChangeDetectionStrategy.OnPush,
    templateUrl: './town-list.component.html',
    styleUrl: './town-list.component.scss',
})
export class TownListComponent implements OnInit, AfterViewInit {
    public readonly isAdmin: InputSignal<boolean> = input<boolean>(false);
    // Quand défini, restreint la liste aux villes de ce joueur (utilisé par la page profil).
    public readonly playerId: InputSignal<number | undefined> = input<number | undefined>(undefined);
    // Jeton de rechargement externe : incrémenté par le parent (import du profil) pour forcer un
    // reload sans changer les filtres. Sa valeur importe peu, seule sa variation déclenche le reload.
    public readonly reloadToken: InputSignal<number> = input<number>(0);
    // Consultation du profil d'un AUTRE joueur : deux notes distinctes ont un sens (la nôtre sur la
    // ville, et la nôtre sur ce citoyen précis). Sur notre propre profil ou l'Annuaire général, seule
    // la note de ville existe.
    protected readonly isOtherProfile: Signal<boolean> = computed(() => {
        const id: number | undefined = this.playerId();
        return id !== undefined && id !== this.myUserId;
    });
    protected readonly displayedColumns: Signal<string[]> = computed(() => {
        const noteCols: string[] = this.isOtherProfile() ? ['noteTown', 'noteCitizen'] : ['noteTown'];
        const cols: string[] = ['id', 'language', 'name', 'size', 'type', 'score', 'citizens', 'state', ...noteCols];
        return this.isAdmin() ? ['select', ...cols, 'actions'] : cols;
    });
    protected readonly towns: WritableSignal<TownListItem[]> = signal<TownListItem[]>([]);
    protected readonly townNotes: WritableSignal<Dictionary<NoteDTO>> = signal({});
    // Notes-citoyen de l'appelant sur le joueur consulté, seulement peuplées quand isOtherProfile().
    protected readonly citizenNotes: WritableSignal<Dictionary<NoteDTO>> = signal({});
    protected readonly totalCount: WritableSignal<number> = signal(0);
    protected readonly pageIndex: WritableSignal<number> = signal(0);
    protected readonly pageSize: WritableSignal<number> = signal(50);
    protected readonly pageSizeOptions: number[] = [25, 50, 100, 200];
    protected readonly loading: WritableSignal<boolean> = signal(false);
    protected readonly seasonPhases: WritableSignal<SeasonPhaseDTO[]> = signal<SeasonPhaseDTO[]>([]);
    // Options de filtres fournies par le backend sur toute la combinaison (pas seulement la page courante)
    protected readonly availableTypes: WritableSignal<TownTypeId[]> = signal<TownTypeId[]>([]);
    protected readonly availableLanguages: WritableSignal<string[]> = signal<string[]>([]);
    // Filtre combiné saison/phase, hors tableau : pilote la récupération des données côté serveur
    protected readonly seasonPhaseControl: FormControl<SeasonPhaseDTO | null> = new FormControl<SeasonPhaseDTO | null>(null);
    protected readonly importingIds: WritableSignal<Set<number>> = signal(new Set<number>());
    protected readonly importResults: WritableSignal<Record<number, 'success' | 'error' | null>> = signal({});
    protected readonly deletingIds: WritableSignal<Set<number>> = signal(new Set<number>());
    protected readonly selectedIds: WritableSignal<Set<number>> = signal(new Set<number>());
    protected readonly bulkDeleting: WritableSignal<boolean> = signal(false);
    // La sélection « tout » ne porte que sur la page courante (pagination serveur)
    protected readonly allSelected: Signal<boolean> = computed(() => {
        const visible: TownListItem[] = this.towns();
        return visible.length > 0 && visible.every((t: TownListItem) => this.selectedIds().has(t.id));
    });
    protected readonly someSelected: Signal<boolean> = computed(() =>
        this.towns().some((t: TownListItem) => this.selectedIds().has(t.id)) && !this.allSelected()
    );
    protected readonly filtersForm: FormGroup = new FormGroup({
        name: new FormControl<string>(''),
        id: new FormControl<string>(''),
        type: new FormControl<TownTypeId[]>([]),
        language: new FormControl<string[]>([]),
        state: new FormControl<TownState[]>([]),
    });
    protected readonly townStates: TownState[] = ['NORMAL', 'CHAOS', 'DEVASTED', 'FINISHED'];
    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly typeImgMap: Record<string, string> = {
        RNE: 'building/small_falsecity.gif',
        PANDE: 'icons/small_arma.gif',
        CUSTOM: 'item/item_chair.gif',
        RE: 'icons/item_map.gif',
    };
    protected readonly stateImgMap: Record<string, string> = {
        NORMAL: 'icons/home.gif',
        CHAOS: 'professions/death.gif',
        DEVASTED: 'item/item_out_def_broken.gif',
        FINISHED: 'item/item_lock.gif',
    };
    protected readonly stateLabelMap: Record<string, string> = {
        NORMAL: 'Normal',
        CHAOS: 'Chaos',
        DEVASTED: 'Dévasté',
        FINISHED: 'Terminée',
    };
    private readonly townService: TownService = inject(TownService);
    private readonly adminService: AdminService = inject(AdminService);
    private readonly noteService: NoteService = inject(NoteService);
    private readonly dialog: MatDialog = inject(MatDialog);
    private readonly router: Router = inject(Router);
    private readonly destroy_ref: DestroyRef = inject(DestroyRef);
    private readonly matSort: Signal<MatSort> = viewChild.required(MatSort);
    private readonly sortState: WritableSignal<{ active: string; direction: SortDirection }> =
        signal({ active: 'id', direction: 'desc' as SortDirection });
    private readonly nameFilter: WritableSignal<string> = signal('');
    private readonly idFilter: WritableSignal<string> = signal('');
    private readonly typeFilter: WritableSignal<TownTypeId[]> = signal([]);
    private readonly languageFilter: WritableSignal<string[]> = signal([]);
    private readonly stateFilter: WritableSignal<TownState[]> = signal([]);
    private readonly myUserId: number | null = getUserId();
    private readonly languageFlagMap: Record<string, string> = {
        fr: '🇫🇷',
        en: '🇬🇧',
        de: '🇩🇪',
        es: '🇪🇸',
        multi: '🌍',
    };

    public constructor() {
        // Rechargement forcé par le parent (import du profil). La valeur initiale (0) est ignorée :
        // le chargement initial est fait par ngOnInit une fois les combinaisons saison/phase récupérées.
        let previousToken: number = this.reloadToken();
        effect(() => {
            const token: number = this.reloadToken();
            if (token === previousToken) {
                return;
            }
            previousToken = token;
            this.resetAndReload();
        });
    }

    public ngOnInit(): void {
        this.townService.getSeasonPhases()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((seasonPhases: SeasonPhaseDTO[]) => {
                this.seasonPhases.set(seasonPhases);
                const defaultCombo: SeasonPhaseDTO | null = seasonPhases.length > 0 ? seasonPhases[0] : null;
                this.seasonPhaseControl.setValue(defaultCombo, { emitEvent: false });
                this.reload();
            });

        // Changement de combinaison : on repart page 1
        this.seasonPhaseControl.valueChanges
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe(() => this.resetAndReload());

        this.filtersForm.controls['name'].valueChanges
            .pipe(debounceTime(300), takeUntilDestroyed(this.destroy_ref))
            .subscribe((v: string | null) => { this.nameFilter.set(v ?? ''); this.resetAndReload(); });

        this.filtersForm.controls['id'].valueChanges
            .pipe(debounceTime(300), takeUntilDestroyed(this.destroy_ref))
            .subscribe((v: string | null) => { this.idFilter.set(v ?? ''); this.resetAndReload(); });

        this.filtersForm.controls['type'].valueChanges
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((v: TownTypeId[] | null) => { this.typeFilter.set(v ?? []); this.resetAndReload(); });

        this.filtersForm.controls['language'].valueChanges
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((v: string[] | null) => { this.languageFilter.set(v ?? []); this.resetAndReload(); });

        this.filtersForm.controls['state'].valueChanges
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((v: TownState[] | null) => { this.stateFilter.set(v ?? []); this.resetAndReload(); });

        // Note de ville : toujours la nôtre sur la ville (Annuaire, notre profil ou celui d'autrui).
        // Note de citoyen : seulement en consultant le profil d'un AUTRE joueur (isOtherProfile).
        this.noteService.getMyTownNotes()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((notes: Dictionary<NoteDTO>) => this.townNotes.set(notes));

        if (this.isOtherProfile()) {
            this.noteService.getMyCitizenNotesForUser(this.playerId()!)
                .pipe(takeUntilDestroyed(this.destroy_ref))
                .subscribe((notes: Dictionary<NoteDTO>) => this.citizenNotes.set(notes));
        }
    }

    public ngAfterViewInit(): void {
        this.matSort().sortChange
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((change: Sort) => {
                this.sortState.set({ active: change.active, direction: change.direction });
                this.resetAndReload();
            });
    }

    protected onPageChange(event: PageEvent): void {
        this.pageIndex.set(event.pageIndex);
        this.pageSize.set(event.pageSize);
        this.reload();
    }

    protected toggleSelection(id: number): void {
        this.selectedIds.update((s: Set<number>) => {
            const next: Set<number> = new Set(s);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    }

    protected toggleAll(): void {
        if (this.allSelected()) {
            this.selectedIds.set(new Set());
        } else {
            this.selectedIds.set(new Set(this.towns().map((t: TownListItem) => t.id)));
        }
    }

    protected bulkDelete(): void {
        const ids: number[] = [...this.selectedIds()];
        if (ids.length === 0) return;
        this.bulkDeleting.set(true);
        forkJoin(ids.map((id: number) => this.adminService.deleteTown(id).pipe(catchError(() => of(null)))))
            .pipe(
                finalize(() => this.bulkDeleting.set(false)),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe(() => {
                this.selectedIds.set(new Set());
                this.reload();
            });
    }

    protected deleteTown(townId: number): void {
        this.deletingIds.update((s: Set<number>) => new Set([...s, townId]));
        this.adminService.deleteTown(townId)
            .pipe(
                finalize(() => this.deletingIds.update((s: Set<number>) => {
                    const next: Set<number> = new Set(s);
                    next.delete(townId);
                    return next;
                })),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe(() => this.reload());
    }

    protected importTown(townId: number): void {
        this.importingIds.update((s: Set<number>) => new Set([...s, townId]));
        this.importResults.update((r: Record<number, 'success' | 'error' | null>) => ({ ...r, [townId]: null }));
        this.adminService.importTown(townId)
            .pipe(
                // On retire l'id de importingIds dans les handlers next/error (qui s'exécutent de façon
                // certaine à la fin de la requête) plutôt que via finalize : en pratique, le nettoyage
                // par finalize ne se reflétait pas dans le rendu du mat-table (spinner du bouton bloqué
                // malgré la réponse 200 et l'affichage du check).
                catchError(() => {
                    this.stopImporting(townId);
                    this.importResults.update((r: Record<number, 'success' | 'error' | null>) => ({ ...r, [townId]: 'error' }));
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe(() => {
                this.stopImporting(townId);
                this.importResults.update((r: Record<number, 'success' | 'error' | null>) => ({ ...r, [townId]: 'success' }));
                this.reload();
            });
    }

    /** Ouvre l'édition de la note-ville de l'appelant sur cette ville, puis la persiste si modifiée. */
    protected openTownNote(mapId: number): void {
        const data: NoteDialogData = { initialContent: this.townNotes()[mapId]?.note ?? null };
        this.dialog.open(NoteDialogComponent, { data })
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((content: string | undefined) => {
                if (content === undefined) return;
                this.noteService.saveTownNote(mapId, content)
                    .pipe(takeUntilDestroyed(this.destroy_ref))
                    .subscribe(() => this.townNotes.update((notes: Dictionary<NoteDTO>) => ({ ...notes, [mapId]: { note: content } })));
            });
    }

    /** Ouvre l'édition de la note-citoyen de l'appelant sur le joueur consulté, pour cette ville. */
    protected openCitizenNote(mapId: number): void {
        const playerId: number | undefined = this.playerId();
        if (playerId === undefined) return;
        const data: NoteDialogData = { initialContent: this.citizenNotes()[mapId]?.note ?? null };
        this.dialog.open(NoteDialogComponent, { data })
            .afterClosed()
            .pipe(takeUntilDestroyed(this.destroy_ref))
            .subscribe((content: string | undefined) => {
                if (content === undefined) return;
                this.noteService.saveCitizenNote(playerId, mapId, content)
                    .pipe(takeUntilDestroyed(this.destroy_ref))
                    .subscribe(() => this.citizenNotes.update((notes: Dictionary<NoteDTO>) => ({ ...notes, [mapId]: { note: content } })));
            });
    }

    /** Note ville/citoyen : n'ont de sens que sur une ville où l'appelant a lui-même été citoyen. */
    protected hasParticipated(row: TownListItem): boolean {
        return row.citizens.some((c: TownPublicCitizen) => c.id === this.myUserId);
    }

    protected getCitizensTooltip(citizens: TownPublicCitizen[]): string {
        const alive: string[] = citizens.filter((c: TownPublicCitizen) => c.deathTypeId === null).map((c: TownPublicCitizen) => c.name ?? '?');
        const dead: string[] = citizens.filter((c: TownPublicCitizen) => c.deathTypeId !== null).map((c: TownPublicCitizen) => c.name ?? '?');
        const parts: string[] = [];
        if (alive.length > 0) parts.push('Vivants :\n' + alive.join('\n'));
        if (dead.length > 0) parts.push('Morts :\n' + dead.join('\n'));
        return parts.join('\n\n') || '—';
    }

    protected getTownState(town: TownListItem): TownState {
        // Ville terminée : le chaos/dévastation figé au dernier passage n'est plus significatif,
        // on n'affiche que le cadenas
        if (town.isFinished) return 'FINISHED';
        if (town.isDevasted) return 'DEVASTED';
        if (town.isChaos) return 'CHAOS';
        return 'NORMAL';
    }

    /** Libellé d'une combinaison saison/phase : « SX-phase » (phase en minuscules), « SX » seul si native. */
    protected getComboLabel(combo: SeasonPhaseDTO): string {
        const season: string = 'S' + combo.season;
        return combo.phase && combo.phase !== 'NATIVE'
            ? season + '-' + combo.phase.toLowerCase()
            : season;
    }

    /** Comparateur pour le mat-select : les combos sont réidentifiés par saison + phase. */
    protected compareCombo(a: SeasonPhaseDTO | null, b: SeasonPhaseDTO | null): boolean {
        return a?.season === b?.season && a?.phase === b?.phase;
    }

    protected getLanguageFlag(lang: string | null): string {
        return lang ? (this.languageFlagMap[lang] ?? lang) : '—';
    }

    protected trackById(_index: number, town: TownListItem): number {
        return town.id;
    }

    /** Une ligne n'est ouvrable en observateur que si la ville a un mapId (identifiant public MyHordes). */
    protected isRowClickable(town: TownListItem): boolean {
        return town.mapId !== null;
    }

    /**
     * Route d'ouverture de la ville, partagée par le clic simple et le clic molette (nouvel onglet) :
     * sa propre ville courante en mode normal, toute autre ville en mode observateur.
     * `null` si la ville n'est pas ouvrable (pas de mapId).
     */
    protected getRowCommands(town: TownListItem): RouteCommands | null {
        if (town.mapId === null) {
            return null;
        }
        const currentTownId: number | undefined = getTown()?.town_id;
        return town.mapId === currentTownId ? ['/my-town'] : ['/town', town.mapId, 'citizens', 'list'];
    }

    /** Ouvre la ville (voir `getRowCommands`). */
    protected onRowClick(town: TownListItem): void {
        const commands: RouteCommands | null = this.getRowCommands(town);
        if (commands !== null) {
            this.router.navigate(commands);
        }
    }

    /** Retire la ville de l'ensemble des imports en cours (masque le spinner du bouton). */
    private stopImporting(townId: number): void {
        this.importingIds.update((s: Set<number>) => {
            const next: Set<number> = new Set(s);
            next.delete(townId);
            return next;
        });
    }

    /** Repart page 1 puis recharge (changement de filtre/tri/combinaison). */
    private resetAndReload(): void {
        this.pageIndex.set(0);
        this.reload();
    }

    /** Recharge la page courante depuis le serveur avec l'ensemble filtres/tri/pagination. */
    private reload(): void {
        const combo: SeasonPhaseDTO | null = this.seasonPhaseControl.value;
        const sort: { active: string; direction: SortDirection } = this.sortState();
        const query: TownListQuery = {
            season: combo?.season,
            phase: combo?.phase,
            playerId: this.playerId(),
            page: this.pageIndex() + 1,
            pageSize: this.pageSize(),
            sortColumn: sort.active || undefined,
            sortDirection: sort.direction || undefined,
            name: this.nameFilter() || undefined,
            id: this.idFilter() || undefined,
            types: this.typeFilter().length > 0 ? this.typeFilter() : undefined,
            languages: this.languageFilter().length > 0 ? this.languageFilter() : undefined,
            states: this.stateFilter().length > 0 ? this.stateFilter() : undefined,
        };
        this.loading.set(true);
        this.townService.getTownsPaged(query)
            .pipe(
                catchError(() => {
                    this.loading.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroy_ref)
            )
            .subscribe((result: TownListPageResult) => {
                this.towns.set(result.items);
                this.totalCount.set(result.totalCount);
                this.availableTypes.set(result.availableTypes);
                this.availableLanguages.set(result.availableLanguages);
                this.loading.set(false);
            });
    }
}
