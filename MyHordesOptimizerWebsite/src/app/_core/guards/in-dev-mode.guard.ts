import { inject, Injectable } from '@angular/core';
import { Router, UrlTree } from '@angular/router';

import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class InDevModeGuard {
    private router: Router = inject(Router);

    /**
     * Si l'utilisateur essaie d'accéder à une page qui nécessite d'être en ville, alors il sera redirigé
     *
     * @return {boolean | UrlTree} Vrai en développement, sinon la redirection vers le catalogue des objets.
     */
    public canActivate(): boolean | UrlTree {
        return !environment.production || this.router.parseUrl('/wiki/items');
    }
}
