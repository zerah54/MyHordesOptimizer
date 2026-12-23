import { HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import {
    CampingCamperRequestDTO,
    CampingDayDTO,
    CampingNightDTO,
    CampingPlansDTO,
    CampingSettingsDTO,
    CampingSimulationDTO,
    CampingSpotEquipmentRequestDTO,
    CampingSpotRequestDTO,
    CampingSuggestionDTO,
    CampingSuggestionRequestDTO
} from '../../my-town/campings/campings.types';
import { GlobalService } from './_global.service';

/**
 * Scénarios de camping massif d'une ville, un plan par jour. Chaque modification d'un plan renvoie celui du jour et son calcul ;
 * `connection_id` est la connexion au hub de l'appelant, exclue de la diffusion.
 */
@Injectable({ providedIn: 'root' })
export class CampingPlanService extends GlobalService {

    /**
     * Scénarios et plans de la ville, droits de l'utilisateur.
     * @param {number} map_id Ville.
     * @returns {Observable<CampingPlansDTO>} Scénarios, plans et droits.
     */
    public getPlans(map_id: number): Observable<CampingPlansDTO> {
        return this.get<CampingPlansDTO>(this.baseUrl(map_id)).pipe(map(CampingPlanService.body));
    }

    /** Crée un scénario sans nuit, retenu si la ville n'en a pas d'autre. */
    public createSimulation(map_id: number, name: string, connection_id: string | null): Observable<CampingSimulationDTO> {
        return this.post<CampingSimulationDTO>(`${this.baseUrl(map_id)}/simulations`, JSON.stringify({ name }), false, CampingPlanService.connectionHeaders(connection_id));
    }

    public renameSimulation(map_id: number, simulation_id: number, name: string, connection_id: string | null): Observable<CampingSimulationDTO> {
        return this.put<CampingSimulationDTO>(this.simulationUrl(map_id, simulation_id), { name }, undefined, false, null, CampingPlanService.connectionHeaders(connection_id))
            .pipe(map(CampingPlanService.body));
    }

    /** Copie un scénario et ses nuits à partir du jour courant ; la copie n'est pas retenue. */
    public duplicateSimulation(map_id: number, simulation_id: number, name: string, connection_id: string | null): Observable<CampingSimulationDTO> {
        return this.post<CampingSimulationDTO>(`${this.simulationUrl(map_id, simulation_id)}/duplicate`, JSON.stringify({ name }), false,
                                               CampingPlanService.connectionHeaders(connection_id));
    }

    /** Retient un scénario pour la ville, à partir du jour courant. */
    public retainSimulation(map_id: number, simulation_id: number, connection_id: string | null): Observable<CampingSimulationDTO> {
        return this.put<CampingSimulationDTO>(`${this.simulationUrl(map_id, simulation_id)}/retained`, undefined, undefined, false, null,
                                              CampingPlanService.connectionHeaders(connection_id)).pipe(map(CampingPlanService.body));
    }

    /** Supprime un scénario qui n'est pas retenu ; les nuits passées restent. */
    public deleteSimulation(map_id: number, simulation_id: number, connection_id: string | null): Observable<void> {
        return this.delete<void>(this.simulationUrl(map_id, simulation_id), CampingPlanService.connectionHeaders(connection_id)).pipe(map((): void => undefined));
    }

    /**
     * Calcul d'une nuit qui a son plan.
     * @param {number} map_id Ville.
     * @param {number} simulation_id Scénario.
     * @param {number} day Jour.
     * @returns {Observable<CampingNightDTO>} Calcul.
     */
    public getNight(map_id: number, simulation_id: number, day: number): Observable<CampingNightDTO> {
        return this.get<CampingNightDTO>(`${this.dayUrl(map_id, simulation_id, day)}/night`, true).pipe(map(CampingPlanService.body));
    }

    /**
     * Crée le plan d'un jour.
     * @param {number} map_id Ville.
     * @param {number} simulation_id Scénario.
     * @param {number} day Jour du nouveau plan.
     * @param {number | null} source_day Jour du plan à reprendre ; nul = plan vide.
     * @param {string | null} connection_id Connexion au hub.
     * @returns {Observable<CampingDayDTO>} Plan créé et son calcul.
     */
    public createPlan(map_id: number, simulation_id: number, day: number, source_day: number | null, connection_id: string | null): Observable<CampingDayDTO> {
        const query: string = source_day === null ? '' : `?sourceDay=${source_day}`;
        return this.post<CampingDayDTO>(`${this.dayUrl(map_id, simulation_id, day)}${query}`, undefined, false, CampingPlanService.connectionHeaders(connection_id));
    }

    /** Supprime le plan d'un jour. */
    public deletePlan(map_id: number, simulation_id: number, day: number, connection_id: string | null): Observable<void> {
        return this.delete<void>(this.dayUrl(map_id, simulation_id, day), CampingPlanService.connectionHeaders(connection_id)).pipe(map((): void => undefined));
    }

    /** Enregistre les hypothèses de la nuit. */
    public saveSettings(map_id: number, simulation_id: number, day: number, settings: CampingSettingsDTO, connection_id: string | null): Observable<CampingDayDTO> {
        return this.save(`${this.dayUrl(map_id, simulation_id, day)}/settings`, settings, connection_id);
    }

    /** Ajoute (sans `id`) ou modifie un lieu. */
    public saveSpot(map_id: number, simulation_id: number, day: number, spot: CampingSpotRequestDTO, connection_id: string | null): Observable<CampingDayDTO> {
        return this.save(`${this.dayUrl(map_id, simulation_id, day)}/spots`, spot, connection_id);
    }

    /** Supprime un lieu ; ses campeurs ne sont plus placés. */
    public deleteSpot(map_id: number, simulation_id: number, day: number, spot_id: number, connection_id: string | null): Observable<CampingDayDTO> {
        return this.remove(`${this.dayUrl(map_id, simulation_id, day)}/spots/${spot_id}`, connection_id);
    }

    /** Range tous les campeurs d'un lieu, du premier caché au dernier ; 409 si la liste a changé entre-temps. */
    public saveOrder(map_id: number, simulation_id: number, day: number, spot_id: number, user_ids: readonly number[], connection_id: string | null): Observable<CampingDayDTO> {
        return this.save(`${this.dayUrl(map_id, simulation_id, day)}/spots/${spot_id}/order`, { userIds: user_ids }, connection_id);
    }

    /** Place un campeur dans un lieu (il quitte l'ancien) et enregistre ses réglages. */
    public saveCamper(map_id: number, simulation_id: number, day: number, user_id: number, camper: CampingCamperRequestDTO, connection_id: string | null): Observable<CampingDayDTO> {
        return this.save(`${this.dayUrl(map_id, simulation_id, day)}/campers/${user_id}`, camper, connection_id);
    }

    /** Retire un campeur de son lieu. */
    public deleteCamper(map_id: number, simulation_id: number, day: number, user_id: number, connection_id: string | null): Observable<CampingDayDTO> {
        return this.remove(`${this.dayUrl(map_id, simulation_id, day)}/campers/${user_id}`, connection_id);
    }

    /** Équipement proposé pour une nuit (améliorations, objets de défense, tombes, objets de camping) ; rien n'est enregistré. */
    public suggest(map_id: number, simulation_id: number, day: number, request: CampingSuggestionRequestDTO): Observable<CampingSuggestionDTO> {
        return this.post<CampingSuggestionDTO>(`${this.dayUrl(map_id, simulation_id, day)}/suggestion`, JSON.stringify(request));
    }

    /** Enregistre d'un bloc l'équipement de plusieurs lieux ; 409 si le plan n'est plus à la version donnée. */
    public saveEquipment(map_id: number, simulation_id: number, day: number, version: number, spots: readonly CampingSpotEquipmentRequestDTO[],
                         connection_id: string | null): Observable<CampingDayDTO> {
        return this.save(`${this.dayUrl(map_id, simulation_id, day)}/equipment`, { version, spots }, connection_id);
    }

    private save(url: string, body: unknown, connection_id: string | null): Observable<CampingDayDTO> {
        return this.put<CampingDayDTO>(url, body, undefined, false, null, CampingPlanService.connectionHeaders(connection_id)).pipe(map(CampingPlanService.body));
    }

    private remove(url: string, connection_id: string | null): Observable<CampingDayDTO> {
        return this.delete<CampingDayDTO>(url, CampingPlanService.connectionHeaders(connection_id)).pipe(map(CampingPlanService.body));
    }

    private baseUrl(map_id: number): string {
        return `${this.API_URL}/CampingPlans/${map_id}`;
    }

    private simulationUrl(map_id: number, simulation_id: number): string {
        return `${this.baseUrl(map_id)}/simulations/${simulation_id}`;
    }

    private dayUrl(map_id: number, simulation_id: number, day: number): string {
        return `${this.simulationUrl(map_id, simulation_id)}/days/${day}`;
    }

    /**
     * En-tête identifiant la connexion au hub, absent sans connexion.
     * @param {string | null} connection_id Connexion au hub.
     * @returns {Record<string, string>} En-têtes à ajouter.
     */
    private static connectionHeaders(connection_id: string | null): Record<string, string> {
        return connection_id !== null && connection_id !== '' ? { 'Mho-Hub-Connection': connection_id } : {};
    }

    private static body<T>(response: HttpResponse<T>): T {
        return response.body as T;
    }
}
