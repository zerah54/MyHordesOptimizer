import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    effect,
    input,
    InputSignal,
    output,
    OutputEmitterRef,
    Signal,
    signal,
    viewChild,
    WritableSignal
} from '@angular/core';
import { MatMenuModule, MatMenuTrigger } from '@angular/material/menu';

import { MapRoutePoint } from '../../../../_abstract_model/types/map-route.class';

/** Zone d'âmes retirable depuis la case : sa case marquée et son libellé. */
export interface RemovableSoulZone {
    readonly point: MapRoutePoint;
    readonly label: string;
}

/** Menu à ouvrir : position du curseur (client) et entrées applicables à la case. */
export interface MapCellMenuRequest {
    readonly client_x: number;
    readonly client_y: number;
    readonly can_add: boolean;
    readonly removable: readonly RemovableSoulZone[];
    readonly can_cut: boolean;
    /** Ville en chaos / dévastée : placer l'utilisateur sur cette case. */
    readonly can_place_me: boolean;
    /** Ville en chaos / dévastée, case de l'utilisateur : rendre sa position inconnue. */
    readonly can_remove_me: boolean;
}

@Component({
    selector: 'mho-map-cell-menu',
    templateUrl: './map-cell-menu.component.html',
    styleUrls: ['./map-cell-menu.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatMenuModule]
})
export class MapCellMenuComponent {

    /** Menu demandé ; `null` : fermé. */
    public request: InputSignal<MapCellMenuRequest | null> = input<MapCellMenuRequest | null>(null);

    public soulZoneAdded: OutputEmitterRef<void> = output();
    /** Case marquée de la zone à retirer. */
    public soulZoneRemoved: OutputEmitterRef<MapRoutePoint> = output();
    public routeCut: OutputEmitterRef<void> = output();
    public myPositionSet: OutputEmitterRef<void> = output();
    public myPositionCleared: OutputEmitterRef<void> = output();
    public closed: OutputEmitterRef<void> = output();

    private readonly trigger: Signal<MatMenuTrigger | undefined> = viewChild<MatMenuTrigger>('anchor');

    /** Dernière demande non nulle : le panneau garde son contenu pendant l'animation de fermeture. */
    protected readonly shown: WritableSignal<MapCellMenuRequest | null> = signal(null);

    public constructor() {
        effect((): void => {
            const req: MapCellMenuRequest | null = this.request();
            if (req !== null) this.shown.set(req);
        });
        // Après le rendu : le déclencheur doit déjà être à la position du curseur.
        afterRenderEffect((): void => {
            if (this.request() !== null) {
                this.trigger()?.openMenu();
            }
        });
    }

}
