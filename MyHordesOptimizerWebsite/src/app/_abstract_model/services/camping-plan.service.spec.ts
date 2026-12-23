import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { CampingPlanService } from './camping-plan.service';

describe('CampingPlanService', (): void => {
    let service: CampingPlanService;
    let http_mock: HttpTestingController;
    const base: string = `${environment.api_url}/CampingPlans/42`;
    const night_base: string = `${base}/simulations/1/days`;

    beforeEach((): void => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        service = TestBed.inject(CampingPlanService);
        http_mock = TestBed.inject(HttpTestingController);
    });

    afterEach((): void => http_mock.verify());

    function sent(call: Observable<unknown>, url: string): TestRequest {
        let result: unknown;
        call.subscribe((value: unknown): void => {
            result = value;
        });
        const request: TestRequest = http_mock.expectOne(url);
        const response: object = { plan: {}, night: {} };
        request.flush(response);
        if (request.request.method !== 'DELETE' || url.includes('/spots/') || url.includes('/campers/')) {
            expect(result).toEqual(response);
        }
        return request;
    }

    it('lit les plans et le calcul d’une nuit', (): void => {
        expect(sent(service.getPlans(42), base).request.method).toBe('GET');
        expect(sent(service.getNight(42, 1, 5), `${night_base}/5/night`).request.method).toBe('GET');
    });

    it('crée, copie, renomme, retient et supprime un scénario', (): void => {
        const created: TestRequest = sent(service.createSimulation(42, 'Nord', 'c1'), `${base}/simulations`);
        expect(created.request.method).toBe('POST');
        expect(JSON.parse(created.request.body as string)).toEqual({ name: 'Nord' });
        const copied: TestRequest = sent(service.duplicateSimulation(42, 1, 'Sud', 'c1'), `${base}/simulations/1/duplicate`);
        expect(copied.request.method).toBe('POST');
        expect(JSON.parse(copied.request.body as string)).toEqual({ name: 'Sud' });
        const renamed: TestRequest = sent(service.renameSimulation(42, 1, 'Est', 'c1'), `${base}/simulations/1`);
        expect(renamed.request.method).toBe('PUT');
        expect(renamed.request.body).toEqual({ name: 'Est' });
        expect(sent(service.retainSimulation(42, 1, 'c1'), `${base}/simulations/1/retained`).request.method).toBe('PUT');
        const deleted: TestRequest = sent(service.deleteSimulation(42, 1, 'c1'), `${base}/simulations/1`);
        expect(deleted.request.method).toBe('DELETE');
        expect(deleted.request.headers.get('Mho-Hub-Connection')).toBe('c1');
    });

    it('crée une nuit, vide ou reprise d’un autre jour, et la supprime', (): void => {
        expect(sent(service.createPlan(42, 1, 5, null, 'c1'), `${night_base}/5`).request.method).toBe('POST');
        expect(sent(service.createPlan(42, 1, 5, 4, 'c1'), `${night_base}/5?sourceDay=4`).request.headers.get('Mho-Hub-Connection')).toBe('c1');
        expect(sent(service.deletePlan(42, 1, 5, null), `${night_base}/5`).request.method).toBe('DELETE');
    });

    it('enregistre lieu, ordre et campeur avec la connexion au hub', (): void => {
        const order: TestRequest = sent(service.saveOrder(42, 1, 5, 3, [2, 1], 'c1'), `${night_base}/5/spots/3/order`);
        expect(order.request.method).toBe('PUT');
        expect(order.request.body).toEqual({ userIds: [2, 1] });
        expect(order.request.headers.get('Mho-Hub-Connection')).toBe('c1');

        const camper: TestRequest = sent(service.saveCamper(42, 1, 5, 9, { spotId: 3, rank: null, tomb: true, objects: null, vest: null, instructions: null }, null),
                                         `${night_base}/5/campers/9`);
        expect(camper.request.method).toBe('PUT');
        expect(camper.request.headers.has('Mho-Hub-Connection')).toBe(false);

        expect(sent(service.deleteSpot(42, 1, 5, 3, null), `${night_base}/5/spots/3`).request.method).toBe('DELETE');
        expect(sent(service.deleteCamper(42, 1, 5, 9, null), `${night_base}/5/campers/9`).request.method).toBe('DELETE');
        const equipment: TestRequest = sent(service.saveEquipment(42, 1, 5, 7, [], 'c1'), `${night_base}/5/equipment`);
        expect(equipment.request.method).toBe('PUT');
        expect(equipment.request.body).toEqual({ version: 7, spots: [] });
        expect(sent(service.saveSettings(42, 1, 5, { phare: true, devastated: null, night: true }, null), `${night_base}/5/settings`).request.method).toBe('PUT');
    });

    it('demande une proposition d’équipement', (): void => {
        const request: TestRequest = sent(service.suggest(42, 1, 5, { goal: 'Night', spotId: null, defenseObjects: 4, campItems: 2, campItemsPerCamper: 3, actionPoints: null }),
                                          `${night_base}/5/suggestion`);
        expect(request.request.method).toBe('POST');
        expect(JSON.parse(request.request.body as string)).toEqual({ goal: 'Night', spotId: null, defenseObjects: 4, campItems: 2, campItemsPerCamper: 3, actionPoints: null });
    });
});
