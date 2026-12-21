import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { BREAKPOINTS } from '../../_abstract_model/const';
import { BreakpointsService } from './breakpoints.service';

describe('BreakpointsService', (): void => {
    it('part de la largeur actuelle, puis suit les franchissements de seuil après l\'état initial d\'observe()', (): void => {
        const changes: Subject<BreakpointState> = new Subject<BreakpointState>();
        TestBed.configureTestingModule({
            providers: [{
                provide: BreakpointObserver,
                useValue: {
                    isMatched: (query: string): boolean => query === BREAKPOINTS['gt-sm'],
                    observe: (query: string): Subject<BreakpointState> | Subject<never> => query === BREAKPOINTS['gt-sm'] ? changes : new Subject<never>()
                }
            }]
        });
        const service: BreakpointsService = TestBed.inject(BreakpointsService);

        expect(service.gt_sm()).toBe(true);
        expect(service.gt_md()).toBe(false);

        changes.next({ matches: true, breakpoints: {} });
        changes.next({ matches: false, breakpoints: {} });
        expect(service.gt_sm()).toBe(false);
    });
});
