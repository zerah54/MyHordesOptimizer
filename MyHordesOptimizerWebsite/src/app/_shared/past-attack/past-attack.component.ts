import { ChangeDetectionStrategy, Component, computed, input, InputSignal, Signal } from '@angular/core';

import { DayAttack } from '../../_abstract_model/services/planning-data.service';

/** Attaque réelle d'un jour passé face à la prévision, avec l'écart signé (réel − prévision). */
@Component({
    selector: 'mho-past-attack',
    templateUrl: './past-attack.component.html',
    styleUrls: ['./past-attack.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class PastAttackComponent {
    public readonly real: InputSignal<number | null> = input.required<number | null>();
    public readonly prediction: InputSignal<DayAttack | null> = input.required<DayAttack | null>();

    protected readonly gap: Signal<string | null> = computed((): string | null => {
        const real: number | null = this.real();
        const attack: number | null = this.prediction()?.attack ?? null;
        if (real === null || attack === null) {
            return null;
        }
        const gap: number = real - attack;
        return gap > 0 ? `+${gap}` : `${gap}`;
    });
}
