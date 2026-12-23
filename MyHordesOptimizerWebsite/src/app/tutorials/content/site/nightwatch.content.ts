import { TutorialPage } from '../../_model/tutorial.model';

export const SITE_NIGHTWATCH: TutorialPage = {
    title: $localize`Veilles`,
    description: $localize`La page Veilles de MyHordes Optimizer : choisir les veilleurs, répartir leur équipement et comparer le plan à la réalité.`,
    lead: $localize`La page « Veilles » de « Ma ville » prépare les nuits de veille : qui veille, avec quel équipement, pour quelle défense et à quel risque. Seuls les citoyens de la ville peuvent la modifier.`,
    sections: [
        {
            title: $localize`Organisation`,
            items: [
                {
                    title: $localize`Scénarios`,
                    content: $localize`<p>Un scénario couvre plusieurs nuits, jusqu'au dernier jour à défendre. Créez-en plusieurs pour comparer des stratégies : chacun se renomme, se duplique ou se supprime, et son dernier jour se change.</p>
                        <p>« Retenir pour la ville » désigne le scénario suivi par la ville ; il s'ouvre par défaut.</p>`
                },
                {
                    title: $localize`Attaque et chantiers`,
                    content: $localize`<p>La défense de la ville tient compte des chantiers prévus : la veille s'appuie sur la proposition effective du jour de la page Chantiers, ou sur une autre que vous choisissez.</p>
                        <p>L'attaque est celle estimée pour le jour. Vous pouvez en saisir une autre, ou autoriser un débordement.</p>`
                },
                {
                    title: $localize`Modifier un plan à plusieurs`,
                    content: $localize`<p>Une seule personne modifie une proposition à la fois. Si quelqu'un la modifie déjà, un bandeau donne son nom ; « Prendre la main » vous la transfère, et cette personne en est prévenue. Les modifications sont enregistrées automatiquement.</p>`
                }
            ]
        },
        {
            title: $localize`Onglets`,
            items: [
                {
                    title: $localize`Simulation`,
                    content: $localize`<p>Le tableau montre toutes les nuits du scénario : un citoyen par ligne, un jour par colonne. Cochez qui veille chaque nuit ; chaque jour indique s'il est couvert, ou combien de veilleurs il manque.</p>
                        <p>Chaque jour a aussi ses postes de défense et son stuff. Le stock part de la banque et se corrige à la main ; le stock restant se reporte d'un jour à l'autre.</p>`
                },
                {
                    title: $localize`Plan`,
                    content: $localize`<p>Le détail d'une nuit. Pour chaque veilleur : son sac, ses statuts prévus et une note, puis sa défense, ses chances de survie, ses risques de blessure et de terreur, et la phrase que le jeu devrait afficher.</p>
                        <ul>
                            <li>« Stuff à répartir » liste les objets pas encore attribués ;</li>
                            <li>« Copier le stuff » et « Coller le stuff » reprennent l'équipement d'un veilleur pour un autre ;</li>
                            <li>une alerte signale un sac trop plein, trop d'encombrants ou trop de veilleurs ;</li>
                            <li>l'en-tête résume la défense, la marge contre l'attaque et les risques d'avoir au moins un mort, un blessé ou un terrorisé.</li>
                        </ul>`
                },
                {
                    title: $localize`Bilan`,
                    content: $localize`<p>Les objets nécessaires à la veille, comparés à ce qui est dans les sacs, les coffres, en banque et dans le désert, avec ce qu'il reste à trouver. Le bilan ajoute le coût en réparations, en piles et en eau, et ce que consomment les chantiers du jour.</p>`
                },
                {
                    title: $localize`Soir de veille`,
                    content: $localize`<p>Le soir venu, cet onglet compare le prévu et le réel pour chaque veilleur : sac, défense, survie, objets manquants ou en trop, statuts manquants. « À contacter » liste ceux à relancer. La comparaison porte sur la proposition retenue du jour, et dépend de la fraîcheur des sacs enregistrés dans MyHordes Optimizer.</p>`
                }
            ]
        },
        {
            title: $localize`Partage`,
            items: [
                {
                    title: $localize`Copier le plan au format forum`,
                    content: $localize`<p>Le bouton de partage copie le programme de la nuit affichée : l'équipement et les consignes de chaque veilleur, et la phrase du jeu à vérifier.</p>`
                }
            ]
        }
    ]
};
