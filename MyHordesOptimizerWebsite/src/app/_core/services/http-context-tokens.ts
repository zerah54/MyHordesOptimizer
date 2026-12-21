import { HttpContextToken } from '@angular/common/http';

/**
 * Isolés dans ce fichier neutre (sans dépendre d'aucun service) pour éviter le cycle d'imports
 * _global.service.ts → *-interceptor.service.ts → authentication.service.ts → _global.service.ts.
 */

/** Laisse l'erreur remonter telle quelle, sans message ni tentative de reconnexion */
export const BYPASS_ERROR: HttpContextToken<boolean> = new HttpContextToken(() => false);

/** Comme BYPASS_ERROR, pour ce ou ces statuts : l'abonné les gère et les affiche lui-même */
export const SILENT_ERROR_STATUS: HttpContextToken<number | readonly number[] | null> = new HttpContextToken<number | readonly number[] | null>(() => null);

export const BYPASS_LOADING: HttpContextToken<boolean> = new HttpContextToken(() => false);

/** Appel envoyé sans jeton (l'obtention du jeton elle-même) */
export const SKIP_AUTH: HttpContextToken<boolean> = new HttpContextToken(() => false);

/** L'appel porte un jeton qui vient d'être délivré : un refus (401) ne se corrige pas en le renouvelant, il est affiché */
export const FRESH_TOKEN: HttpContextToken<boolean> = new HttpContextToken(() => false);
