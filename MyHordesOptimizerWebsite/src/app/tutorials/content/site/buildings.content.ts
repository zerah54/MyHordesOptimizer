import { TutorialPage } from '../../_model/tutorial.model';

export const SITE_BUILDINGS: TutorialPage = {
    title: $localize`Chantiers`,
    description: $localize`La page Chantiers de MyHordes Optimizer : préparer le programme du jour, répartir les PA et donner des consignes aux citoyens.`,
    lead: $localize`La page « Chantiers » de « Ma ville » prépare le programme de construction de chaque jour : les chantiers à faire, les PA et les ressources nécessaires, la défense obtenue et les consignes de chacun. Les propositions ne sont visibles que des citoyens de la ville.`,
    sections: [
        {
            title: $localize`Propositions`,
            items: [
                {
                    title: $localize`Créer une proposition`,
                    content: $localize`<p>Choisissez le jour, puis « Proposition ». Un jour peut avoir plusieurs propositions, pour comparer des plans. Le menu de chacune permet de :</p>
                        <ul>
                            <li>la renommer, la dupliquer ou la supprimer ;</li>
                            <li>« Copier depuis le jour… » : reprendre le budget ou les programmes d'un autre jour dans la proposition affichée ;</li>
                            <li>« Copier vers le jour… » : créer une nouvelle proposition un autre jour ; les chantiers déjà construits ne sont pas repris.</li>
                        </ul>`
                },
                {
                    title: $localize`Proposition effective`,
                    content: $localize`<p>« Rendre effective pour ce jour » désigne la proposition que la ville suit. C'est elle que lisent les citoyens, l'extension, la page Veilles et le simulateur de débordement.</p>
                        <p>Pour un jour à venir, « Jours précédents » choisit la proposition retenue pour chaque jour d'ici là : le calcul part de ce qu'elles auront construit.</p>`
                },
                {
                    title: $localize`Modifier à plusieurs`,
                    content: $localize`<p>Une seule personne modifie une proposition à la fois. Si quelqu'un la modifie déjà, un bandeau donne son nom ; « Prendre la main » vous la transfère, et cette personne en est prévenue. Les modifications sont enregistrées automatiquement.</p>
                        <p>Un jour passé est en lecture seule. L'adresse de la page mène au jour et à la proposition affichés : vous pouvez la partager avec la ville.</p>`
                }
            ]
        },
        {
            title: $localize`Programme`,
            items: [
                {
                    title: $localize`Choisir les chantiers`,
                    content: $localize`<p>L'arbre des chantiers coche ce que l'on veut construire ; cocher un chantier demande aussi ses parents. La recherche, « Débloqués seulement », « Masquer construits », « Réparations » et la ressource requise réduisent la liste. Le tri « Déf / PA » place en tête les chantiers les plus rentables.</p>`
                },
                {
                    title: $localize`Ordonner les étapes`,
                    content: $localize`<ul>
                            <li>glissez les étapes pour les ordonner ;</li>
                            <li>chaque étape se termine, ou s'arrête avec « Laisser à N PA » pour finir plus tard ;</li>
                            <li>un chantier abîmé se répare entièrement, jusqu'à un nombre de PV, ou juste assez pour passer la nuit ;</li>
                            <li>une étape peut porter une note, et une consigne libre peut s'intercaler entre deux étapes ;</li>
                            <li>si la ville a des bannis, ils ont leur propre programme.</li>
                        </ul>`
                },
                {
                    title: $localize`Évolutions votées`,
                    content: $localize`<p>Indiquez le chantier voté ce soir et son niveau : la défense gagnée dès la nuit est comptée quand l'évolution s'applique avant l'attaque.</p>`
                },
                {
                    title: $localize`Ressources`,
                    content: $localize`<p>Le tableau compare le besoin du programme au stock en banque, dans les sacs, dans les coffres et sur la carte. « Envoyer les manques à la liste de courses » y ajoute ce qui manque en banque.</p>`
                }
            ]
        },
        {
            title: $localize`PA et consignes`,
            items: [
                {
                    title: $localize`Budget de PA`,
                    content: $localize`<p>Le budget additionne les PA disponibles et retire ceux des chantiers, des maisons et des consignes. En mode « Simple », choisissez les PA de base communs (B6 ou B7) et cochez les ouvriers ; en mode « Détaillé », les PA de chaque citoyen se règlent un par un. Bannis et non-bannis sont comptés à part.</p>
                        <p>« Valider le budget » fige les chiffres du moment : la page montre ensuite l'écart avec ce budget validé.</p>`
                },
                {
                    title: $localize`Consignes aux citoyens`,
                    content: $localize`<ul>
                            <li>une consigne s'adresse à tous ou à certains citoyens : améliorer sa maison, travaux personnels, action (atelier, cuisine…), réparer des objets ou texte libre ;</li>
                            <li>filtrez les citoyens, cochez-les, puis ajoutez la même consigne à tous ceux qui sont cochés ;</li>
                            <li>la case devant une consigne indique qu'elle est faite ; certaines sont relevées dans les données du citoyen ;</li>
                            <li>chacun retrouve ses consignes dans la fenêtre « Mon programme » de l'extension.</li>
                        </ul>`
                }
            ]
        },
        {
            title: $localize`Défense et partage`,
            items: [
                {
                    title: $localize`Attaque et défense`,
                    content: $localize`<p>La page compare l'attaque estimée à la défense de la nuit, et affiche ce qu'il reste à couvrir. L'attaque et le débordement autorisé se saisissent à la main si besoin.</p>
                        <ul>
                            <li>« Défense hors chantiers » : ajoutez les sources que le calcul ne connaît pas ;</li>
                            <li>« Pertes prévues cette nuit » : indiquez un chantier que vous laissez détruire ; il compte pour l'attaque de cette nuit, puis disparaît le lendemain.</li>
                        </ul>`
                },
                {
                    title: $localize`Valeurs des objets`,
                    content: $localize`<p>« Valeurs des objets » fixe, pour toute la ville, combien de PA vaut chaque objet dans le budget.</p>`
                },
                {
                    title: $localize`Partager sur le forum`,
                    content: $localize`<p>Le bouton de partage copie au format forum le budget ou le programme, avec les ressources nécessaires si vous le souhaitez. Une version « sans ping » permet de relire le programme avant de l'envoyer.</p>`
                }
            ]
        }
    ]
};
