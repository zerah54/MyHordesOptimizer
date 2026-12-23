import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';

import { getOwnTown } from '../../_core/utilities/localstorage.util';
import { CampingDayDTO, CampingDeletedDayDTO } from '../../my-town/campings/campings.types';
import { RealtimeGlobalService } from './_realtime-global.service';

/**
 * Hub temps réel des plans de camping. À injecter uniquement depuis le composant de page (via son store) : un service racine
 * qui l'injecterait ouvrirait le hub sur toutes les pages.
 */
@Injectable({
    providedIn: 'root'
})
export class RealtimeCampingPlansService extends RealtimeGlobalService {

    /** Plan d'un jour enregistré par un autre client, avec son calcul. */
    private readonly day_saved_subject: Subject<CampingDayDTO> = new Subject<CampingDayDTO>();
    public readonly day_saved$: Observable<CampingDayDTO> = this.day_saved_subject.asObservable();

    /** Plan d'un jour supprimé par un autre client. */
    private readonly day_deleted_subject: Subject<CampingDeletedDayDTO> = new Subject<CampingDeletedDayDTO>();
    public readonly day_deleted$: Observable<CampingDeletedDayDTO> = this.day_deleted_subject.asObservable();

    /** Scénario créé, renommé, retenu ou supprimé par un autre client : les plans sont à relire. */
    private readonly simulations_changed_subject: Subject<void> = new Subject<void>();
    public readonly simulations_changed$: Observable<void> = this.simulations_changed_subject.asObservable();

    /** Connexion rétablie : des événements ont pu se perdre, les plans sont à relire. */
    private readonly reconnected_subject: Subject<void> = new Subject<void>();
    public readonly reconnected$: Observable<void> = this.reconnected_subject.asObservable();

    /** Ville du jeton avec lequel la connexion a été ouverte : le hub en tire le groupe. */
    private connected_town_id: number | null = getOwnTown()?.town_id ?? null;

    public constructor() {
        super();

        this.defineConnexion('camping-plans').then((): void => {

            this.hubConnection.on('DaySaved', (day: CampingDayDTO): void => {
                this.day_saved_subject.next(day);
            });

            this.hubConnection.on('DayDeleted', (day: CampingDeletedDayDTO): void => {
                this.day_deleted_subject.next(day);
            });

            this.hubConnection.on('SimulationsChanged', (): void => {
                this.simulations_changed_subject.next();
            });

            this.hubConnection.onreconnected((): void => {
                this.reconnected_subject.next();
            });

            // Reconnexion automatique abandonnée (ou ville changée) : relance sans fin, en espaçant les essais.
            this.hubConnection.onclose((): void => {
                void this.ensureConnected().then((): void => this.reconnected_subject.next());
            });
        });
    }

    /** Identifiant de la connexion au hub, `null` hors connexion. */
    public connectionId(): string | null {
        return this.hubConnection?.connectionId ?? null;
    }

    /** Attend la connexion, rouverte avec le jeton courant si la ville du joueur a changé depuis son ouverture. */
    public async ensureTown(): Promise<void> {
        const town_id: number | null = getOwnTown()?.town_id ?? null;
        if (town_id !== this.connected_town_id) {
            this.connected_town_id = town_id;
            await this.hubConnection.stop();
        }
        await this.ensureConnected();
    }
}
