import { NgOptimizedImage } from '@angular/common';
import { ChangeDetectionStrategy, Component, signal, WritableSignal } from '@angular/core';
import { MatDivider } from '@angular/material/list';
import moment from 'moment/moment';

import { HORDES_IMG_REPO } from '../../../../_abstract_model/const';
import { Cell, MAX_SCOUT_VISITS } from '../../../../_abstract_model/types/cell.class';
import { Citizen } from '../../../../_abstract_model/types/citizen.class';
import { Item } from '../../../../_abstract_model/types/item.class';
import { Ruin } from '../../../../_abstract_model/types/ruin.class';
import { CitizensFromShortPipe } from '../../../../_core/pipes/citizens-from-short.pipe';
import { ItemDetailsPipe } from '../../../../_core/pipes/item-details.pipe';
import { ItemImgPipe } from '../../../../_core/pipes/item-img.pipe';
import { CitizenInfoComponent } from '../../../../_shared/citizen-info/citizen-info.component';
import { IconApComponent } from '../../../../_shared/icon-ap/icon-ap.component';
import { LastUpdateComponent } from '../../../../_shared/last-update/last-update.component';
import { MapCellOrdersComponent } from '../../map-orders/map-cell-orders/map-cell-orders.component';
import { NO_SPOTTED_ITEMS, SpottedItemsFirstPipe } from '../../map-spotted-items';
import { DigLevelLabelPipe } from '../map-cell/pipes/dig-level.pipe';
import { RuinInCell } from '../map-cell-details/ruin-in-cell.pipe';
import { InventoryOrderPipe } from '../../../../_shared/inventory/inventory-order.pipe';

@Component({
    selector: 'mho-map-cell-tooltip',
    templateUrl: './map-cell-tooltip.component.html',
    styleUrl: './map-cell-tooltip.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        CitizensFromShortPipe,
        DigLevelLabelPipe,
        InventoryOrderPipe,
        ItemDetailsPipe,
        ItemImgPipe,
        MatDivider,
        NgOptimizedImage,
        RuinInCell,
        SpottedItemsFirstPipe,
        IconApComponent,
        CitizenInfoComponent,
        LastUpdateComponent,
        MapCellOrdersComponent,
    ],
})
export class MapCellTooltipComponent {
    public cell: WritableSignal<Cell> = signal(new Cell());
    public allRuins: WritableSignal<Ruin[]> = signal([]);
    public allCitizens: WritableSignal<Citizen[]> = signal([]);
    public allItems: WritableSignal<Item[]> = signal([]);
    /** Objets repérés sur la carte : en tête de la liste des objets, surlignés. */
    public spottedItems: WritableSignal<ReadonlySet<number>> = signal(NO_SPOTTED_ITEMS);
    /** Version passée de la carte : les consignes du jour ne s'y rapportent pas. */
    public readOnly: WritableSignal<boolean> = signal(false);

    protected readonly HORDES_IMG_REPO: string = HORDES_IMG_REPO;
    protected readonly MAX_SCOUT_VISITS: number = MAX_SCOUT_VISITS;
    protected readonly locale: string = moment.locale();
}
