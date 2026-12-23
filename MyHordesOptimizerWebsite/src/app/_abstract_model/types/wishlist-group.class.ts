import { WishlistGroupDTO } from '../dto/wishlist-group.dto';
import { CommonModel } from './_common.class';
import { isDoNotBringBack, toDepot } from './wishlist-depot';

/** Génère l'uid d'un nouveau groupe. */
export function newGroupUid(): string {
    return crypto.randomUUID();
}

export class WishlistGroup extends CommonModel<WishlistGroupDTO> {
    public uid!: string;
    public name!: string;
    public priority!: number;
    /** Début de la zone, en PA. */
    public zone_min!: number;
    /** Fin de la zone, en PA ; 0 : sans limite. */
    public zone_x_pa!: number;
    public do_not_bring_back!: boolean;
    public count!: number;

    public constructor(dto?: WishlistGroupDTO) {
        super();
        this.dtoToModel(dto);
    }

    public modelToDto(): WishlistGroupDTO {
        return {
            uid: this.uid,
            name: this.name,
            priority: this.priority,
            zoneMin: this.zone_min,
            zoneXPa: this.zone_x_pa,
            depot: toDepot(this.do_not_bring_back),
            count: this.count
        };
    }

    protected dtoToModel(dto?: WishlistGroupDTO): void {
        if (dto) {
            this.uid = dto.uid;
            this.name = dto.name;
            this.priority = dto.priority;
            this.zone_min = dto.zoneMin ?? 0;
            this.zone_x_pa = dto.zoneXPa;
            this.do_not_bring_back = isDoNotBringBack(dto.depot, dto.priority);
            this.count = dto.count;
        }
    }
}
