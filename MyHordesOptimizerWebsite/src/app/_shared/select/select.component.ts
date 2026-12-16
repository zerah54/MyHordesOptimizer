import { coerceBooleanProperty } from '@angular/cdk/coercion';
import { CommonModule, NgOptimizedImage, NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    DestroyRef,
    ElementRef,
    inject,
    Input,
    input,
    InputSignal,
    InputSignalWithTransform,
    linkedSignal,
    OnDestroy,
    output,
    OutputEmitterRef,
    Signal,
    viewChild,
    WritableSignal
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, ControlValueAccessor, NgControl, UntypedFormControl, ValidationErrors, Validator, Validators } from '@angular/forms';
import { MatChipsModule } from '@angular/material/chips';
import { MatOption, MatOptionModule } from '@angular/material/core';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormField, MatFormFieldControl, MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInput, MatInputModule } from '@angular/material/input';
import { MatSelect, MatSelectModule } from '@angular/material/select';
import { Subject } from 'rxjs';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { Imports } from '../../_abstract_model/types/_types';
import { normalizeString } from '../../_core/utilities/string.utils';
import { BindPipe, BindValuePipe } from './bind.pipe';
import { IconPipe } from './icon.pipe';
import { LabelPipe, MultipleLabelPipe } from './label.pipe';

const angular_common: Imports = [CommonModule, NgOptimizedImage, NgTemplateOutlet];
const components: Imports = [];
const pipes: Imports = [BindPipe, BindValuePipe, IconPipe, LabelPipe, MultipleLabelPipe];
const material_modules: Imports = [MatChipsModule, MatDividerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatOptionModule, MatSelectModule];

@Component({
    selector: 'mho-select',
    templateUrl: './select.component.html',
    styleUrls: ['./select.component.scss'],
    providers: [
        {
            provide: MatFormFieldControl,
            multi: true,
            useExisting: SelectComponent
        }
    ],
    host: {
        '[class.floating]': 'floating'
    },
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class SelectComponent<T> implements ControlValueAccessor, Validator, MatFormFieldControl<T | string | T[] | string[] | undefined>, OnDestroy {
    public ngControl: NgControl | null = inject(NgControl, { optional: true, self: true });
    public validator: Validators | null = inject(Validators, { optional: true, self: true });
    public readonly parent_form_field: MatFormField | null = inject(MatFormField, { optional: true });
    private readonly _elementRef: ElementRef = inject(ElementRef);
    private readonly change_detector: ChangeDetectorRef = inject(ChangeDetectorRef);

    private static nextId: number = 0;

    public floating: boolean = this.shouldLabelFloat;

    // get reference to the input element
    public select: Signal<MatSelect | undefined> = viewChild(MatSelect);
    public filter_input: Signal<MatInput | undefined> = viewChild(MatInput);

    public multiple: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public noLabel: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public emptyOption: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public clearable: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public bindLabel: InputSignal<string | undefined> = input();
    public bindValue: InputSignal<string | undefined> = input();
    public bindIcon: InputSignal<string | undefined> = input();

    public moreInfo: InputSignal<((element: string | T) => string) | undefined> = input<((element: string | T) => string) | undefined>(undefined);
    //current form control input. helpful in validating and accessing form control
    public form_control: InputSignal<UntypedFormControl> = input(new UntypedFormControl());
    public searchable: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    public class: InputSignal<string> = input('');
    /** Doit-on afficher sous forme de chips les différentes valeurs ? Fonctionne uniquement si "multiple" */
    public chips: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });

    public options: InputSignal<(T | string)[]> = input<(T | string)[]>([]);

    /**
     * Alias + getter imposés par le contrat `MatFormFieldControl`, qui attend une propriété `string`
     * là où `input()` produit un `InputSignal` (TS2416) ; le champ support est `protected` et non
     * `private` car le compilateur Angular refuse un `input()` sur un membre privé (NG1053).
     */
    // eslint-disable-next-line @angular-eslint/no-input-rename -- l'alias conserve le nom attendu par MatFormFieldControl
    protected readonly _userAriaDescribedBy: InputSignal<string | undefined> = input<string | undefined>(undefined, { alias: 'userAriaDescribedBy' });

    public get userAriaDescribedBy(): string | undefined {
        return this._userAriaDescribedBy();
    }

    // `placeholder`, `required` et `disabled` restent des `@Input()` : leurs setters
    // synchrones portent des effets de bord (`stateChanges.next()`, et `form_control`
    // activé/désactivé pour `disabled`) qu'un `input()` ne rejouerait que via un
    // `effect()` asynchrone. Ne concerne pas `userAriaDescribedBy`, simple champ de lecture.
    @Input() public get placeholder(): string {
        return this._placeholder;
    }

    public set placeholder(plh: string) {
        this._placeholder = plh;
        this.stateChanges.next();
    }

    @Input() public get required(): boolean {
        return this._required;
    }

    public set required(req: boolean) {
        this._required = coerceBooleanProperty(req);
        this.stateChanges.next();
    }

    @Input() public get disabled(): boolean {
        return this._disabled;
    }

    public set disabled(value: boolean) {
        this._disabled = coerceBooleanProperty(value);
        if (this._disabled) {
            this.form_control().disable();
        } else {
            this.form_control().enable();
        }
        this.stateChanges.next();
    }

    public filterChange: OutputEmitterRef<T | string | T[] | string[] | undefined> = output();
    public closed: OutputEmitterRef<void> = output();


    public get shouldLabelFloat(): boolean {
        return this.focused || !this.empty;
    }

    public id: string = `mho-select-${SelectComponent.nextId++}`;

    protected displayed_options: WritableSignal<(T | string)[]> = linkedSignal((): (T | string)[] => this.options());

    public stateChanges: Subject<void> = new Subject<void>();
    public controlType?: string | undefined;
    public autofilled?: boolean | undefined;

    public focused: boolean = false;

    public readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;

    protected complete_options: Signal<(T | string)[]> = this.options;
    //The internal data model for form control value access
    private innerValue: T | string | T[] | string[] | undefined = undefined;
    /** errors for the form control will be stored in this array */
    private errors: string[] = [$localize`Ce champ est obligatoire`];
    private touched: boolean = false;
    private _placeholder!: string;
    private _required: boolean = false;
    private _disabled: boolean = false;

    private label_pipe: LabelPipe<T> = new LabelPipe();
    private readonly bind_value_pipe: BindValuePipe = new BindValuePipe();

    /** propagate changes into the custom form control */
     
    private propagateChange = (_: unknown): void => {
        //no-empty
    };
    private onTouched = (): void => {
        //no-empty
    };

    public constructor() {
        if (this.ngControl !== null) {
            this.ngControl.valueAccessor = this;
        }
        const destroy_ref: DestroyRef = inject(DestroyRef);
        afterNextRender((): void => {
            const select: MatSelect | undefined = this.select();
            select?._keyManager.change
                .pipe(takeUntilDestroyed(destroy_ref))
                .subscribe((index: number): void => this.keepOptionBelowSearch(select, index));
        });
    }

    /** Material remet l'option active en haut du panneau : on la redescend sous le champ de recherche fixe. */
    private keepOptionBelowSearch(select: MatSelect, index: number): void {
        const panel: HTMLElement | undefined = select.panel?.nativeElement;
        const header: HTMLElement | null | undefined = panel?.querySelector('.mho-search-form');
        const option: MatOption | undefined = select.options.get(index);
        if (!panel || !header || !option) {
            return;
        }
        const top: number = option._getHostElement().offsetTop - header.offsetHeight;
        if (panel.scrollTop > top) {
            panel.scrollTop = top;
        }
    }

    // event fired when input value is changed . later propagated up to the form control using the custom value accessor interface
    private onChange(value: T | string | undefined | T[] | string[]): void {
        //set changed value
        this.innerValue = value;
        // propagate value into form control using control value accessor interface
        this.propagateChange(this.innerValue);

        //reset errors
        this.errors = [];
        //setting, resetting error messages into an array (to loop) and adding the validation messages to show below the field area
        for (const key in this.form_control().errors) {
            // eslint-disable-next-line no-prototype-builtins
            if (this.form_control()?.errors?.hasOwnProperty(key)) {
                this.errors.push(this.form_control()?.errors?.[key]);
            }
        }
    }

    public remove(value: unknown): void {
        Array.from(this.select()?.options ?? [])
            .filter((option: MatOption<unknown>) => value === option.value)
            .forEach((option: MatOption<unknown>) => option.deselect());
        // this.updateValue(<TYPE>this.value);
        this.select()?.options.notifyOnChanges();
    }

    public get errorState(): boolean {
        return this.form_control().invalid && this.touched;
    }

    //get accessor
    public get value(): T | string | T[] | string[] | undefined {
        return this.innerValue;
    }

    //set accessor including call the onchange callback
    public set value(v: T | string | T[] | string[] | undefined) {
        if (v !== this.innerValue) {
            this.stateChanges.next();
            this.innerValue = v;
        }
    }

    public setDescribedByIds(ids: string[]): void {
        const controlElement: HTMLElement = this._elementRef.nativeElement.querySelector('.mho-select-input-container')!;
        if (controlElement) {
            controlElement.setAttribute('aria-describedby', ids.join(' '));
        }
    }

    public onContainerClick(): void {
        if (this.filter_input()) {
            (<MatInput>this.filter_input()).focus();
        }
    }

    public filter(event: Event): void {
        const value: string = normalizeString((<HTMLInputElement>event.target)?.value);
        this.displayed_options.set([...this.complete_options().filter((option: T | string) => {
            const label: string = normalizeString(this.label_pipe.transform(option, this.bindLabel() ?? ''));
            return label.indexOf(value) > -1;
        })]);
    }

    /** Choix de l'utilisateur : seul cas où le formulaire parent est notifié. */
    protected selectValue(value: T | string | undefined | T[] | string[]): void {
        const selected: T | string | undefined | T[] | string[] = Array.isArray(value) ? this.withHiddenValues(value) : value;
        this.onChange(selected);
        this.filterChange.emit(selected);
    }

    /** Panneau refermé : sa recherche repart vide à la réouverture, la liste affichée aussi. */
    protected onClosed(): void {
        this.displayed_options.set(this.complete_options());
        this.closed.emit();
    }

    /**
     * Sélection multiple : mat-select ne renvoie que les options affichées. Les valeurs déjà choisies que la
     * recherche masque sont reprises, sans quoi choisir une option pendant une recherche les retirerait.
     */
    private withHiddenValues(value: T[] | string[]): T[] | string[] {
        const previous: T | string | T[] | string[] | undefined = this.innerValue;
        if (!Array.isArray(previous) || previous.length === 0 || this.displayed_options() === this.complete_options()) return value;

        const bind_value: string | undefined = this.bindValue();
        const displayed: Set<unknown> = new Set<unknown>(this.displayed_options()
            .map((option: T | string): unknown => this.bind_value_pipe.transform(option, bind_value)));
        const hidden: (T | string)[] = (<(T | string)[]>previous).filter((previous_value: T | string): boolean => !displayed.has(previous_value));
        return hidden.length ? <T[] | string[]>[...hidden, ...value] : value;
    }

    //From ControlValueAccessor interface
    public writeValue(value: T | string | undefined | T[] | string[]): void {
        this.innerValue = value;
        this.change_detector.markForCheck();
        this.filterChange.emit(value);
    }

    //From ControlValueAccessor interface
    public registerOnChange(fn: () => void): void {
        this.propagateChange = fn;
    }

    //From ControlValueAccessor interface
    public registerOnTouched(): void {
        // no-empty
    }

    public onFocusIn(): void {
        if (!this.focused) {
            this.focused = true;
            this.stateChanges.next();
        }
    }

    public onFocusOut(event: FocusEvent): void {
        if (!this._elementRef.nativeElement.contains(event.relatedTarget as Element)) {
            this.touched = true;
            this.focused = false;
            this.onTouched();
            this.stateChanges.next();
        }
    }

    public get empty(): boolean {
        return this.value === undefined || this.value === null || this.value === '' || (Array.isArray(this.value) && this.value.length === 0);
    }

    public validate(control: AbstractControl): ValidationErrors | null {
        const quantity: number = control.value;
        if (quantity <= 0) {
            return {
                mustBePositive: {
                    quantity
                }
            };
        } else {
            return null;
        }
    }

    public ngOnDestroy(): void {
        this.stateChanges.complete();
    }

}

