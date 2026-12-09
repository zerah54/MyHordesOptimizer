<?php

declare(strict_types=1);

namespace MyHordesOptimizer\Extractor;

use App\Entity\CauseOfDeath;
use App\Entity\Recipe;
use RuntimeException;

/**
 * ③ Table de projection : les fichiers de `MyHordesOptimizerApi/MyHordesOptimizerApi/Data/**`
 * produits par l'extracteur.
 *
 * Ne figurent PAS ici, volontairement : `Building/building.json`, `Jobs/jobs.json`, `Camping/`,
 * `Glossary/` et `Wishlist/`, qui ne proviennent pas des fixtures (§8 de la spécification).
 */
final class Projections
{
    /** @return list<Projection> */
    public static function toutes(): array
    {
        return [
            new Projection('Items/categories.json', 'myhordes.fixtures.items.categories'),

            new Projection(
                'Items/find.json',
                'myhordes.fixtures.items.groups',
                null,
                static fn(array $groupes): array => self::enveloppeNiveau2($groupes),
                // Pas de schéma d'entrée fixe : les clés de premier niveau sont des noms de
                // groupes et celles de deuxième niveau des codes d'objets — des données, pas des
                // champs. Y détecter une dérive de forme ferait crier au loup à chaque ajout
                // d'objet dans une table de fouille.
                false
            ),

            new Projection(
                'Items/recipes.json',
                'myhordes.fixtures.recipes',
                null,
                static fn(array $recettes): array => self::normaliserRecettes($recettes)
            ),

            new Projection(
                'Ruins/ruins.json',
                'myhordes.fixtures.ruins.data',
                null,
                static fn(array $ruines): array => self::normaliserRuines($ruines)
            ),

            new Projection('Heroes/capacities.json', 'myhordes.fixtures.heroskills'),

            new Projection('Heroes/jobs.json', 'myhordes.fixtures.citizen.professions'),

            new Projection('Items/actions.json', 'myhordes.fixtures.actions', 'actions'),
            new Projection('Items/item-actions.json', 'myhordes.fixtures.actions', 'items'),
            new Projection('Items/item-catapult.json', 'myhordes.fixtures.actions', 'items_cata'),
            new Projection('Items/items-nightwatch.json', 'myhordes.fixtures.actions', 'items_nw'),
            new Projection('Items/meta-results.json', 'myhordes.fixtures.actions', 'meta_results'),
            new Projection('Citizens/status.json', 'myhordes.fixtures.citizen.status'),
            new Projection('Citizens/home-levels.json', 'myhordes.fixtures.citizen.home.levels'),
            new Projection('Citizens/home-upgrades.json', 'myhordes.fixtures.citizen.home.upgrades'),
            new Projection('Heroes/specials.json', 'myhordes.fixtures.actions', 'specials'),

            new Projection(
                'Heroes/powers.json',
                'myhordes.fixtures.actions',
                'heroics',
                static fn(array $heroics, array $brut): array => self::refondrePouvoirs(
                    $heroics,
                    self::auxiliaire($brut, 'myhordes.fixtures.actions', 'actions')
                )
            ),

            new Projection('Items/item-properties.json', 'myhordes.fixtures.items.properties'),

            // Les clés de premier niveau sont des uids d'objets, pas des noms de champs.
            new Projection(
                'Items/emotes.json',
                'myhordes.fixtures.items.list',
                null,
                static fn(array $objets): array => self::emotesObjets($objets),
                false
            ),

            // Clés = uids d'objets / noms de groupes / noms de conditions, pas des champs : pas de schéma surveillé.
            new Projection(
                'Items/item-extras.json',
                'myhordes.fixtures.items.list',
                null,
                static fn(array $objets): array => self::extrasObjets($objets),
                false
            ),
            // Ordre des objets dans les inventaires du jeu (InventoryController::renderItem) : rang de
            // tri décroissant puis identifiant croissant, c'est-à-dire l'ordre de création des fixtures.
            new Projection(
                'Items/inventory-order.json',
                'myhordes.fixtures.items.list',
                null,
                static fn(array $objets): array => self::ordreDesInventaires($objets),
                false
            ),
            new Projection(
                'Items/result-groups.json',
                'myhordes.fixtures.actions',
                'results',
                static fn(array $resultats): array => $resultats['group'] ?? [],
                false
            ),
            new Projection('Items/meta-requirements.json', 'myhordes.fixtures.actions', 'meta_requirements', null, false),

            new Projection(
                'CauseOfDeath/cause-of-death.json',
                'myhordes.fixtures.citizen.deaths',
                null,
                static fn(array $causes): array => self::nommerCausesDeMort($causes)
            ),

            // Disponibilité par mode de ville — pas de schéma d'entrée fixe (les clés de premier
            // niveau sont des uids de chantiers, pas des noms de champs), d'où detecterLaForme=false.
            new Projection('Buildings/availability.json', 'mho.buildings.availability', null, null, false),

            new Projection(
                'Buildings/hard-resources.json',
                'myhordes.fixtures.buildings',
                null,
                static fn(array $buildings, array $brut): array => self::normaliserPaliersPandemonium(
                    $buildings,
                    self::overridesRarete($brut)
                )
            ),

            // Évolutions des chantiers : niveau maximum et textes (fixtures, traduits), valeurs par
            // niveau relevées dans le code du jeu (UpgradeEffectsReader). Pas de schéma d'entrée fixe :
            // les clés de premier niveau sont des uids de chantiers.
            new Projection(
                'Buildings/upgrades.json',
                'myhordes.fixtures.buildings',
                null,
                static fn(array $buildings, array $brut): array => self::evolutionsChantiers(
                    $buildings,
                    self::chaineAuxiliaire($brut, 'mho.buildings.upgrade_effects'),
                    self::chaineAuxiliaire($brut, 'mho.buildings.translations')
                ),
                false
            ),
        ];
    }

    /**
     * Évolutions par chantier : chantiers à évolution (niveau de vote > 0) et chantiers dont le code du jeu lit le niveau.
     * - `maxLevel` : niveau maximum ;
     * - `texts` (si présents) : texte de base et un texte par niveau (`levels[0]` = niveau 1), traduits ;
     * - `effects` (si présents) : par effet, une valeur par niveau de 0 à `maxLevel` (le défaut comble les niveaux sans
     *   valeur propre ; nul si le défaut est calculé), le défaut et l'origine dans le code du jeu.
     *
     * @param array<string, array<string, mixed>> $buildings
     * @param array<string, array<string, array{valeurs: array<int, int|float>, defaut: int|float|null, source: string}>> $effets
     * @param array<string, array<string, string>> $traductions
     * @return array<string, array<string, mixed>>
     */
    public static function evolutionsChantiers(array $buildings, array $effets, array $traductions): array
    {
        $uids = array_keys(array_filter($buildings, static fn(array $building): bool => (int)($building['voteLevel'] ?? 0) > 0));
        $uids = array_values(array_unique([...$uids, ...array_keys($effets)]));
        sort($uids);

        $resultat = [];

        foreach ($uids as $uid) {
            $building = $buildings[$uid] ?? [];
            $niveauMax = (int)($building['voteLevel'] ?? 0);
            $entree = ['maxLevel' => $niveauMax];

            $textesNiveaux = array_values(array_filter($building['upgradeTexts'] ?? [], 'is_string'));
            if (is_string($building['baseVoteText'] ?? null) || $textesNiveaux !== []) {
                $entree['texts'] = [
                    'base' => is_string($building['baseVoteText'] ?? null)
                        ? BuildingTranslationsReader::traduire($building['baseVoteText'], $traductions)
                        : null,
                    'levels' => array_map(
                        static fn(string $texte): array => BuildingTranslationsReader::traduire($texte, $traductions),
                        $textesNiveaux
                    ),
                ];
            }

            foreach ($effets[$uid] ?? [] as $nom => $effet) {
                $niveauxConnus = array_keys($effet['valeurs']);
                $dernier = max($niveauMax, $niveauxConnus === [] ? 0 : max($niveauxConnus));
                $niveaux = [];
                for ($niveau = 0; $niveau <= $dernier; $niveau++) {
                    $niveaux[] = $effet['valeurs'][$niveau] ?? $effet['defaut'];
                }

                $entree['effects'][$nom] = ['levels' => $niveaux, 'default' => $effet['defaut'], 'source' => $effet['source']];
            }

            $resultat[$uid] = $entree;
        }

        return $resultat;
    }

    /**
     * Chaîne auxiliaire entière (lue hors fixtures par extract.php).
     *
     * @param array<string, array<mixed>> $brut
     * @return array<mixed>
     */
    private static function emotesObjets(array $objets): array
    {
        // Même balise que HTMLService::get_emotes du jeu.
        $emotes = [];
        foreach ($objets as $uid => $objet) {
            if (($objet['isEmote'] ?? false) === true) {
                $emotes[$uid] = ":item_{$objet['icon']}:";
            }
        }

        return $emotes;
    }

    /**
     * Garde par objet le poids de veille et le type d'extension de sac, s'ils existent.
     *
     * @param array<string, array<string, mixed>> $objets
     * @return array<string, array<string, int>>
     */
    private static function extrasObjets(array $objets): array
    {
        $extras = [];
        foreach ($objets as $uid => $objet) {
            $extra = [];
            if (isset($objet['watchimpact'])) {
                $extra['watchImpact'] = $objet['watchimpact'];
            }
            if (isset($objet['bagExtensionType'])) {
                $extra['bagExtensionType'] = $objet['bagExtensionType'];
            }
            if ($extra !== []) {
                $extras[$uid] = $extra;
            }
        }

        return $extras;
    }

    /**
     * Uids des objets dans l'ordre des inventaires du jeu : rang de tri décroissant, puis ordre de création.
     */
    private static function ordreDesInventaires(array $objets): array
    {
        $uids = array_keys($objets);
        $creation = array_flip($uids);
        usort($uids, static fn(string $a, string $b): int =>
            (($objets[$b]['sort'] ?? 0) <=> ($objets[$a]['sort'] ?? 0)) ?: ($creation[$a] <=> $creation[$b]));

        return $uids;
    }

    private static function chaineAuxiliaire(array $brut, string $chaine): array
    {
        if (!isset($brut[$chaine]) || !is_array($brut[$chaine])) {
            throw new RuntimeException("Chaîne auxiliaire « $chaine » absente.");
        }

        return $brut[$chaine];
    }

    /**
     * Facteur de réduction du PA à la 2ᵉ lecture de plan, recopié de
     * `App\Entity\Building::getPrototypeAP` (match sur la rareté effective). Non extractible : du
     * code impératif, pas une donnée de fixtures — vigie par le test qui fige cette table.
     */
    private const FACTEUR_REDUCTION_TIER2 = [0 => 0.65, 1 => 0.65, 2 => 0.70, 3 => 0.75, 4 => 0.85];

    /** @return array<string, array<mixed>> */
    private static function overridesRarete(array $brut): array
    {
        if (!isset($brut['mho.buildings.rarity_overrides']) || !is_array($brut['mho.buildings.rarity_overrides'])) {
            throw new RuntimeException("Chaîne auxiliaire « mho.buildings.rarity_overrides » absente.");
        }

        return $brut['mho.buildings.rarity_overrides'];
    }

    /**
     * @param array<string, array<mixed>> $buildings
     * @param array<string, int> $overridesRarete
     * @return array<string, array<mixed>>
     */
    private static function normaliserPaliersPandemonium(array $buildings, array $overridesRarete): array
    {
        $resultat = [];

        foreach ($buildings as $uid => $batiment) {
            if (($batiment['hasHardMode'] ?? false) !== true) {
                continue;
            }

            $rareteBase = (int)($batiment['blueprintLevel'] ?? 0);
            $rareteEffective = $overridesRarete[$uid]
                ?? $overridesRarete["{$rareteBase}>"]
                ?? $overridesRarete['*']
                ?? $rareteBase;

            $facteur = self::FACTEUR_REDUCTION_TIER2[$rareteEffective] ?? 1;
            // MyHordes n'émet hardAp/easyAp que lorsqu'ils DIFFÈRENT du PA par défaut
            // (BuildingPrototypeDataElement.php:117,123 : `$this->hardAp ?? $this->ap`,
            // `$this->easyAp ?? $this->ap`) — l'absence signifie repli, pas donnée manquante.
            // Même repli pour les ressources (lignes 118, 124), par cohérence et robustesse.
            $apParDefaut = (int)($batiment['ap'] ?? 0);
            $ressourcesParDefaut = $batiment['resources'] ?? [];
            $tier1Ap = (int)($batiment['easyAp'] ?? $apParDefaut);

            $resultat[$uid] = [
                'tier0' => [
                    'resources' => $batiment['hardResources'] ?? $ressourcesParDefaut,
                    'ap' => (int)($batiment['hardAp'] ?? $apParDefaut),
                ],
                'tier1' => [
                    'resources' => $batiment['easyResources'] ?? $ressourcesParDefaut,
                    'ap' => $tier1Ap,
                ],
                'tier2' => [
                    'ap' => (int)floor($tier1Ap * $facteur),
                ],
            ];

            // Exposée SEULEMENT quand le nom exact du bâtiment est dans la table d'overrides : la
            // règle générique ('0>', '*') ne donne qu'un facteur de calcul, pas une vraie rareté de
            // plan (son « 5 » n'a aucun rapport avec BlueprintEnum côté site, qui désigne par ce
            // niveau un chantier d'événement Pâques).
            if (array_key_exists($uid, $overridesRarete)) {
                $resultat[$uid]['rareteEffective'] = $overridesRarete[$uid];
            }
        }

        return $resultat;
    }

    /**
     * `find.json` : chaque chance d'apparition est un tableau, même quand la source donne un entier.
     *
     * @param array<string, array<string, mixed>> $groupes
     * @return array<string, array<string, list<mixed>>>
     */
    private static function enveloppeNiveau2(array $groupes): array
    {
        foreach ($groupes as $nomGroupe => $objets) {
            foreach ($objets as $objet => $chances) {
                $groupes[$nomGroupe][$objet] = is_array($chances) ? $chances : [$chances];
            }
        }

        return $groupes;
    }

    /**
     * `recipes.json` : `in` et `out` sont toujours des tableaux, et `type` reprend le nom
     * symbolique de la constante PHP au lieu d'un entier — c'est ce que compare
     * `DiscordBot/Modules/RecipesModule.cs:128`.
     *
     * @param array<string, array<string, mixed>> $recettes
     * @return array<string, array<string, mixed>>
     */
    private static function normaliserRecettes(array $recettes): array
    {
        foreach ($recettes as $code => $recette) {
            foreach (['in', 'out'] as $champ) {
                if (isset($recette[$champ]) && !is_array($recette[$champ])) {
                    $recettes[$code][$champ] = [$recette[$champ]];
                }
            }

            if (isset($recette['type']) && is_int($recette['type'])) {
                $recettes[$code]['type'] = PhpConstants::nomPour(
                    Recipe::class,
                    $recette['type'],
                    'Recipe'
                );
            }
        }

        return $recettes;
    }

    /**
     * `ruins.json` : chaque taux de butin est un tableau `[chance]` ou `[chance, mode]`.
     *
     * Le jeu accepte trois formes de déclaration (`FixtureHelper::_assembleGroup`), qui se
     * ramènent toutes au triplet (objet, chance, mode) : un scalaire, une liste `[chance, mode]`,
     * et une forme « alias » traitée ci-dessous.
     *
     * @param array<string, array<string, mixed>> $ruines
     * @return array<string, array<string, mixed>>
     */
    private static function normaliserRuines(array $ruines): array
    {
        foreach ($ruines as $code => $ruine) {
            if (!isset($ruine['drops']) || !is_array($ruine['drops'])) {
                continue;
            }

            foreach ($ruine['drops'] as $objet => $chances) {
                // Forme « alias » : la clé n'est pas un nom d'objet mais un identifiant
                // synthétique, et le vrai nom se trouve dans « item ». Le jeu s'en sert pour
                // déclarer deux fois le même objet dans un groupe avec des modes d'événement
                // différents, ce qu'une clé PHP interdit.
                //
                // Le modèle MHO n'a pas de dimension « mode » : ImportRuins ne lit que la chance
                // et cherche l'objet PAR LA CLÉ (Items.Single(x => x.Uid == drop.Key)), donc un
                // alias y lèverait une exception. Ces variantes d'événement ne sont donc pas
                // représentables : on écarte l'alias au profit de l'entrée de base, qui porte la
                // valeur hors événement. Les représenter demanderait d'ajouter le mode au modèle,
                // ce qui relève de la phase 2.
                if (is_array($chances) && isset($chances['item'])) {
                    unset($ruines[$code]['drops'][$objet]);

                    // Adopté sous son vrai nom seulement si l'objet n'est pas déjà déclaré pour
                    // lui-même — vérifié sur l'instantané d'origine, donc sans dépendre de
                    // l'ordre de parcours. `?? 0` reprend le `?? DropMod::None` du jeu.
                    if (!array_key_exists($chances['item'], $ruine['drops'])) {
                        $ruines[$code]['drops'][$chances['item']] = [
                            $chances['count'],
                            $chances['mod'] ?? 0,
                        ];
                    }

                    continue;
                }

                $ruines[$code]['drops'][$objet] = is_array($chances) ? $chances : [$chances];
            }
        }

        return $ruines;
    }

    /**
     * `powers.json` croise les pouvoirs héroïques avec leur action homonyme : le libellé et
     * l'infobulle de l'action deviennent le titre et la description du pouvoir.
     *
     * @param array<string, array<string, mixed>> $heroics
     * @param array<string, array<string, mixed>> $actions
     * @return array<string, array<string, mixed>>
     */
    private static function refondrePouvoirs(array $heroics, array $actions): array
    {
        $pouvoirs = [];

        foreach ($heroics as $heroique) {
            $nom = $heroique['name'];

            if (!isset($actions[$nom])) {
                throw new RuntimeException(
                    "Le pouvoir héroïque « $nom » n'a pas d'action correspondante."
                );
            }

            // Tolérance DÉLIBÉRÉE, et non un repli commode : trois actions du jeu (dont
            // « hero_armag ») ont troqué « tooltip » contre « tooltip_key », une clé de
            // traduction. Le champ est donc réellement absent en amont, et le powers.json
            // déjà livré porte lui aussi null pour ces pouvoirs — la phase 1 tient le
            // contrat existant. Résoudre ces clés relève du chantier « traductions » de la
            // phase 2 ; lever une exception ici casserait un contrat que rien ne demande
            // de changer.
            $pouvoirs[$nom] = [
                'name' => $nom,
                'title' => $actions[$nom]['label'],
                'description' => $actions[$nom]['tooltip'] ?? null,
                'daysNeeded' => 0,
                'unlockable' => $heroique['unlockable'],
                'nbUses' => 1,
            ];
        }

        return $pouvoirs;
    }

    /**
     * Récupère une sous-clé d'une chaîne AUXILIAIRE, c'est-à-dire d'une chaîne autre que celle
     * déclarée par la projection. `Projection::appliquer()` ne contrôle que la chaîne déclarée ;
     * sans ce garde-fou, une chaîne disparue en amont provoquerait un `TypeError` au moment
     * d'écrire, au lieu d'un message clair.
     *
     * @param array<string, array<mixed>> $brut
     * @return array<mixed>
     */
    private static function auxiliaire(array $brut, string $chaine, string $sousCle): array
    {
        if (!isset($brut[$chaine][$sousCle]) || !is_array($brut[$chaine][$sousCle])) {
            throw new RuntimeException(
                "Sous-clé auxiliaire « $sousCle » introuvable dans la chaîne « $chaine »."
            );
        }

        return $brut[$chaine][$sousCle];
    }

    /**
     * La source donne `ref` sous forme d'entier. L'API attend le nom symbolique dans `ref` et la
     * valeur dans `dtype` ; les deux sont reconstitués depuis les constantes de la classe amont.
     *
     * @param array<int, array<string, mixed>> $causes
     * @return array<int, array<string, mixed>>
     */
    private static function nommerCausesDeMort(array $causes): array
    {
        foreach ($causes as $index => $cause) {
            $valeur = $cause['ref'];

            $causes[$index]['ref'] = PhpConstants::nomPour(
                CauseOfDeath::class,
                $valeur,
                ''
            );
            $causes[$index]['dtype'] = $valeur;
        }

        return $causes;
    }
}
