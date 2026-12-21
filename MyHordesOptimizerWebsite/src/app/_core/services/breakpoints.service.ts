import { BreakpointObserver, BreakpointState } from '@angular/cdk/layout';
import { inject, Injectable, Signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, skip } from 'rxjs';

import { BREAKPOINTS } from '../../_abstract_model/const';

/** Largeurs d'écran en signaux partagés : un écouteur `matchMedia` par seuil, notifié seulement quand il est franchi. */
@Injectable({ providedIn: 'root' })
export class BreakpointsService {
    private readonly observer: BreakpointObserver = inject(BreakpointObserver);

    public readonly gt_xs: Signal<boolean> = this.matches('gt-xs');
    public readonly gt_sm: Signal<boolean> = this.matches('gt-sm');
    public readonly gt_md: Signal<boolean> = this.matches('gt-md');

    /** `observe()` émet d'abord l'état courant, déjà lu par `isMatched()` : seuls les changements suivent. */
    private matches(breakpoint: string): Signal<boolean> {
        const query: string = BREAKPOINTS[breakpoint];
        return toSignal(this.observer.observe(query).pipe(skip(1), map((state: BreakpointState): boolean => state.matches)), {
            initialValue: this.observer.isMatched(query)
        });
    }
}
