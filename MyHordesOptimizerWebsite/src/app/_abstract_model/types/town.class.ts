import { TownDTO } from '../dto/town.dto';
import { CommonModel, dtoToModelArray, modelToDtoArray } from './_common.class';
import { Cell } from './cell.class';
import { MapRoutePoint } from './map-route.class';
import { SoulZone, SoulZones, toSoulZones } from './soul-zones.class';

export class Town extends CommonModel<TownDTO> {

    private town_id!: number;
    public town_x!: number;
    public town_y!: number;
    public map_height!: number;
    public map_width!: number;
    public is_chaos!: boolean;
    public is_devasted!: boolean;
    private is_door_open!: boolean;
    private water_well!: number;
    public day!: number;
    public cells!: Cell[];
    public soul_zones: SoulZones | null = null;

    public constructor(dto?: TownDTO | null) {
        super();
        this.dtoToModel(dto);
    }

    public override modelToDto(): TownDTO {
        return {
            townId: this.town_id,
            townX: this.town_x,
            townY: this.town_y,
            mapHeight: this.map_height,
            mapWidth: this.map_width,
            isChaos: this.is_chaos,
            isDevasted: this.is_devasted,
            isDoorOpen: this.is_door_open,
            waterWell: this.water_well,
            day: this.day,
            cells: modelToDtoArray(this.cells),
            soulZones: this.soul_zones === null ? null : {
                zones: this.soul_zones.zones.map((z: SoulZone) => ({ x: z.x, y: z.y, cells: z.cells.map((c: MapRoutePoint) => ({ x: c.x, y: c.y })) })),
                foundCells: this.soul_zones.found_cells.map((c: MapRoutePoint) => ({ x: c.x, y: c.y }))
            }
        };
    }

    protected override dtoToModel(dto?: TownDTO | null): void {
        if (dto) {

            this.town_id = dto.townId;
            this.town_x = dto.townX;
            this.town_y = dto.townY;
            this.map_height = dto.mapHeight;
            this.map_width = dto.mapWidth;
            this.is_chaos = dto.isChaos;
            this.is_devasted = dto.isDevasted;
            this.is_door_open = dto.isDoorOpen;
            this.water_well = dto.waterWell;
            this.day = dto.day;
            this.cells = dtoToModelArray(Cell, dto.cells);
            this.soul_zones = dto.soulZones === null || dto.soulZones === undefined ? null : toSoulZones(dto.soulZones);
        }
    }

}
