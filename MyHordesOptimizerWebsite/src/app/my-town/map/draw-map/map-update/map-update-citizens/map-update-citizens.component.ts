import { CommonModule, NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, InputSignal, output, OutputEmitterRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../../../_abstract_model/const';
import { HeroicActionEnum } from '../../../../../_abstract_model/enum/heroic-action.enum';
import { Imports } from '../../../../../_abstract_model/types/_types';
import { Citizen } from '../../../../../_abstract_model/types/citizen.class';
import { ItemImgPipe } from '../../../../../_core/pipes/item-img.pipe';
import { CitizenInfoComponent } from '../../../../../_shared/citizen-info/citizen-info.component';
import { HasStillHeroicPipe } from './has-still-heroic.pipe';
import { NotInListCitizenPipe } from './not-in-list-citizen.pipe';
import { BagOrderPipe } from '../../../../../_shared/inventory/inventory-order.pipe';

const angular_common: Imports = [CommonModule, NgOptimizedImage];
const components: Imports = [CitizenInfoComponent];
const pipes: Imports = [BagOrderPipe, HasStillHeroicPipe, ItemImgPipe, NotInListCitizenPipe];
const material_modules: Imports = [MatButtonModule, MatIconModule, MatListModule, MatMenuModule];

@Component({
    selector: 'mho-map-update-citizens',
    templateUrl: './map-update-citizens.component.html',
    styleUrls: ['./map-update-citizens.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class MapUpdateCitizensComponent {

    public allCitizens: InputSignal<Citizen[]> = input.required();

    public citizens: InputSignal<Citizen[]> = input.required();
    public citizensChange: OutputEmitterRef<Citizen[]> = output();

    protected heroics: HeroicActionEnum[] = HeroicActionEnum.getAllValues();

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly locale: string = moment.locale();

    protected addCitizen(citizen: Citizen): void {
        const new_citizens: Citizen[] = [...this.citizens(), citizen];
        new_citizens.sort((citizen_a: Citizen, citizen_b: Citizen) => citizen_a.name.toLocaleLowerCase().localeCompare(citizen_b.name.toLocaleLowerCase()));
        this.citizensChange.emit(new_citizens);
    }

}

