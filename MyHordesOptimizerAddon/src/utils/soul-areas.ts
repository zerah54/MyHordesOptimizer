/** Case d'ancrage d'une zone d'âmes, relative à la ville. */
export interface SoulAnchor {
    x: number;
    y: number;
}

/**
 * Lit les marqueurs `.soul-area` de la page des portes (carte entière : colonne = 1 + x - x0, ligne = 1 + y1 - y).
 * @param root Racine de recherche.
 * @param town_x X absolu de la ville.
 * @param town_y Y absolu de la ville.
 * @returns Les ancres relatives à la ville, ou null tant que la grille de la carte (rendue après coup par le jeu) est absente.
 */
export function readSoulAnchors(root: ParentNode, town_x: number, town_y: number): SoulAnchor[] | null {
    if (root.querySelector('.zone-grid .zone') === null) {
        return null;
    }
    const anchors: SoulAnchor[] = [];
    root.querySelectorAll<HTMLElement>('.soul-area').forEach((soul_area: HTMLElement): void => {
        const style: CSSStyleDeclaration | undefined = soul_area.parentElement?.style;
        const column: number = parseInt(style?.gridColumnStart ?? '', 10);
        const row: number = parseInt(style?.gridRowStart ?? '', 10);
        if (!isNaN(column) && !isNaN(row)) {
            anchors.push({ x: column - 1 - town_x, y: town_y + 1 - row });
        }
    });
    return anchors;
}

/**
 * Vrai pour un chaman de métier, ou de rôle (seul un chaman voit les marqueurs `.soul-area`).
 * @param job_uid Uid du métier du joueur.
 * @param root Racine de recherche.
 */
export function isShaman(job_uid: string | null | undefined, root: ParentNode): boolean {
    return job_uid === 'shaman' || root.querySelector('.soul-area') !== null;
}
