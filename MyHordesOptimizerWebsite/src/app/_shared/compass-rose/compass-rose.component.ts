import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    InputSignal,
    InputSignalWithTransform,
    output,
    OutputEmitterRef,
    Signal
} from '@angular/core';

import { Dictionary, Imports } from '../../_abstract_model/types/_types';
import { areAllDirectionsSelected, AreAllDirectionsSelectedPipe, IsDirectionSelectedPipe } from './is-scrut-direction-selected.pipe';

const angular_common: Imports = [];
const components: Imports = [];
const pipes: Imports = [AreAllDirectionsSelectedPipe, IsDirectionSelectedPipe];
const material_modules: Imports = [];

/** Côté de la rose dessinée, en px : ses pointes sont des bordures en px, on ne peut que la réduire par `transform`. */
const FULL_SIZE: number = 200;

@Component({
    selector: 'mho-compass-rose',
    templateUrl: './compass-rose.component.html',
    styleUrls: ['./compass-rose.component.scss'],
    imports: [...angular_common, ...components, ...material_modules, ...pipes],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CompassRoseComponent {


    public readonly: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public withDiags: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public multiple: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public withLegend: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    /** Côté voulu en px ; sans valeur, la rose garde ses 200 px centrés. */
    public size: InputSignal<number | null> = input<number | null>(null);

    public selectedScrutZone: InputSignal<Dictionary<boolean>> = input.required();
    public selectedScrutZoneChange: OutputEmitterRef<Dictionary<boolean>> = output();

    /** Réduction appliquée au dessin pour qu'il tienne dans `size`. */
    protected readonly scale: Signal<string | null> = computed((): string | null => {
        const size: number | null = this.size();
        return size === null ? null : `scale(${size / FULL_SIZE})`;
    });

    protected addToSelection(direction: string): void {
        if (!this.readonly()) {
            if (this.multiple()) {
                const selected_scrut: Dictionary<boolean> = { ...this.selectedScrutZone() };
                selected_scrut[direction] = !selected_scrut[direction];
                this.selectedScrutZoneChange.emit(selected_scrut);
            } else {
                const selected_scrut: Dictionary<boolean> = {};
                selected_scrut[direction] = true;
                this.selectedScrutZoneChange.emit(selected_scrut);
            }
        }
    }

    protected addAllToSelection(): void {
        if (!this.readonly() && this.multiple() && this.withDiags()) {
            const is_all_selected: boolean = areAllDirectionsSelected(this.selectedScrutZone());

            const selected_scrut: Dictionary<boolean> = { ...this.selectedScrutZone() };

            Object.keys(this.selectedScrutZone()).forEach((key: string) => {
                selected_scrut[key] = !is_all_selected;
            });
            this.selectedScrutZoneChange.emit(selected_scrut);
        }
    }


    // public changeScrutZone(zone: ZoneRegen, changed_scrut_zone: boolean) {

    //     this.changeOptions('displayed_scrut_zone', selected_scrut);
    // }
}
