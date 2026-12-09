import { StatusEnum } from '../../_abstract_model/enum/status.enum';

/** Statut prévu cochable. */
export interface StatusOption {
    key: string;
    label: string;
    img: string;
}

/**
 * Statuts prévus (clés du référentiel de veille) dans l'ordre du jeu, libellés traduits à l'appel.
 * @returns {StatusOption[]} Statuts cochables.
 */
export function statusOptions(): StatusOption[] {
    return [
        { key: 'immune', label: StatusEnum.IMMUNE.label, img: StatusEnum.IMMUNE.img },
        { key: 'terrorised', label: StatusEnum.TERROR.label, img: StatusEnum.TERROR.img },
        { key: 'thirsty', label: StatusEnum.THIRST1.label, img: StatusEnum.THIRST1.img },
        { key: 'dehydrated', label: StatusEnum.THIRST2.label, img: StatusEnum.THIRST2.img },
        { key: 'drugged', label: StatusEnum.DRUGGED.label, img: StatusEnum.DRUGGED.img },
        { key: 'addict', label: StatusEnum.ADDICT.label, img: StatusEnum.ADDICT.img },
        { key: 'infected', label: StatusEnum.INFECTION.label, img: StatusEnum.INFECTION.img },
        { key: 'drunk', label: StatusEnum.DRUNK.label, img: StatusEnum.DRUNK.img },
        { key: 'hungover', label: StatusEnum.HUNGOVER.label, img: StatusEnum.HUNGOVER.img },
        { key: 'wounded', label: $localize`Blessé(e)`, img: StatusEnum.WOUND1.img },
        { key: 'healed', label: StatusEnum.HEALED.label, img: StatusEnum.HEALED.img },
        { key: 'dog', label: $localize`Chien`, img: 'status/status_tamer_watch_1.gif' },
        { key: 'dogSteak', label: $localize`Chien avec steak`, img: 'status/status_tamer_watch_2.gif' },
        { key: 'ghoul', label: $localize`Goule`, img: StatusEnum.GHOUL.img }
    ];
}

/**
 * Libellé d'un statut du plan.
 * @param {string} key Clé du statut.
 * @returns {string} Libellé, la clé si elle est inconnue.
 */
export function statusLabel(key: string): string {
    return statusOptions().find((option: StatusOption): boolean => option.key === key)?.label ?? key;
}
