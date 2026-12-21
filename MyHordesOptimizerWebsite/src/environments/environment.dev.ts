import { FirebaseOptions } from '@firebase/app';

export const environment: Environment = {
    production: true,
    api_url: 'https://api.myhordesoptimizer.fr/dev',
    website_url: 'https://myhordes-optimizer-dev.web.app/',
    myhordes_url: 'https://myhordes.eu/',
    myhordes_app_id: 22,
    // L'app MyHordes n'a qu'une URL de retour publique : le login natif ne ramène pas sur cette instance.
    login_mode: 'Key',
    firebase_config: {
        apiKey: 'AIzaSyB3H--KamQP_FZfFgFgrGXHpaa9msDqp50',
        authDomain: 'myhordes-optimizer-dev.firebaseapp.com',
        projectId: 'myhordes-optimizer-dev',
        storageBucket: 'myhordes-optimizer-dev.appspot.com',
        messagingSenderId: '711281495109',
        appId: '1:711281495109:web:eb6a5d2e2b110a2b12672c'
    },
    sentry_enabled: false
};

interface Environment {
    production: boolean;
    api_url: string;
    website_url: string;
    myhordes_url: string;
    myhordes_app_id: number;
    /** Native : page d'autorisation de MyHordes. Key : saisie de l'identifiant d'app externe. */
    login_mode: 'Native' | 'Key';
    firebase_config: FirebaseOptions;
    /** Envoi des erreurs à Sentry : la prod seulement, ni le local ni le dev ne s'en servent. */
    sentry_enabled: boolean;
}
