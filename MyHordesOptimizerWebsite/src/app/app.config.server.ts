import { ApplicationConfig, LOCALE_ID, mergeApplicationConfig } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';

import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';

/** Prérendu : toujours en français (pages indexées), la langue de l'utilisateur est appliquée par le client. */
const serverConfig: ApplicationConfig = {
    providers: [
        provideServerRendering(withRoutes(serverRoutes)),
        // XHR conservé au prérendu (avertissement NG02801) : le backend fetch serveur plafonne les réponses à une
        // taille que la liste des objets (2,4 Mo) dépasse, et ce plafond n'est pas configurable publiquement.
        { provide: LOCALE_ID, useValue: 'fr' }
    ]
};

export const config: ApplicationConfig = mergeApplicationConfig(appConfig, serverConfig);
