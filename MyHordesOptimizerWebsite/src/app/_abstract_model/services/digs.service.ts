import { HttpErrorResponse, HttpResponse, HttpStatusCode } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, Subscriber } from 'rxjs';

import { SnackbarService } from '../../_core/services/snackbar.service';
import { getTown, getUserId } from '../../_core/utilities/localstorage.util';
import { DigDTO } from '../dto/dig.dto';
import { dtoToModelArray, modelToDtoArray } from '../types/_common.class';
import { Dig } from '../types/dig.class';
import { GlobalService } from './_global.service';


@Injectable({ providedIn: 'root' })
export class DigsService extends GlobalService {
    private snackbar: SnackbarService = inject(SnackbarService);

    /** Lit les fouilles de la ville. */
    public getDigs(): Observable<Dig[]>;
    /** Lit les fouilles d'une version passée de la carte ; `null` si elle n'existe plus (compactée). */
    public getDigs(version_id: number): Observable<Dig[] | null>;
    public getDigs(version_id?: number): Observable<Dig[] | null> {
        const version_param: string = version_id === undefined ? '' : `&versionId=${version_id}`;
        const silent_status: number | null = version_id === undefined ? null : HttpStatusCode.NotFound;
        return new Observable((sub: Subscriber<Dig[] | null>) => {
            super.get<DigDTO[]>(this.API_URL + `/Fetcher/MapDigs?townId=${getTown()?.town_id}${version_param}`, undefined, undefined, false, silent_status)
                .subscribe({
                    next: (response: HttpResponse<DigDTO[]>) => {
                        let digs: Dig[] = dtoToModelArray(Dig, response.body);
                        digs = digs.sort((dig_a: Dig, dig_b: Dig) => {
                            if (dig_a.update_info?.update_time?.isBefore(dig_b.update_info.update_time)) return -1;
                            if (dig_a.update_info?.update_time?.isAfter(dig_b.update_info.update_time)) return 1;
                            return 0;
                        });
                        sub.next(digs);
                    },
                    error: (error: HttpErrorResponse) => {
                        if (silent_status !== null && error.status === silent_status) {
                            sub.next(null);
                            sub.complete();
                        } else {
                            sub.error(error);
                        }
                    }
                });
        });
    }

    public deleteDig(dig: Dig): Observable<void> {
        return new Observable((sub: Subscriber<void>) => {
            super.delete<void>(this.API_URL + `/Fetcher/MapDigs?idCell=${dig.cell_id}&diggerId=${dig.digger_id}&day=${dig.day}`)
                .subscribe({
                    next: () => {
                        this.snackbar.successSnackbar($localize`La fouille a bien été supprimée`);
                        sub.next();
                    },
                    error: (error: HttpErrorResponse) => {
                        sub.error(error);
                    }
                });
        });
    }

    public updateDig(digs: Dig[]): Observable<Dig[]> {
        return new Observable((sub: Subscriber<Dig[]>) => {
            super.post<DigDTO[]>(this.API_URL + `/Fetcher/MapDigs?townId=${getTown()?.town_id}&userId=${getUserId()}`, JSON.stringify(modelToDtoArray(digs)))
                .subscribe({
                    next: (response: DigDTO[]) => {
                        this.snackbar.successSnackbar($localize`La fouille a bien été mise à jour`);
                        sub.next(dtoToModelArray(Dig, response));
                    },
                    error: (error: HttpErrorResponse) => {
                        sub.error(error);
                    }
                });
        });
    }
}

