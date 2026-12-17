/**
 * Pages publiques à référencer : exactement les routes qui portent une description (vérifié par le test).
 * Ce sont les pages prérendues au build (`app.routes.server.ts`), avec les fiches objets.
 */
export const PUBLIC_PATHS: readonly string[] = [
    'wiki/items',
    'wiki/recipes',
    'wiki/buildings',
    'wiki/ruins',
    'wiki/hero-skills',
    'wiki/miscellaneous-info',
    'wiki/private-towns',
    'tools/camping',
    'tools/probabilities',
    'tools/overflow',
    'tools/state-manager',
    'games/minesweeper',
    'games/368-pictos',
    'miscellaneous/irl',
    'tutorials/script-extension/installation',
    'tutorials/script-extension/getting-started',
    'tutorials/script-extension/tools',
    'tutorials/script-extension/wiki',
    'tutorials/script-extension/external-tools',
    'tutorials/script-extension/additional-info',
    'tutorials/script-extension/display',
    'tutorials/script-extension/forum',
    'tutorials/script-extension/alerts',
    'tutorials/site/first-use',
    'tutorials/site/my-town',
    'tutorials/site/tools',
    'tutorials/site/wiki',
    'tutorials/site/directory',
    'tutorials/site/games',
    'tutorials/site/account',
    'tutorials/discord-bot/installation',
    'tutorials/discord-bot/commands'
];
