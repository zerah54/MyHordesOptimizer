import { ChangeDetectionStrategy, Component, inject, Signal } from '@angular/core';

import { ApiAvailabilityService } from '../../_core/services/api-availability.service';

@Component({
    selector: 'mho-api-unavailable-banner',
    templateUrl: './api-unavailable-banner.component.html',
    styleUrls: ['./api-unavailable-banner.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class ApiUnavailableBannerComponent {
    protected readonly unavailable: Signal<boolean> = inject(ApiAvailabilityService).unavailable;
}
