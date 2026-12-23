import { TutorialPage } from '../../_model/tutorial.model';

export const SITE_PRE_TOWN: TutorialPage = {
    title: $localize`Pré-villes`,
    description: $localize`Les pré-villes de MyHordes Optimizer : préparer chantiers, veilles et liste de courses à plusieurs, avant d'entrer en ville.`,
    lead: $localize`Une pré-ville permet de préparer une ville à plusieurs avant d'y entrer. Ouvrez « Mes pré-villes » depuis le menu de votre avatar.`,
    sections: [
        {
            items: [
                {
                    title: $localize`Créer une pré-ville`,
                    content: $localize`<p>Donnez-lui un nom, puis « Créer ». Vous en êtes l'organisateur. « Citoyens simulés » fixe le nombre de citoyens fictifs (de 1 à 80) utilisés dans les plans.</p>`
                },
                {
                    title: $localize`Membres et organisateurs`,
                    content: $localize`<ul>
                            <li>« Ajouter un joueur » cherche un joueur et l'ajoute aux membres ; seuls les membres ouvrent la pré-ville ;</li>
                            <li>« Copier le lien » copie son adresse, à envoyer aux membres ;</li>
                            <li>les organisateurs gèrent le nom, le nombre de citoyens simulés, les membres et la liaison à une ville ; ils peuvent nommer d'autres organisateurs. Il en faut toujours au moins un ;</li>
                            <li>chaque membre peut quitter la pré-ville.</li>
                        </ul>`
                },
                {
                    title: $localize`Préparer la ville`,
                    content: $localize`<p>Le bandeau de la pré-ville donne accès aux pages Chantiers, Veilles et Liste de courses. Elles fonctionnent comme celles de « Ma ville », avec des citoyens simulés (voir leurs tutoriels).</p>`
                },
                {
                    title: $localize`Lier à sa ville`,
                    content: $localize`<p>Une fois en ville, un organisateur utilise « Lier à ma ville actuelle ». Un message annonce ce qui sera ajouté et ce qui sera ignoré, puis les préparatifs rejoignent les pages de la ville. La pré-ville passe alors en lecture seule.</p>
                        <p>« Délier » retire de la ville ce qui avait été ajouté : les modifications faites depuis sur ces lignes sont perdues.</p>`
                },
                {
                    title: $localize`Réutiliser une pré-ville`,
                    content: $localize`<p>« Dupliquer », réservé aux organisateurs, crée une copie, non liée et sans les autres membres, à adapter pour une prochaine ville.</p>`
                }
            ]
        }
    ]
};
