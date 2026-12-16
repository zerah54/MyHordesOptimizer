import moment from 'moment';

import { CauseOfDeathDTO } from '../dto/cause-of-death.dto';
import { CommonModel } from './_common.class';
import { Dictionary } from './_types';

const ADMIN_DEATH_ICON: string = 'emotes/crow.gif';

/** Petite icône par cause de mort (clé : dtype = ref MyHordes) ; Unknown (10) volontairement absent. */
const SMALL_ICONS: Readonly<Record<number, string>> = {
    1: 'pictos/r_dwater.gif',
    2: ADMIN_DEATH_ICON,
    3: 'item/item_cyanure.gif',
    4: 'pictos/r_dhang.gif',
    5: 'pictos/r_doutsd.gif',
    6: 'pictos/r_dcity.gif',
    7: 'pictos/r_ddrug.gif',
    8: 'pictos/r_dinfec.gif',
    9: ADMIN_DEATH_ICON,
    11: 'item/item_poison.gif',
    12: 'pictos/r_cannib.gif',
    13: 'status/status_ghoul.gif',
    14: 'status/status_ghoul.gif',
    15: 'building/small_fleshcage.gif',
    16: 'pictos/r_paques.gif',
    17: 'item/item_trapma.gif',
    18: 'item/item_soul_red.gif',
    19: 'pictos/r_dnucl.gif',
    20: ADMIN_DEATH_ICON,
    21: ADMIN_DEATH_ICON,
    22: 'item/item_pet_dog.gif',
};

export class CauseOfDeath extends CommonModel<CauseOfDeathDTO> {
    private dtype!: number;
    private ref?: string;
    public icon?: string;
    private label?: Dictionary<string>;
    private description?: Dictionary<string>;

    public constructor(dto?: CauseOfDeathDTO) {
        super();
        this.dtoToModel(dto);
    }

    public modelToDto(): CauseOfDeathDTO {
        return {
            dtype: this.dtype,
            ref: this.ref,
            icon: this.icon,
            label: this.label,
            description: this.description,
        };
    }

    /** Libellé localisé de la cause de mort, en nettoyant les libellés au format ICU. */
    public getLabel(): string {
        return this.getLocalized(this.label);
    }

    /** Petite icône de la cause (chemin relatif au dépôt d'images MyHordes), null si aucune. */
    public getSmallIcon(): string | null {
        return SMALL_ICONS[this.dtype] ?? null;
    }

    /** Description localisée de la cause de mort, en nettoyant les descriptions au format ICU. */
    public getDescription(): string {
        return this.getLocalized(this.description);
    }

    protected dtoToModel(dto?: CauseOfDeathDTO): void {
        if (dto) {
            this.dtype = dto.dtype;
            this.ref = dto.ref;
            this.icon = dto.icon;
            this.label = dto.label;
            this.description = dto.description;
        }
    }

    private getLocalized(source?: Dictionary<string>): string {
        const locale: string = moment.locale();
        const raw: string = source?.[locale] ?? source?.['fr'] ?? this.ref ?? '';
        return CauseOfDeath.cleanIcu(raw);
    }

    /**
     * Certains libellés/descriptions MyHordes sont au format ICU MessageFormat
     * (`{ref__icu, select, ... other {...}}`, parfois imbriqué pour le genre).
     * On extrait la dernière branche `other {...}` feuille (le texte non genré) ;
     * un libellé simple est renvoyé tel quel.
     */
    private static cleanIcu(raw: string): string {
        if (!raw) return '';
        if (!raw.includes('select,')) return raw.trim();
        let best: string = '';
        const regex: RegExp = /other\s*\{/g;
        let match: RegExpExecArray | null;
        while ((match = regex.exec(raw)) !== null) {
            const start: number = match.index + match[0].length;
            let depth: number = 1;
            let index: number = start;
            while (index < raw.length && depth > 0) {
                if (raw[index] === '{') depth++;
                else if (raw[index] === '}') {
                    depth--;
                    if (depth === 0) break;
                }
                index++;
            }
            const content: string = raw.substring(start, index).trim();
            if (!content.includes('{')) best = content;
        }
        return best || raw.replace(/\s+/g, ' ').trim();
    }
}
