import { Pipe, PipeTransform } from '@angular/core';

import { StandardColumn } from '../../_abstract_model/interfaces';


/**
 * Impur : `displayed()` peut changer sans que la liste change. La liste précédente est rendue tant que les colonnes
 * affichées sont les mêmes, pour que le tableau ne recompare pas ses colonnes à chaque détection.
 */
@Pipe({
    name: 'ids',
    pure: false
})
export class ColumnIdPipe implements PipeTransform {
    private last: string[] = [];

    public transform(columns: StandardColumn[]): string[] {
        const ids: string[] = columns
            .filter((column: StandardColumn) => !column.displayed || column.displayed())
            .map((column: StandardColumn): string => column.id);
        if (ids.length !== this.last.length || ids.some((id: string, index: number): boolean => id !== this.last[index])) {
            this.last = ids;
        }
        return this.last;
    }
}
