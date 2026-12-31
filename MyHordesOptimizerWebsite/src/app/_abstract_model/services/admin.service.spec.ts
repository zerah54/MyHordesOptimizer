import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AdminService } from './admin.service';

describe('AdminService.checkIsAdmin', (): void => {
    let http: HttpTestingController;

    /** Prépare le service pour la plateforme donnée. */
    function setup(platform: 'browser' | 'server'): AdminService {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: platform }]
        });
        http = TestBed.inject(HttpTestingController);
        return TestBed.inject(AdminService);
    }

    afterEach((): void => http.verify());

    it('n\'appelle pas l\'API pendant le prérendu', (): void => {
        const results: boolean[] = [];

        setup('server').checkIsAdmin().subscribe((is_admin: boolean): number => results.push(is_admin));

        expect(results).toEqual([false]);
    });

    it('interroge l\'API dans le navigateur', (): void => {
        const service: AdminService = setup('browser');
        service.checkIsAdmin().subscribe();

        http.expectOne((request: { url: string }): boolean => request.url.endsWith('/admin/is-admin')).flush(true);

        expect(service.isAdmin()).toBe(true);
    });
});
