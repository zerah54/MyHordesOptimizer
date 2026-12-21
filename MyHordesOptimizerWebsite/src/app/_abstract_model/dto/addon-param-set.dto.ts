export interface AddonParamSetDTO {
    id: number;
    name: string;
    /** Identifiant d'option de l'addon -> activée */
    parameters: Record<string, boolean>;
    /** Set de styles forum appliqué avec ce set ; null = aucun */
    forumStyleSetId: number | null;
    updatedAt: string;
}

export interface ForumStyleSetDTO {
    id: number;
    name: string;
    /** Règles de style des titres du forum, au format de l'addon : le site ne fait que les conserver */
    rules: unknown[];
    updatedAt: string;
}
