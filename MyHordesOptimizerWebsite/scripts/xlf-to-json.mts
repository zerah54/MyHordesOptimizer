/**
 * Convertit les traductions XLF (tenues par Crowdin) en JSON pour `loadTranslations` : `main.ts` importe ces JSON,
 * chunks hachés du build, au lieu de télécharger et d'analyser les XLF au démarrage.
 * Lancé par `npm run i18n:json`, avant `ng serve` et `ng build` (scripts npm). Fichiers générés non versionnés.
 */
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {xliff12ToJs} from 'xliff';

const OUTPUT_DIR: string = 'src/i18n/generated';

/** Contenu d'une unité : texte, ou texte et marqueurs d'interpolation. */
type XliffTarget = string | (string | { Standalone: { id: string } })[] | undefined;

const locales: Record<string, string> = JSON.parse(readFileSync('angular.json', 'utf8')).projects.MyHordesOptimizerWebsite.i18n.locales;

mkdirSync(OUTPUT_DIR, {recursive: true});
for (const [locale, file] of Object.entries(locales)) {
    const parsed: { resources: Record<string, Record<string, { target?: XliffTarget }>> } = await xliff12ToJs(readFileSync(file, 'utf8'), {
        captureSpacesBetweenElements: true,
    });
    const translations: Record<string, string> = {};
    for (const [id, unit] of Object.entries(parsed.resources['ng2.template'])) {
        const target: XliffTarget = unit.target;
        if (typeof target === 'string') {
            translations[id] = target;
        } else if (Array.isArray(target)) {
            translations[id] = target
                .map((entry: string | { Standalone: { id: string } }): string => typeof entry === 'string' ? entry : `{{${entry.Standalone.id}}}`)
                .map((entry: string): string => entry.replace('{{', '{$').replace('}}', '}'))
                .join('');
        } else if (target !== undefined) {
            throw new Error(`${file} : unité ${id} illisible : ${JSON.stringify(target)}`);
        }
        // Unité sans <target> : ignorée, son texte source s'affiche
    }
    writeFileSync(`${OUTPUT_DIR}/messages.${locale}.json`, JSON.stringify(translations));
}
