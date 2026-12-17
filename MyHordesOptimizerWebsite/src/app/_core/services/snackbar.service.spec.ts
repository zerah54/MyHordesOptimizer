import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { vi } from 'vitest';

import { SnackbarService } from './snackbar.service';

describe('SnackbarService', (): void => {
    it('persistentActionSnackbar opens an information snackbar without duration and returns the ref', (): void => {
        const ref: object = {};
        const open: ReturnType<typeof vi.fn> = vi.fn().mockReturnValue(ref);
        TestBed.configureTestingModule({ providers: [{ provide: MatSnackBar, useValue: { open } }] });

        const result: unknown = TestBed.inject(SnackbarService).persistentActionSnackbar('msg', 'Recharger');

        expect(result).toBe(ref);
        expect(open).toHaveBeenCalledWith('msg', 'Recharger', { panelClass: 'snackbar-information' });
    });
});
