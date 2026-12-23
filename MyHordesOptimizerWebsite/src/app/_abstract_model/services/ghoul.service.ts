import { HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { GhoulMealKey, GhoulRequestDTO, GhoulSettingsDTO, GhoulTrackingDTO } from '../dto/ghoul.dto';
import { GlobalService } from './_global.service';

/** Suivi déclaratif des goules d'une ville. Chaque écriture renvoie le suivi à jour, saisies des autres citoyens comprises. */
@Injectable({ providedIn: 'root' })
export class GhoulService extends GlobalService {

    public getTracking(map_id: number): Observable<GhoulTrackingDTO> {
        return this.body(this.get<GhoulTrackingDTO>(`${this.API_URL}/Ghouls/${map_id}`));
    }

    public saveSettings(map_id: number, settings: GhoulSettingsDTO): Observable<GhoulTrackingDTO> {
        return this.body(this.put<GhoulTrackingDTO>(`${this.API_URL}/Ghouls/${map_id}/settings`, settings));
    }

    public saveGhoul(map_id: number, user_id: number, request: GhoulRequestDTO): Observable<GhoulTrackingDTO> {
        return this.body(this.put<GhoulTrackingDTO>(`${this.API_URL}/Ghouls/${map_id}/citizens/${user_id}`, request));
    }

    public deleteGhoul(map_id: number, user_id: number): Observable<GhoulTrackingDTO> {
        return this.body(this.delete<GhoulTrackingDTO>(`${this.API_URL}/Ghouls/${map_id}/citizens/${user_id}`));
    }

    /** Remplace les repas d'une goule pour un jour. */
    public saveMeals(map_id: number, user_id: number, day: number, meals: readonly GhoulMealKey[]): Observable<GhoulTrackingDTO> {
        return this.body(this.put<GhoulTrackingDTO>(`${this.API_URL}/Ghouls/${map_id}/citizens/${user_id}/meals/${day}`, { meals }));
    }

    private body(response$: Observable<HttpResponse<GhoulTrackingDTO>>): Observable<GhoulTrackingDTO> {
        return response$.pipe(map((response: HttpResponse<GhoulTrackingDTO>): GhoulTrackingDTO => <GhoulTrackingDTO>response.body));
    }
}
