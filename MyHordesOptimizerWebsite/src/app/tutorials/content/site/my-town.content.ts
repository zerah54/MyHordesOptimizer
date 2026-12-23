import { TutorialPage } from '../../_model/tutorial.model';

export const SITE_MY_TOWN: TutorialPage = {
    title: $localize`Ma ville`,
    description: $localize`Les pages « Ma ville » : carte, banque, citoyens, statistiques, liste de courses et expéditions de votre ville.`,
    lead: $localize`Les pages de « Ma ville » rassemblent ce que la ville sait d'elle-même : carte, banque, citoyens, statistiques, liste de courses, expéditions, chantiers, veilles et campings. Elles apparaissent dans le menu quand vous êtes connecté et incarné dans une ville. Les pages Chantiers, Veilles et Campings ont leur propre tutoriel.`,
    sections: [
        {
            title: $localize`Avant de commencer`,
            items: [
                {
                    title: $localize`D'où viennent les données`,
                    content: $localize`<ul>
                            <li><strong>Le bouton « Mettre à jour »</strong> de l'en-tête lit votre ville dans l'API de MyHordes et l'enregistre dans MyHordes Optimizer. Il ne met à jour que MyHordes Optimizer : Gest'Hordes, Fata Morgana et Zen Hordes se mettent à jour depuis l'extension. La page affichée se recharge d'elle-même dès que MyHordes Optimizer est à jour.</li>
                            <li><strong>L'extension</strong> envoie, depuis les pages du jeu, ce que l'API ne donne pas (voir les tutoriels de l'extension).</li>
                            <li><strong>Les saisies</strong> faites sur le site par les citoyens de la ville.</li>
                        </ul>
                        <p>Une icône d'ancienneté accompagne la plupart des données : son survol indique qui les a mises à jour et quand.</p>`
                },
                {
                    title: $localize`Réglages mémorisés`,
                    content: $localize`<p>Vos choix d'affichage (options de la carte, affichage de la banque et des citoyens, mode édition…) sont mémorisés dans votre navigateur, pour toutes vos villes.</p>`
                }
            ]
        },
        {
            title: $localize`Carte`,
            items: [
                {
                    title: $localize`Se déplacer`,
                    content: $localize`<ul>
                            <li>Zoom : boutons − et +, Ctrl + molette, ou pincement sur un écran tactile ; « Ajuster à l'écran » affiche toute la carte ;</li>
                            <li>« Ma position » centre la carte sur votre case ;</li>
                            <li>glissez la carte à la souris pour la déplacer ;</li>
                            <li>en zoom réduit, seul le coin bas droite des cases reste affiché ; en zoom fort, l'illustration des bâtiments apparaît.</li>
                        </ul>`
                },
                {
                    title: $localize`Chercher et repérer`,
                    content: $localize`<p>« Chercher sur la carte… » met en valeur les cases d'un objet au sol, d'un bâtiment ou d'un citoyen. Le bouton « + » du résultat l'ajoute au repérage.</p>
                        <p>« Repérer », dans « Affichage », garde en évidence plusieurs objets (un par un ou par groupe), bâtiments et citoyens, jusqu'à « Effacer ». Le repérage est mémorisé dans votre navigateur.</p>`
                },
                {
                    title: $localize`Historique de la carte`,
                    content: $localize`<p>Le sélecteur en haut de la page affiche la carte d'un jour passé ou, pour le jour le plus récent, une version précédente. Une carte passée est en lecture seule.</p>`
                },
                {
                    title: $localize`Types de carte`,
                    content: $localize`<p>Le type de carte, dans la barre d'outils sur grand écran ou dans « Affichage » sinon, choisit ce que représente la couleur des cases ; la légende de « Affichage » suit le type choisi :</p>
                        <ul>
                            <li><strong>Fouilles</strong> : les fouilles restantes estimées, en « Moyenne » ou au « Maximum ». La légende reprend les paliers du jeu : zone épuisée (0), presque épuisée (1 à 2), à moitié vide (3 à 6), abondante (7 et plus) ;</li>
                            <li><strong>Danger</strong> : le niveau de danger, seulement pour les cases visitées aujourd'hui ; les autres sont grisées. La légende reprend les termes du jeu : aucun zombie, zombies isolés (1 à 2), meute (3 à 5), horde (6 et plus) ;</li>
                            <li><strong>Balisage</strong> : le niveau de balisage relevé par un éclaireur (secteur peu connu, partiellement repéré, connu, totalement balisé), connu seulement pour les cases mises à jour par un éclaireur avec l'extension ; les autres sont grisées. Le coin bas droite montre les zombies, ou l'estimation d'un éclaireur quand elle est plus récente ;</li>
                            <li><strong>Décharge</strong> : le nombre d'objets au sol ou la défense qu'ils apporteraient à la décharge, selon le mode d'affichage. Pour la défense, vous pouvez compter les animaux comme découpés, les armes à piles comme chargées et les armes à eau comme remplies.</li>
                        </ul>`
                },
                {
                    title: $localize`Fouilles restantes`,
                    content: $localize`<p>MyHordes Optimizer tient pour chaque case une estimation de ce qu'il reste à trouver, en moyenne et au maximum :</p>
                        <ul>
                            <li>une case <strong>vue épuisée</strong> (par l'API, la note « zone épuisée » du jeu, un fouineur ou une saisie) passe à 0 et est hachurée ;</li>
                            <li>le <strong>niveau d'abondance</strong> relevé par un fouineur ramène l'estimation dans la fourchette du jeu ;</li>
                            <li>chaque <strong>fouille réussie</strong> enregistrée la fait baisser ;</li>
                            <li>chaque nuit, la <strong>régénération</strong> la fait remonter selon la direction du vent (connue grâce au scrutateur) et le niveau du scrutateur ; une case vue épuisée reste hachurée tant que personne n'a constaté qu'elle s'est remplie ;</li>
                            <li>une case vue vide puis retrouvée pleine prouve une régénération : l'estimation est recalculée en conséquence ;</li>
                            <li>une <strong>excavation</strong> de fouineur remplit la case (icône de fouineur, si le coin « Zone excavée » est affiché).</li>
                        </ul>
                        <p>« Maximum » est la valeur la plus haute possible, « Moyenne » la plus probable.</p>`
                },
                {
                    title: $localize`Lire une case`,
                    content: $localize`<ul>
                            <li>Un carré marque chaque bâtiment ; par-dessus, une icône signale un bâtiment enseveli ou une ruine explorable, et une pastille un plan à récupérer (peu commun à moins de 10 km, rare au-delà). Le nombre de tas restant à déblayer d'un bâtiment enseveli est toujours affiché en bas à droite de son icône. Un bâtiment vide est atténué ;</li>
                            <li>un repère signale votre case ; la ligne et la colonne de la case choisie sont surlignées ;</li>
                            <li>au survol, une bulle résume la case : zombies (et estimation d'un éclaireur), zombies tués, points de contrôle, relevés des métiers, passages d'un éclaireur, zone excavée, citoyens, objets au sol et date de mise à jour.</li>
                        </ul>`
                },
                {
                    title: $localize`Coins des cases`,
                    content: $localize`<p>Dans « Affichage », « Coins des cases » choisit l'information de chacun des quatre coins, pour le type de carte affiché. Le réglage se présente comme une case coupée en quatre : cliquez sur le quart du coin à changer, puis choisissez dans la liste : note, citoyens présents, points de contrôle, zombies (en italique quand c'est l'estimation d'un éclaireur plus récente), zombies tués, fouilles restantes, fouilles réussies enregistrées, zone excavée, objets au sol, distance en km ou en PA, ancienneté de la mise à jour. « Réinitialiser » rétablit la disposition d'origine.</p>`
                },
                {
                    title: $localize`Zones du scrutateur et zones en distance`,
                    content: $localize`<ul>
                            <li><strong>Afficher les zones du scrutateur</strong> : trace la limite entre les zones de régénération ;</li>
                            <li><strong>Afficher les zones en distance</strong> : « Ajouter une zone » trace la limite d'une distance en km ou en PA (en PA, « Aller / Retour » divise la distance par deux). Chaque zone a sa couleur et son style de trait. « Objets à compter » affiche la quantité au sol des objets choisis dans la zone. Une zone se modifie ou se retire à tout moment.</li>
                        </ul>`
                },
                {
                    title: $localize`Thème de la carte`,
                    content: $localize`<p>« Thème de la carte », dans « Affichage », change les couleurs de la carte. « Gérer mes thèmes » ouvre votre profil, où vous créez les vôtres.</p>`
                },
                {
                    title: $localize`Menu d'une case`,
                    content: $localize`<p>Un clic droit (ou un appui long) sur une case ouvre un menu :</p>
                        <ul>
                            <li>« Ajouter une zone d'âme » et « Retirer la zone d'âme » : les zones d'âme sont communes à toute la ville. L'extension d'un chaman peut aussi les envoyer ;</li>
                            <li>« M'afficher ici » et « Retirer ma position » : seulement en chaos ou en ville dévastée, quand MyHordes ne donne plus les positions.</li>
                        </ul>`
                },
                {
                    title: $localize`Tracés`,
                    content: $localize`<p>Le bouton « Tracés » ouvre la liste des tracés de la ville, réservée à ses citoyens, vivants ou morts (il n'apparaît pas en observant la ville d'un autre) : les tracés de MyHordes Optimizer, rangés par expédition du jour, sans expédition et jours précédents, puis les itinéraires « Créés dans MyHordes » (relus à chaque mise à jour, effacés chaque nuit).</p>
                        <ul>
                            <li>l'œil masque ou affiche un tracé sur la carte ; sa couleur se change pour vous seul, ou pour toute la ville avec « Changer pour tous » si vous pouvez le modifier ;</li>
                            <li>un clic sur un tracé ouvre sa fiche : départ, arrivée, longueur, auteur, visibilité et expéditions qui le suivent ;</li>
                            <li>sur la fiche d'un itinéraire créé dans MyHordes, « Copier dans MHO » en fait un tracé de MyHordes Optimizer : modifiable, liable à une expédition et gardé après la nuit ;</li>
                            <li>« Nouveau tracé » : chaque clic sur la carte ajoute une destination, le chemin entre deux clics suit le « Meilleur potentiel », « Le plus direct (en L) » ou les « Objets repérés » (le plus court chemin qui en traverse le plus). Échap retire la dernière destination ; un clic droit (ou un appui long) sur une case du tracé retire tout ce qui suit ;</li>
                            <li>donnez-lui un nom et une couleur, choisissez qui le voit et qui peut le modifier, puis « Enregistrer ». Un tracé lié à une expédition reste visible de toute la ville ;</li>
                            <li>un tracé est « En préparation » ou « Prêt » ; lié à une expédition, il suit l'état de celle-ci ;</li>
                            <li>en modification, « Recalculer le chemin » garde les destinations et refait le chemin avec le potentiel du jour ;</li>
                            <li>« Dupliquer » copie un tracé, « Tout masquer » les cache tous ;</li>
                            <li>pendant la saisie, la liste des destinations montre aussi les cases à consignes des expéditions du jour qui suivent le tracé, et celles qu'il ne traverse plus (« Hors tracé »).</li>
                        </ul>`
                },
                {
                    title: $localize`Consignes d'expédition`,
                    content: $localize`<ul>
                            <li>une pastille signale les cases qui portent des consignes des expéditions du jour : le nombre de consignes, de la couleur du tracé suivi (grise pour une expédition sans tracé). Elle disparaît avec le tracé quand vous le masquez ;</li>
                            <li>au survol, l'infobulle montre les consignes qui vous concernent (celles de toute votre expédition et les vôtres), puis résume les autres ;</li>
                            <li>le détail de la zone (clic) les liste toutes : les vôtres se cochent, chacune se modifie, et « Ajouter une consigne ici » propose les expéditions du jour, celles dont le tracé passe par la case en tête ;</li>
                            <li>la fiche d'un tracé indique le nombre de consignes posées sur ses cases.</li>
                        </ul>`
                },
                {
                    title: $localize`Consulter et mettre à jour une zone`,
                    content: $localize`<p>Un clic sur une case ouvre son détail ; « Consulter et mettre à jour la zone » ouvre la fenêtre complète de la zone, pour lire ses informations et les modifier :</p>
                        <ul>
                            <li><strong>Cellule</strong> : zombies, zombies tués, « Zone épuisée », relevés des métiers (abondance du fouineur, exploration et passages de l'éclaireur, et leurs radars sur les cases voisines), objets au sol ;</li>
                            <li><strong>Bâtiment</strong> : nombre de tas d'un bâtiment enseveli, « Bâtiment vide », objets trouvables, plans inhabituels, rares et très rares déjà sortis d'une ruine explorable et, pour un bâtiment enseveli, les bâtiments possibles à cette distance ;</li>
                            <li><strong>Citoyens</strong> : citoyens présents, leur sac et leurs actions héroïques ;</li>
                            <li><strong>Notes</strong> : une note sur la case, visible par toute la ville (c'est celle du coin « Note ») ;</li>
                            <li><strong>Fouilles</strong> : fouilles réussies et totales de chaque citoyen, jour par jour.</li>
                        </ul>
                        <p>« Enregistrer » envoie tout, la fenêtre reste ouverte. « Fermer » sans enregistrer abandonne les modifications.</p>`
                },
                {
                    title: $localize`Camping sur une case`,
                    content: $localize`<p>Le bloc « Camping » du détail d'une case calcule les chances de plusieurs campeurs :</p>
                        <ul>
                            <li>relevez le niveau d'aménagement constaté, puis ajoutez les améliorations et les objets de défense posés depuis ;</li>
                            <li>ajoutez les campeurs (un citoyen ou un « Profil libre ») dans l'ordre où ils se cachent : chacun a sa chance de survie, et le bloc affiche les survivants attendus ;</li>
                            <li>« Ordre conseillé » propose un meilleur ordre de cachette, « Appliquer cet ordre » le reprend.</li>
                        </ul>`
                }
            ]
        },
        {
            title: $localize`Banque`,
            items: [
                {
                    title: $localize`Consulter la banque`,
                    content: $localize`<p>Les objets de la banque, par catégorie, en affichage « Détaillé » ou « Condensé ». Chaque ouverture de la page relit la banque dans MyHordes. « Filtrer » cherche par nom ; « Chercher des objets par propriétés » garde les objets qui ont au moins une des propriétés choisies. Un clic sur un objet ouvre sa fiche.</p>
                        <p>Le sélecteur en haut de la page affiche la banque d'un jour passé, et chacune de ses versions.</p>`
                }
            ]
        },
        {
            title: $localize`Citoyens`,
            items: [
                {
                    title: $localize`Onglet Citoyens`,
                    content: $localize`<ul>
                            <li>Affichage « Groupé » ou « Colonnes » ; « Trier par » (un nouveau clic inverse puis retire le tri) ; « Filtres » (nom, métier, sac, états, potions, immunité, actions quotidiennes et héroïques, améliorations ; « Réinitialiser »). Une case à trois états vaut oui, non, ou indifférent ;</li>
                            <li>l'icône de copie copie les noms ou les identifiants MyHordes des citoyens filtrés ;</li>
                            <li>sac, coffre, états, potions, immunité, actions et améliorations se modifient directement, pour n'importe quel citoyen vivant : chaque clic est enregistré ;</li>
                            <li>« Compétences » donne le niveau de chaque groupe S.U.P.E.R. (« ? » : inconnu) ; il se saisit ici, ou s'envoie avec l'extension. « Camping » donne le nombre de campings déjà effectués, et une colonne indique les chaussures équipées ;</li>
                            <li>un clic sur un citoyen ouvre son profil ; la dernière colonne donne la date des dernières mises à jour ;</li>
                            <li>les morts sont listés à part : cause, jours de survie, points d'âme, derniers mots, pictos gagnés dans la ville et une note privée sur eux.</li>
                        </ul>`
                },
                {
                    title: $localize`Onglet Fouilles`,
                    content: $localize`<p>Les fouilles de chaque citoyen, jour par jour. « + » ajoute une fouille au jour affiché : renseignez sa position (la ville est en 0/0), les fouilles réussies et totales, puis enregistrez. Chaque fouille se modifie ou se supprime.</p>`
                },
                {
                    title: $localize`Onglet Actions quotidiennes`,
                    content: $localize`<p>Bain, douche, ménage et sieste de chaque citoyen, jour par jour. Chaque bascule est enregistrée aussitôt.</p>`
                },
                {
                    title: $localize`Onglet Goules`,
                    content: $localize`<p>Suit la voracité des goules de la ville et prévoit leurs repas. Tout y est saisi à la main par les citoyens : rien n'est lu dans le jeu. Seuls les citoyens de la ville voient et modifient ce suivi.</p>
                        <ul>
                            <li>« Déclarer une goule » : choisissez le citoyen et son jour de goulification. Ajoutez un dernier jour en cas de mort ou de guérison ;</li>
                            <li>chaque case donne la voracité du jour, puis celle qui reste après les repas. Cliquez dessus pour cocher les repas, passés ou prévus ;</li>
                            <li>au-delà de 40 % après les repas, la goule ne passe pas la nuit, sauf avec « Vaincre la mort ». Le suivi indique le jour où elle mourra de faim avec les repas saisis ;</li>
                            <li>« Repas non saisi » signale un oubli : d'après la saisie, la goule aurait déjà dû mourir ;</li>
                            <li>la voracité monte moins vite en chaos ou en ville dévastée. La case « Chaos » d'un jour à venir permet de le prévoir ;</li>
                            <li>le bouton de partage d'un jour copie les repas de ce jour au format forum.</li>
                        </ul>`
                }
            ]
        },
        {
            title: $localize`Liste de courses`,
            items: [
                {
                    title: $localize`Lire la liste`,
                    content: $localize`<p>La liste est commune à toute la ville. Pour chaque objet : « Ne pas ramener » s'il faut le laisser sur place, zone (début et fin, en PA), consigne éventuelle, quantités en banque, dans les sacs, dans les coffres (le survol donne les citoyens) et sur la carte, stock souhaité (∞ possible) et quantité manquante (souhaitée moins banque et sacs). Une ligne satisfaite est atténuée. Des icônes marquent les objets encombrants et les objets à signaler.</p>
                        <p>Le bouton de partage copie la liste au format forum. « Import / Export » l'enregistre dans un fichier Excel ou la remplace par un fichier Excel.</p>`
                },
                {
                    title: $localize`Modifier la liste`,
                    content: $localize`<p>Activez « Mode édition » :</p>
                        <ul>
                            <li>« Ajouter un objet », dans la zone choisie (∞ pour toutes) ;</li>
                            <li>glissez les lignes pour les ordonner, changez la zone, la consigne ou le stock souhaité, supprimez une ligne ;</li>
                            <li>cochez « Ne pas ramener » pour un objet à laisser sur place : il n'a alors ni stock souhaité, ni quantité manquante ;</li>
                            <li>chaque modification est enregistrée automatiquement ;</li>
                            <li>une icône ⚠ signale le même objet deux fois dans la même zone : tant qu'il reste un doublon, la liste n'est pas enregistrée ;</li>
                            <li>cochez plusieurs lignes pour les déplacer ensemble (Maj + clic coche toute une plage).</li>
                        </ul>`
                },
                {
                    title: $localize`Zones`,
                    content: $localize`<p>Une zone va d'une distance de début à une distance de fin, en PA. Sans fin (∞), elle couvre tout le désert à partir de son début.</p>
                        <ul>
                            <li>en mode édition, saisissez les deux bornes, ou choisissez dans le menu « Partout » ou l'une de vos zones ;</li>
                            <li>« Gérer mes zones » enregistre vos zones habituelles sous un nom, sur votre compte. Les autres citoyens voient les distances, pas le nom ;</li>
                            <li>un même objet peut figurer dans plusieurs zones, avec une consigne différente. Si elles se recouvrent, l'extension applique la plus étroite.</li>
                        </ul>`
                },
                {
                    title: $localize`Consignes d'un objet`,
                    content: $localize`<p>La colonne « Consigne » dit quoi faire de l'objet trouvé : « Ouvrir dehors » ou « Ne pas ouvrir », « Assembler dehors » ou « Ne pas assembler », « Recharger dehors » ou « Ne pas recharger ». Seules les consignes qui ont un sens pour l'objet sont proposées. L'extension les affiche dans le désert.</p>`
                },
                {
                    title: $localize`Groupes d'objets`,
                    content: $localize`<p>Un groupe réunit plusieurs objets sur une ligne, avec un stock souhaité, une zone et une case « Ne pas ramener » communs. Chaque objet du groupe garde sa propre consigne :</p>
                        <ul>
                            <li>le menu d'ajout propose les « Groupes du jeu » (alcools, pharmacie, armes…) et « Mes groupes ». Les objets déjà présents dans la zone ne sont pas ajoutés deux fois ;</li>
                            <li>« Gérer mes groupes » crée les vôtres, par critères (action, propriété, catégorie, encombrant) ou objet par objet ;</li>
                            <li>le chevron déplie un groupe ; « Déplier les groupes » et « Replier les groupes » agissent sur tous ;</li>
                            <li>en mode édition, glissez un objet sur un groupe pour l'y ajouter ; « Sortir du groupe » le remet seul sur sa ligne.</li>
                        </ul>`
                }
            ]
        },
        {
            title: $localize`Statistiques`,
            items: [
                {
                    title: $localize`Estimations`,
                    content: $localize`<p>Choisissez le jour, puis saisissez les estimations de la tour de guet (attaque du jour, de 33 à 100 %) et du planificateur (attaque du lendemain, de 0 à 100 %). Coller « X à Y » dans un champ remplit le minimum et le maximum. <strong>Cliquez sur « Enregistrer »</strong> : rien n'est enregistré sans lui. Le bouton de partage copie les estimations au format forum.</p>
                        <p>À droite, l'attaque calculée à partir de ces estimations (jour ou lendemain), la valeur la plus probable et la moyenne, les bornes théoriques du jour et la répartition de l'attaque.</p>`
                },
                {
                    title: $localize`Affiner l'attaque et compter les âmes`,
                    content: $localize`<ul>
                            <li><strong>Mode âmes</strong> : ajoute les âmes rouges et le niveau SPA, pour en tenir compte dans le calcul ;</li>
                            <li><strong>Affiner</strong> : resserre la fourchette de l'attaque à partir des estimations enregistrées. Le calcul utilise votre carte graphique, et son résultat est partagé avec votre ville. Il est à relancer si les saisies changent ;</li>
                            <li><strong>Feux d'artifice explosés</strong> : à cocher si la gazette du jour affiné annonce leur explosion, qui réduit l'attaque.</li>
                        </ul>`
                },
                {
                    title: $localize`Gazette`,
                    content: $localize`<p>Une ligne par jour : l'attaque, la défense, l'eau perdue, les morts annoncés par la gazette, l'évolution votée, les chantiers construits et détruits, et la régénération (direction et taux), avec des liens vers la banque et la carte du jour. Les graphiques de régénération sont dans le panneau replié sous le tableau.</p>`
                },
                {
                    title: $localize`Registre`,
                    content: $localize`<p>Collez le contenu d'un registre (en français, anglais, allemand ou espagnol) pour l'analyser : dés, cartes et ballon, mouvements de la banque, prises au puits, fouilles, entrées et sorties, télescope, drapeau, utilisation des chantiers. Les joueurs s'affichent par pseudo ou par identifiant MyHordes. Rien n'est enregistré, sauf dans l'onglet « Fouilles » : il estime les fouilles de chaque citoyen présent dans le registre ; indiquez la position (0/0 par défaut) et enregistrez.</p>`
                }
            ]
        },
        {
            title: $localize`Expéditions`,
            items: [
                {
                    title: $localize`Consulter et s'inscrire`,
                    content: $localize`<p>Un onglet par jour, jusqu'au lendemain ; les jours passés ne se modifient plus. Les modifications des autres s'affichent en direct, et les avatars en haut montrent qui consulte la page. Chaque expédition indique si elle est « Prête » ou « En préparation ».</p>
                        <p>Sur une expédition prête, « M'inscrire ici » vous inscrit sur une place libre (si son métier est libre ou est le vôtre). Votre soif et vos points de contrôle restent modifiables. Les consignes à cocher se cochent directement. Le bouton de partage copie les expéditions au format forum.</p>`
                },
                {
                    title: $localize`Organiser (mode édition)`,
                    content: $localize`<ul>
                            <li>« Créer une expédition », avec son nom, les points de contrôle requis et la bascule « Expédition prête » ;</li>
                            <li>chaque expédition a une ou plusieurs parties (tracé, direction) ; chaque partie a ses places : métier préinscrit, citoyen, soif, PA de base (6 par défaut), PE exigés, chaussures exigées ou interdites, points de contrôle, action héroïque, consignes personnelles et sac ;</li>
                            <li>une alerte signale une place dont les PA et les PE ne suffisent pas pour le tracé ;</li>
                            <li>« Dupliquer » recopie une expédition, ses places et leurs sacs, sans les inscrits ; vous choisissez de reprendre ou non le tracé et les consignes ;</li>
                            <li>un citoyen placé dans la première partie est recopié dans les places libres des parties suivantes ;</li>
                            <li>« Consignes de l'expédition » : consignes en texte ou à cocher, réordonnables ;</li>
                            <li>le menu ⋮ permet d'« Importer le jour » (recopier les expéditions d'un jour précédent) et de « Réorganiser » par glisser-déposer.</li>
                        </ul>`
                },
                {
                    title: $localize`Tracé et feuille de route`,
                    content: $localize`<ul>
                            <li>en mode édition, la liste « Tracé » de l'en-tête d'une partie la lie à un tracé de la ville (un tracé ne suit les expéditions que d'un seul jour) ; « Nouveau tracé… » ouvre la carte pour le dessiner. Lier un tracé privé le rend visible de toute la ville. La direction de la partie est déduite du tracé ;</li>
                            <li>« Voir sur la carte » ouvre la carte sur la fiche du tracé lié ;</li>
                            <li>la feuille de route montre une mini-carte du tracé, puis les cases à consignes dans l'ordre du tracé, avec les PA de chaque passage (sans tracé, par distance à la ville) ;</li>
                            <li>en mode édition, « Consigne sur cette case » ou un clic sur la mini-carte ajoute une consigne sur une case : texte libre, Ramasser, Déposer, Consommer, Déblayer (bâtiment enseveli), Explorer la ruine (ruine explorable), Excaver la zone, Camper, Action héroïque ou Attendre, pour toute l'expédition ou pour une place ;</li>
                            <li>une consigne dont la case n'est plus sur le tracé est marquée « Hors tracé » : déplacez-la sur une case du tracé, ou supprimez-la ;</li>
                            <li>« Importer le jour » recopie aussi les tracés liés : les expéditions importées suivent leurs propres copies.</li>
                        </ul>`
                },
                {
                    title: $localize`Ancienne ville`,
                    content: $localize`<p>Mort, ou passé à une autre ville, vous gardez la main sur votre ancienne ville tant qu'elle n'est pas terminée : ouverte depuis l'annuaire des villes, elle s'affiche en observation, mais ses expéditions, leurs consignes (page Expéditions et détail des zones) et ses tracés restent modifiables, en temps réel avec ses citoyens. Le bandeau d'observation le rappelle. Le reste de la ville (citoyens, zones, souhaits…) reste en lecture seule.</p>`
                }
            ]
        }
    ]
};
