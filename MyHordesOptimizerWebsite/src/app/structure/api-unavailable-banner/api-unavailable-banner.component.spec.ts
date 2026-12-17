import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ApiAvailabilityService } from '../../_core/services/api-availability.service';
import { ApiUnavailableBannerComponent } from './api-unavailable-banner.component';

describe('ApiUnavailableBannerComponent', (): void => {
    let fixture: ComponentFixture<ApiUnavailableBannerComponent>;
    let unavailable: WritableSignal<boolean>;

    beforeEach((): void => {
        unavailable = signal(false);
        TestBed.configureTestingModule({
            imports: [ApiUnavailableBannerComponent],
            providers: [{ provide: ApiAvailabilityService, useValue: { unavailable } }]
        });
        fixture = TestBed.createComponent(ApiUnavailableBannerComponent);
    });

    it('n\'affiche rien tant que l\'API est disponible', (): void => {
        fixture.detectChanges();

        expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    });

    it('affiche le bandeau quand l\'API est indisponible, puis le retire à son retour', (): void => {
        unavailable.set(true);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('momentanément indisponible');

        unavailable.set(false);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
    });
});
