import { HttpResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { AddonParamSetDTO, ForumStyleSetDTO } from '../dto/addon-param-set.dto';
import { GlobalService } from './_global.service';

/** Sets d'options de l'addon et sets de styles du forum enregistrés sur le compte. */
@Injectable({ providedIn: 'root' })
export class AddonParamSetService extends GlobalService {

    public getMine(): Observable<AddonParamSetDTO[]> {
        return this.get<AddonParamSetDTO[]>(`${this.API_URL}/AddonParamSet`).pipe(
            map((response: HttpResponse<AddonParamSetDTO[]>): AddonParamSetDTO[] => response.body ?? [])
        );
    }

    public update(set: AddonParamSetDTO): Observable<AddonParamSetDTO> {
        const body: object = { name: set.name, parameters: set.parameters, forumStyleSetId: set.forumStyleSetId };
        return this.put<AddonParamSetDTO>(`${this.API_URL}/AddonParamSet/${set.id}`, body).pipe(
            map((response: HttpResponse<AddonParamSetDTO>): AddonParamSetDTO => response.body as AddonParamSetDTO)
        );
    }

    public remove(id: number): Observable<void> {
        return this.delete<void>(`${this.API_URL}/AddonParamSet/${id}`).pipe(map((): void => undefined));
    }

    public getMyForumStyleSets(): Observable<ForumStyleSetDTO[]> {
        return this.get<ForumStyleSetDTO[]>(`${this.API_URL}/ForumStyleSet`).pipe(
            map((response: HttpResponse<ForumStyleSetDTO[]>): ForumStyleSetDTO[] => response.body ?? [])
        );
    }

    public updateForumStyleSet(set: ForumStyleSetDTO): Observable<ForumStyleSetDTO> {
        return this.put<ForumStyleSetDTO>(`${this.API_URL}/ForumStyleSet/${set.id}`, { name: set.name, rules: set.rules }).pipe(
            map((response: HttpResponse<ForumStyleSetDTO>): ForumStyleSetDTO => response.body as ForumStyleSetDTO)
        );
    }

    public removeForumStyleSet(id: number): Observable<void> {
        return this.delete<void>(`${this.API_URL}/ForumStyleSet/${id}`).pipe(map((): void => undefined));
    }
}
