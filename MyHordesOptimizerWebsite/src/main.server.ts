import 'moment/locale/fr';

import { registerLocaleData } from '@angular/common';
import localeFR from '@angular/common/locales/fr';
import { ApplicationRef } from '@angular/core';
import { bootstrapApplication, BootstrapContext } from '@angular/platform-browser';
import moment from 'moment';

import { AppComponent } from './app/app.component';
import { config } from './app/app.config.server';

registerLocaleData(localeFR);
// Lu dès la construction des services (libellés des objets) : avant qu'AppComponent ne le règle.
moment.locale('fr');

/**
 * Démarrage du prérendu (build uniquement) : pages publiques rendues en français.
 * @param {BootstrapContext} context Contexte fourni par le moteur de rendu.
 * @returns {Promise<ApplicationRef>} Application démarrée.
 */
const bootstrap = (context: BootstrapContext): Promise<ApplicationRef> => bootstrapApplication(AppComponent, config, context);

export default bootstrap;
