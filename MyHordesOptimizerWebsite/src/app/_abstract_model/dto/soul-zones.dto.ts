import { MapRoutePointDTO } from './map-route.dto';

export interface SoulZoneDTO {
    x: number;
    y: number;
    cells: MapRoutePointDTO[];
}

export interface SoulZonesDTO {
    zones: SoulZoneDTO[];
    foundCells: MapRoutePointDTO[];
}
