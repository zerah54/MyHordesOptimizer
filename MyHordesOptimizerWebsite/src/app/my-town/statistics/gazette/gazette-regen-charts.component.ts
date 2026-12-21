import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, inject, input, InputSignal, OnDestroy, Signal, viewChild } from '@angular/core';
import Chart from 'chart.js/auto';

import { TownGazetteDayDTO } from '../../../_abstract_model/dto/town-gazette-day.dto';
import { Direction } from '../../../_abstract_model/enum/direction.enum';
import { ChartsThemingService } from '../../../_core/services/charts-theming.service';

@Component({
    selector: 'mho-gazette-regen-charts',
    templateUrl: './gazette-regen-charts.component.html',
    styleUrls: ['./gazette-regen-charts.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class GazetteRegenChartsComponent implements AfterViewInit, OnDestroy {

    /** Jours de la gazette ; seuls ceux dont la direction de régénération est connue sont comptés. */
    public readonly days: InputSignal<TownGazetteDayDTO[]> = input.required<TownGazetteDayDTO[]>();

    private readonly polarRef: Signal<ElementRef<HTMLCanvasElement>> = viewChild.required<ElementRef<HTMLCanvasElement>>('polarCanvas');
    private readonly pieRef: Signal<ElementRef<HTMLCanvasElement>> = viewChild.required<ElementRef<HTMLCanvasElement>>('pieCanvas');
    private readonly charts_theming: ChartsThemingService = inject(ChartsThemingService);

    private polar_chart: Chart<'polarArea'> | undefined;
    private pie_chart: Chart<'pie'> | undefined;

    /** Crée les deux graphiques une fois les canvas rendus. */
    public ngAfterViewInit(): void {
        this.charts_theming.useChart(Chart);
        const directions: Direction[] = this.days()
            .map((day: TownGazetteDayDTO): Direction | undefined => day.regenDirection ? Direction.getByKey<Direction>(day.regenDirection) : undefined)
            .filter((direction: Direction | undefined): direction is Direction => direction !== undefined);
        const all_zones: Direction[] = (Direction.getAllValues<Direction>()).sort((a: Direction, b: Direction): number => a.value.order_by - b.value.order_by);
        const diagonals: number = directions.filter((direction: Direction): boolean => direction.value.diag).length;

        this.polar_chart = new Chart<'polarArea'>(this.polarRef().nativeElement.getContext('2d') as CanvasRenderingContext2D, {
            type: 'polarArea',
            data: {
                labels: all_zones.map((zone: Direction): string => zone.getLabel()),
                datasets: [{
                    data: all_zones.map((zone: Direction): number => directions.filter((direction: Direction): boolean => direction.key === zone.key).length),
                    // Une seule teinte : la grandeur se lit au rayon, l'identité au libellé de secteur.
                    backgroundColor: this.charts_theming.seriesFill(0, 0.55),
                    borderColor: this.charts_theming.series(0),
                    borderWidth: 1
                }]
            },
            options: {
                plugins: { title: { display: true, text: $localize`Direction des regénérations` }, legend: { display: false } },
                scales: { r: { startAngle: -(360 / 8) / 2, pointLabels: { display: true, centerPointLabels: true }, ticks: { display: false } } }
            }
        });

        this.pie_chart = new Chart<'pie'>(this.pieRef().nativeElement.getContext('2d') as CanvasRenderingContext2D, {
            type: 'pie',
            data: {
                labels: [$localize`Droite`, $localize`Diagonale`],
                datasets: [{
                    data: [directions.length - diagonals, diagonals],
                    backgroundColor: [this.charts_theming.series(0), this.charts_theming.series(1)],
                    // Filet à la couleur du fond : les deux parts se touchent, il les sépare.
                    borderColor: this.charts_theming.color('surface'),
                    borderWidth: 2
                }]
            },
            options: { plugins: { title: { display: true, text: $localize`Axe des regénérations` }, legend: { position: 'bottom' } } }
        });
    }

    /** Libère les deux graphiques. */
    public ngOnDestroy(): void {
        this.polar_chart?.destroy();
        this.pie_chart?.destroy();
    }
}
