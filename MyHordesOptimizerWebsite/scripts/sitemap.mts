/**
 * Génère `sitemap.xml` dans le build, depuis les pages prérendues (`prerendered-routes.json`). Lancé après `ng build`.
 * Toujours en URL de prod : le site de dev est exclu de l'indexation (`X-Robots-Tag` dans firebase.json).
 */
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const DIST: string = 'dist/MyHordesOptimizerWebsite';
const SITE_URL: string = 'https://myhordes-optimizer.web.app/';

const ROUTES_FILE: string = `${DIST}/prerendered-routes.json`;

if (!existsSync(ROUTES_FILE)) {
    throw new Error(`${ROUTES_FILE} absent : lancer un build de production ou de staging (prérendu) avant le sitemap.`);
}
const routes: string[] = Object.keys((JSON.parse(readFileSync(ROUTES_FILE, 'utf-8')) as { routes: Record<string, unknown> }).routes);
const urls: string = routes.sort()
    .map((route: string): string => `    <url><loc>${new URL(route.replace(/^\//, ''), SITE_URL).href}</loc></url>`)
    .join('\n');
writeFileSync(`${DIST}/browser/sitemap.xml`, `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
console.log(`sitemap.xml : ${routes.length} pages`);
