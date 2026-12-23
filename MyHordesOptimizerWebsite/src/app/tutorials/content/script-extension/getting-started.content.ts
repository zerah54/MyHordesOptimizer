import { TutorialPage } from '../../_model/tutorial.model';
import { DISCORD_SERVER_URL, externalLink } from '../links';

const discord_link: string = externalLink(DISCORD_SERVER_URL, $localize`serveur Discord`);

export const SCRIPT_EXTENSION_GETTING_STARTED: TutorialPage = {
    title: $localize`Prise en main`,
    lead: $localize`Tout passe par le bouton MyHordes Optimizer ajouté au bandeau du jeu : les options, le Wiki, les outils et les informations sur les versions.`,
    sections: [
        {
            items: [
                {
                    title: $localize`Le bouton et son panneau`,
                    content: $localize`<p>Le bouton se trouve dans le bandeau en haut des pages de MyHordes. Au survol, il ouvre le panneau ; sur un écran tactile, appuyez dessus, et refermez le panneau avec la croix.</p>
                        <p>En haut du panneau, le lien « Site web » ouvre ce site. En dessous : les boutons « Wiki » et « Outils », qui ouvrent une fenêtre à onglets par-dessus le jeu (voir les tutoriels du même nom), les paramètres et les informations.</p>`
                },
                {
                    title: $localize`L'identifiant externe pour les apps`,
                    content: $localize`<p>MyHordes Optimizer a besoin de votre identifiant externe pour les apps. Il est lu automatiquement dans vos réglages MyHordes. S'il n'a pas pu l'être, le panneau affiche « Vous devez posséder un ID externe pour les apps » et vous demande de le créer ou de le saisir.</p>
                        <ul>
                            <li>Pour le créer : « Votre âme » &gt; « Réglages » &gt; « Avancés » &gt; « Applications externes » ;</li>
                            <li>pour le changer ensuite : dans le panneau, « Modifier mon ID externe pour les apps ». Un champ vide le supprime.</li>
                        </ul>
                        <p>Tant qu'il manque, le Wiki, les outils et les options ne sont pas proposés.</p>`
                },
                {
                    title: $localize`Les paramètres`,
                    content: $localize`<ul>
                            <li>Cocher une option coche aussi toutes ses sous-options ; la décocher les décoche.</li>
                            <li>La case d'une option qui a des sous-options est cochée, vide ou partielle, selon ce qui est coché dedans.</li>
                            <li>Sur ordinateur, les sous-options s'affichent au survol de l'option, même décochée. Sur mobile, un appui sur le libellé d'une option ouvre ou ferme ses sous-options ; la case, elle, coche l'option.</li>
                            <li>« Tout cocher » active toutes les options d'un coup.</li>
                            <li>Le bouton « Aide » d'une option affiche son explication, le bouton « Configurer » ses réglages quand elle en a (styles du forum).</li>
                            <li>Les options cochées sont enregistrées dans votre navigateur. Pour les retrouver ailleurs, enregistrez-les dans un set d'options (voir ci-dessous).</li>
                            <li>La langue de MyHordes Optimizer est celle de la page MyHordes.</li>
                        </ul>`
                },
                {
                    title: $localize`Les sets d'options`,
                    content: $localize`<p>Un set d'options garde tous vos réglages sous un nom, sur votre compte MyHordes Optimizer : vous le retrouvez sur vos autres appareils et navigateurs.</p>
                        <ul>
                            <li>la liste « Sets d'options », dans les paramètres, choisit et applique un set. Le choix est mémorisé pour chaque navigateur ;</li>
                            <li>« (modifié) » signale que vos options ne correspondent plus au set : « Réappliquer » revient au set, « Enregistrer » le met à jour ;</li>
                            <li>un set se crée à partir des options du moment, se renomme et se supprime ;</li>
                            <li>« Styles forum » associe un set de styles du forum, appliqué en même temps (voir le tutoriel « Forum »).</li>
                        </ul>
                        <p>Les sets se renomment et se suppriment aussi sur le site, dans l'onglet « Options de l'addon » de votre profil.</p>`
                },
                {
                    title: $localize`Les informations`,
                    content: $localize`<ul>
                            <li><strong>Notes de version</strong> : ce qui a changé dans la version installée, avec un lien vers les versions plus anciennes. Une pastille violette sur le bouton signale des notes pas encore lues ; un bandeau les annonce après chaque mise à jour.</li>
                            <li><strong>Mise à jour disponible</strong> : n'apparaît que si une version plus récente existe, avec une pastille rose sur le bouton. Le lien mène à la page de mise à jour de votre extension ou de votre script.</li>
                            <li><strong>Des bugs ? Des idées ?</strong> : lien vers le ${discord_link}:link: de MyHordes Optimizer.</li>
                            <li><strong>Modifier mon ID externe pour les apps</strong> : voir plus haut.</li>
                        </ul>
                        <p>En cas d'erreur de communication avec MyHordes Optimizer, le message indique la version installée et la version à jour.</p>`
                }
            ]
        }
    ]
};
