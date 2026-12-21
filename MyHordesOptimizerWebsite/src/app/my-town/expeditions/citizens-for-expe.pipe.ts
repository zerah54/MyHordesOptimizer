import { Pipe, PipeTransform } from '@angular/core';

import { HORDES_IMG_REPO } from '../../_abstract_model/const';
import { Citizen } from '../../_abstract_model/types/citizen.class';
import { CitizenExpedition } from '../../_abstract_model/types/citizen-expedition.class';
import { Expedition } from '../../_abstract_model/types/expedition.class';
import { meetsRequirements } from './expedition-resources.util';
import { getPreRegistered } from './expeditions.utils';


@Pipe({
    name: 'citizensForExpe'
})
export class CitizensForExpePipe implements PipeTransform {
    /** Citoyens pouvant occuper la place (exigences remplies), plus celui qui l'occupe déjà. */
    public transform(all_citizens: Citizen[], expedition_citizen: CitizenExpedition, expedition_day: number, current_day: number, scouts_lair_built: boolean): Citizen[] {
        return all_citizens.filter((citizen: Citizen): boolean => {
            if (citizen.id === expedition_citizen.citizen_id) return true;
            return meetsRequirements(citizen, expedition_citizen, expedition_day, current_day, scouts_lair_built);
        });
    }
}

@Pipe({
    name: 'someHeroicActionNeeded',
    pure: false
})
export class SomeHeroicActionNeededPipe implements PipeTransform {
    public transform(expedition_citizen: CitizenExpedition[]): boolean {
        if (!expedition_citizen) return false;
        return expedition_citizen.some((citizen: CitizenExpedition): boolean => citizen.preinscrit_job !== undefined && citizen.preinscrit_job !== null);
    }
}

@Pipe({
    name: 'formatPreRegistered',
    pure: false
})
export class FormatPreRegisteredPipe implements PipeTransform {
    public transform(expeditions: Expedition[], all_citizen: Citizen[]): string {
        return getPreRegistered(expeditions, all_citizen).map((citizen: Citizen) => {
            if (citizen.job) {
                return `<img src="${HORDES_IMG_REPO}${citizen.job?.value.img}">&nbsp;${citizen.name}`;
            } else {
                return citizen.name;
            }
        }).join(', ');
    }
}
