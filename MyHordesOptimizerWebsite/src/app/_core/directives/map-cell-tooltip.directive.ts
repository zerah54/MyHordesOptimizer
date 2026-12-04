import { FlexibleConnectedPositionStrategy, Overlay, OverlayPositionBuilder, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { ComponentRef, Directive, ElementRef, inject, input, InputSignal, OnDestroy } from '@angular/core';

import { Cell } from '../../_abstract_model/types/cell.class';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { Item } from '../../_abstract_model/types/item.class';
import { Ruin } from '../../_abstract_model/types/ruin.class';
import { MapCellTooltipComponent } from '../../my-town/map/draw-map/map-cell-tooltip/map-cell-tooltip.component';
import { NO_SPOTTED_ITEMS } from '../../my-town/map/map-spotted-items';

@Directive({
    selector: '[mhoMapCellTooltip]',
    host: {
        '(pointerenter)': 'onPointerEnter($event)',
        '(pointerleave)': 'hide()',
    },
})
export class MapCellTooltipDirective implements OnDestroy {
    public mhoMapCellTooltip: InputSignal<Cell> = input.required();
    public mhoMapCellTooltipAllRuins: InputSignal<Ruin[]> = input.required();
    public mhoMapCellTooltipAllCitizens: InputSignal<Citizen[]> = input.required();
    public mhoMapCellTooltipAllItems: InputSignal<Item[]> = input.required();
    /** Objets repérés sur la carte : mis en tête et surlignés dans la liste des objets. */
    public mhoMapCellTooltipSpottedItems: InputSignal<ReadonlySet<number>> = input<ReadonlySet<number>>(NO_SPOTTED_ITEMS);
    /** Version passée de la carte : l'infobulle n'affiche pas les consignes du jour. */
    public mhoMapCellTooltipReadOnly: InputSignal<boolean> = input<boolean>(false);

    private overlayRef: OverlayRef | null = null;

    private overlay: Overlay = inject(Overlay);
    private overlayPositionBuilder: OverlayPositionBuilder = inject(OverlayPositionBuilder);
    private elementRef: ElementRef = inject(ElementRef);

    private show(): void {
        const positionStrategy: FlexibleConnectedPositionStrategy = this.overlayPositionBuilder
            .flexibleConnectedTo(this.elementRef)
            .withPositions([
                // 1. Droite, aligné en haut
                {
                    originX: 'end',
                    originY: 'top',
                    overlayX: 'start',
                    overlayY: 'top',
                },
                // 2. Droite, aligné en bas (si le bas de l'élément est trop proche du bord)
                {
                    originX: 'end',
                    originY: 'bottom',
                    overlayX: 'start',
                    overlayY: 'bottom',
                },
                // 3. Gauche, aligné en haut
                {
                    originX: 'start',
                    originY: 'top',
                    overlayX: 'end',
                    overlayY: 'top',
                },
                // 4. Gauche, aligné en bas
                {
                    originX: 'start',
                    originY: 'bottom',
                    overlayX: 'end',
                    overlayY: 'bottom',
                },
            ]);

        this.overlayRef = this.overlay.create({ positionStrategy });

        const portal: ComponentPortal<MapCellTooltipComponent> = new ComponentPortal(MapCellTooltipComponent);
        const componentRef: ComponentRef<MapCellTooltipComponent> = this.overlayRef.attach(portal);
        componentRef.instance.cell.set(this.mhoMapCellTooltip());
        componentRef.instance.allCitizens.set(this.mhoMapCellTooltipAllCitizens());
        componentRef.instance.allItems.set(this.mhoMapCellTooltipAllItems());
        componentRef.instance.allRuins.set(this.mhoMapCellTooltipAllRuins());
        componentRef.instance.spottedItems.set(this.mhoMapCellTooltipSpottedItems());
        componentRef.instance.readOnly.set(this.mhoMapCellTooltipReadOnly());
    }

    /** Survol uniquement : au toucher, c'est le panneau de détail de la case qui s'ouvre. */
    protected onPointerEnter(event: PointerEvent): void {
        if (event.pointerType !== 'touch') this.show();
    }

    public ngOnDestroy(): void {
        this.hide();
    }

    protected hide(): void {
        this.overlayRef?.detach();
        this.overlayRef?.dispose();
        this.overlayRef = null;
    }
}
