import { signal, WritableSignal } from '@angular/core';

import { StandardColumn } from '../../_abstract_model/interfaces';
import { ColumnIdPipe } from './column-id.pipe';

describe('ColumnIdPipe', (): void => {
    it('rend la même liste tant que les colonnes affichées ne changent pas', (): void => {
        const shown: WritableSignal<boolean> = signal(true);
        const columns: StandardColumn[] = [
            { id: 'name', header: '' },
            { id: 'count', header: '', displayed: (): boolean => shown() }
        ];
        const pipe: ColumnIdPipe = new ColumnIdPipe();

        const first: string[] = pipe.transform(columns);
        expect(pipe.transform(columns)).toBe(first);

        shown.set(false);
        expect(pipe.transform(columns)).toEqual(['name']);
    });
});
