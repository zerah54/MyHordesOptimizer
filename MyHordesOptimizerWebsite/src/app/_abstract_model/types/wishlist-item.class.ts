import { ShortWishlistItemDTO } from '../dto/short-wishlist-item.dto';
import { WishlistItemDTO } from '../dto/wishlist-item.dto';
import { WishlistInstruction } from '../enum/wishlist-instruction.enum';
import { CommonModel } from './_common.class';
import { Item } from './item.class';
import { isDoNotBringBack, toDepot } from './wishlist-depot';

export class WishlistItem extends CommonModel<WishlistItemDTO> {
    public item!: Item;
    public count!: number;
    public bank_count!: number;
    public bag_count!: number;
    public bag_citizens: string[] = [];
    /** Quantité totale dans les coffres des citoyens vivants de la ville. */
    public chest_count!: number;
    /** Pseudos des citoyens vivants dont le coffre contient l'objet. */
    public chest_citizens: string[] = [];
    /** Quantité posée sur les cases de la carte (toutes cases de la ville confondues). */
    public map_cell_item_count!: number;
    public priority!: number;
    public do_not_bring_back!: boolean;
    public should_signal!: boolean;
    /** Ce qu'il faut faire de l'objet sur place, null si rien de particulier. */
    public instruction: WishlistInstruction | null = null;
    /** Début de la zone, en PA. */
    public zone_min!: number;
    /** Fin de la zone, en PA ; 0 : sans limite. */
    public zone_x_pa!: number;
    /** Uid du groupe de rattachement, null pour une ligne seule. */
    public group_uid: string | null = null;

    public constructor(dto?: WishlistItemDTO) {
        super();
        this.dtoToModel(dto);
    }

    public modelToDto(): WishlistItemDTO {
        return {
            count: this.count,
            bankCount: this.bank_count,
            item: this.item.modelToDto(),
            priority: this.priority,
            depot: toDepot(this.do_not_bring_back),
            bagCount: this.bag_count,
            bagCitizens: this.bag_citizens,
            chestCount: this.chest_count,
            chestCitizens: this.chest_citizens,
            mapCellItemCount: this.map_cell_item_count,
            zoneMin: this.zone_min,
            zoneXPa: this.zone_x_pa,
            shouldSignal: this.should_signal,
            instruction: this.instruction?.key ?? null,
            groupUid: this.group_uid
        };
    }

    /** Forme attendue par l'écriture de la liste (PUT) : l'objet par son seul identifiant. */
    public toShortDto(): ShortWishlistItemDTO {
        return {
            id: this.item.id,
            priority: this.priority,
            count: this.count,
            depot: toDepot(this.do_not_bring_back),
            zoneMin: this.zone_min,
            zoneXPa: this.zone_x_pa,
            shouldSignal: this.should_signal,
            instruction: this.instruction?.key ?? null,
            groupUid: this.group_uid
        };
    }

    protected dtoToModel(dto?: WishlistItemDTO): void {
        if (dto) {
            this.count = dto.count;
            this.bank_count = dto.bankCount;
            this.item = new Item(dto.item);
            this.priority = dto.priority;
            this.do_not_bring_back = isDoNotBringBack(dto.depot, dto.priority);
            this.should_signal = dto.shouldSignal;
            this.instruction = dto.instruction ? WishlistInstruction.getByKey<WishlistInstruction>(dto.instruction) ?? null : null;
            this.bag_count = dto.bagCount;
            this.bag_citizens = dto.bagCitizens ?? [];
            this.chest_count = dto.chestCount;
            this.chest_citizens = dto.chestCitizens ?? [];
            this.map_cell_item_count = dto.mapCellItemCount;
            this.zone_min = dto.zoneMin ?? 0;
            this.zone_x_pa = dto.zoneXPa;
            this.group_uid = dto.groupUid ?? null;
        }
    }
}
