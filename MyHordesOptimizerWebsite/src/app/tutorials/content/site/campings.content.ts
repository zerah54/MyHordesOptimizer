import { TutorialPage } from '../../_model/tutorial.model';

export const SITE_CAMPINGS: TutorialPage = {
    title: $localize`Campings`,
    description: $localize`La page Campings de MyHordes Optimizer : préparer un camping massif, répartir les campeurs et calculer leurs chances de survie.`,
    lead: $localize`La page « Campings » de « Ma ville » prépare un camping à plusieurs, nuit après nuit : qui dort où, dans quel ordre, avec quel équipement et avec quelles chances de survie. Seuls les citoyens de la ville peuvent la modifier.`,
    sections: [
        {
            title: $localize`Organisation`,
            items: [
                {
                    title: $localize`Scénarios`,
                    content: $localize`<p>Un scénario est une suite de nuits. Créez-en plusieurs pour comparer des stratégies ; son menu permet de le renommer, de le dupliquer ou de le supprimer.</p>
                        <p>« Retenir pour la ville » désigne le scénario suivi par la ville, marqué d'une étoile. Il ne peut pas être supprimé. Les nuits passées sont communes à tous les scénarios et ne se modifient plus.</p>`
                },
                {
                    title: $localize`Nuits`,
                    content: $localize`<p>Choisissez un jour, puis « Nuit vide » ou « Reprendre la nuit du jour… », qui recopie les lieux et les campeurs de la dernière nuit prévue. Chaque nuit est numérotée : CM1, CM2…</p>
                        <p>Trois cases s'appliquent à toute la nuit :</p>
                        <ul>
                            <li><strong>Nuit</strong> : les campeurs se cachent à partir de 19 h ;</li>
                            <li><strong>Phare</strong> : reprend les chantiers de la ville, et se corrige à la main ;</li>
                            <li><strong>Ville dévastée</strong> : à cocher pour prévoir la dévastation. La case ne se modifie plus quand la ville est déjà dévastée.</li>
                        </ul>`
                },
                {
                    title: $localize`Modifier le plan à plusieurs`,
                    content: $localize`<p>Plusieurs citoyens peuvent modifier le plan en même temps. Chaque modification est enregistrée aussitôt et apparaît chez les autres.</p>`
                }
            ]
        },
        {
            title: $localize`Lieux et campeurs`,
            items: [
                {
                    title: $localize`Ajouter un lieu`,
                    content: $localize`<p>« Ajouter un lieu » cherche une case par bâtiment ou par coordonnées ; les cases les plus favorables sont en premier. Une case ne peut servir qu'à un seul lieu.</p>
                        <p>Chaque lieu tient sur une ligne ; la flèche le déplie pour le modifier. Son menu permet de nommer le groupe, de changer de case ou de supprimer le lieu.</p>`
                },
                {
                    title: $localize`Placer les campeurs`,
                    content: $localize`<ul>
                            <li>glissez un citoyen de « Non placés » vers un lieu, ou choisissez-le dans « Ajouter un campeur… » ;</li>
                            <li>l'ordre des campeurs est leur ordre de cachette : glissez-les pour le changer ;</li>
                            <li>si un autre ordre donne plus de survivants, « Ordre conseillé » le propose et « Appliquer » le met en place.</li>
                        </ul>`
                },
                {
                    title: $localize`Régler un campeur`,
                    content: $localize`<p>Dans un lieu déplié, chaque campeur a ses réglages :</p>
                        <ul>
                            <li>le nombre de campings avant cette nuit, nuits du plan comprises ;</li>
                            <li>le niveau de sa capacité Repos, s'il en a une ;</li>
                            <li>ses objets de camping : ceux de son sac, ou le nombre que vous saisissez ;</li>
                            <li>la tombe et, pour un éclaireur, la tenue de camouflage.</li>
                        </ul>
                        <p>Les campings et le niveau de Repos sont enregistrés sur la fiche du citoyen, et pas seulement dans le plan.</p>`
                },
                {
                    title: $localize`Aménager la case`,
                    content: $localize`<ul>
                            <li>saisissez les améliorations simples et les objets de défense prévus ; l'aménagement est affiché avant et après la journée ;</li>
                            <li>l'aménagement de départ vient de la carte ou des nuits précédentes du plan. Le crayon le corrige ;</li>
                            <li>à 10 améliorations, la case n'en accepte plus : une alerte signale celles en trop ;</li>
                            <li>le nombre de zombies vient de la carte, et se corrige aussi.</li>
                        </ul>`
                },
                {
                    title: $localize`Consignes et lieu prêt`,
                    content: $localize`<p>Un lieu et un campeur peuvent avoir leurs consignes. Pour un lieu, la page en suggère d'après le plan, par exemple qui doit prendre la tombe ou s'il faut finir par les objets de défense : cliquez dessus pour les ajouter.</p>
                        <p>Cochez « Prêt » quand la préparation du lieu est terminée.</p>`
                }
            ]
        },
        {
            title: $localize`Calcul et proposition`,
            items: [
                {
                    title: $localize`Chances de survie`,
                    content: $localize`<p>Chaque campeur a sa chance de survie. Son survol donne la phrase du jeu, puis sa marge ou ce qu'il lui manque pour atteindre son plafond.</p>
                        <p>L'en-tête résume la nuit : survivants attendus, campeurs sous leur plafond, citoyens non placés, places libres et PA de camping. Les objets de camping et de défense prévus sont comparés à ceux des sacs, des coffres, de la banque et de la carte.</p>`
                },
                {
                    title: $localize`Proposer l'équipement`,
                    content: $localize`<p>« Proposer » calcule les améliorations, les objets et les tombes de toute la nuit ; « Proposer l'équipement… », dans le menu d'un lieu, ne porte que sur ce lieu.</p>
                        <ul>
                            <li>« Assurer cette nuit » amène chacun à son plafond pour le moins de PA ;</li>
                            <li>« Préparer la suite » améliore en plus les cases pour les nuits suivantes ;</li>
                            <li>limitez les objets de défense, les objets de camping (au total et par campeur) et les PA.</li>
                        </ul>
                        <p>Le résultat compare avant et après ; rien ne change avant « Appliquer ». L'ordre des campeurs n'est pas revu : appliquez d'abord l'ordre conseillé. Pour toute la nuit, les lieux prêts restent tels quels.</p>`
                }
            ]
        }
    ]
};
