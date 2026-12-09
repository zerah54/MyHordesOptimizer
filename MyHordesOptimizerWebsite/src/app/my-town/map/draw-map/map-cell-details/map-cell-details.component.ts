import { CommonModule, NgOptimizedImage } from '@angular/common';
import { booleanAttribute, ChangeDetectionStrategy, Component, input, InputSignal, InputSignalWithTransform, output, OutputEmitterRef } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import moment from 'moment';

import { HORDES_IMG_REPO } from '../../../../_abstract_model/const';
import { Imports } from '../../../../_abstract_model/types/_types';
import { Cell } from '../../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../../_abstract_model/types/citizen.class';
import { Item } from '../../../../_abstract_model/types/item.class';
import { Ruin } from '../../../../_abstract_model/types/ruin.class';
import { Town } from '../../../../_abstract_model/types/town.class';
import { CitizensFromShortPipe } from '../../../../_core/pipes/citizens-from-short.pipe';
import { ItemDetailsPipe } from '../../../../_core/pipes/item-details.pipe';
import { ItemImgPipe } from '../../../../_core/pipes/item-img.pipe';
import { CitizenInfoComponent } from '../../../../_shared/citizen-info/citizen-info.component';
import { IconApComponent } from '../../../../_shared/icon-ap/icon-ap.component';
import { LastUpdateComponent } from '../../../../_shared/last-update/last-update.component';
import { MapCellOrdersComponent } from '../../map-orders/map-cell-orders/map-cell-orders.component';
import { NO_SPOTTED_ITEMS, SpottedItemsFirstPipe } from '../../map-spotted-items';
import { MapCellCampingComponent } from '../map-cell-camping/map-cell-camping.component';
import { CellDetailsBottomPipe, CellDetailsLeftPipe, CellDetailsRightPipe, CellDetailsTopPipe } from './cell-details-position.pipe';
import { RuinInCell } from './ruin-in-cell.pipe';
import { InventoryOrderPipe } from '../../../../_shared/inventory/inventory-order.pipe';

const angular_common: Imports = [CommonModule, NgOptimizedImage];
const components: Imports = [LastUpdateComponent, IconApComponent, CitizenInfoComponent, MapCellCampingComponent, MapCellOrdersComponent];
const pipes: Imports = [CellDetailsBottomPipe, CellDetailsLeftPipe, CellDetailsRightPipe, CellDetailsTopPipe, CitizensFromShortPipe, ItemImgPipe, InventoryOrderPipe, ItemDetailsPipe, RuinInCell, SpottedItemsFirstPipe];
const material_modules: Imports = [MatButtonModule, MatDividerModule, MatIconModule];

@Component({
    selector: 'mho-map-cell-details',
    templateUrl: './map-cell-details.component.html',
    styleUrls: ['./map-cell-details.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [...angular_common, ...components, ...material_modules, ...pipes]
})
export class MapCellDetailsComponent {

    public cell: InputSignal<Cell> = input.required();
    public cellHtml: InputSignal<HTMLElement> = input.required();
    public allRuins: InputSignal<Ruin[]> = input.required();
    public allCitizens: InputSignal<Citizen[]> = input.required();
    public allItems: InputSignal<Item[]> = input.required();
    /** Objets repérés sur la carte : en tête de la liste des objets, surlignés. */
    public spottedItems: InputSignal<ReadonlySet<number>> = input<ReadonlySet<number>>(NO_SPOTTED_ITEMS);
    /** Carte de la ville, pour le formulaire d'une consigne sur la case. */
    public map: InputSignal<Town | undefined> = input<Town | undefined>(undefined);
    /** Mode observateur : la zone reste consultable, mais elle n'est pas modifiable. */
    public canUpdate: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    /** Consignes de la case modifiables : sa ville, ou une ancienne ville observée (la zone, elle, ne l'est pas). */
    public canEditOrders: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });
    /** Version passée de la carte : les consignes du jour ne s'y rapportent pas. */
    public readOnly: InputSignalWithTransform<boolean, unknown> = input(false, { transform: booleanAttribute });

    public updateRequested: OutputEmitterRef<void> = output();
    public closed: OutputEmitterRef<void> = output();

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly locale: string = moment.locale();

}
