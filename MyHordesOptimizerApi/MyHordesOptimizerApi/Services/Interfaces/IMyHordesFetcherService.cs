using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Data.Buildings;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Gazette;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using System.Collections.Generic;
using System.Threading.Tasks;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Buildings;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    public interface IMyHordesFetcherService
    {
        IEnumerable<ItemDto> GetItems(int? townId);
        IEnumerable<string> GetItemUidsWithCitizenStateImpact();
        Task<SimpleMeDto> GetSimpleMeAsync();

        /// <summary>
        /// Construit un SimpleMeDto de secours depuis la BDD, sans appel MyHordes. Utilisé quand
        /// GetSimpleMeAsync échoue sur 429/503. Résolution SERVEUR uniquement : le userId n'est jamais
        /// pris en paramètre depuis le client (voir C2, revue finale du chantier cycle de vie de
        /// session) — il est retrouvé depuis le hash du userKey SOUMIS dans la requête courante, via
        /// une table alimentée à chaque appel réussi de GetSimpleMeAsync. Renvoie null si ce userKey
        /// n'a encore jamais été vu par un appel réussi (ex. premier appel de la session, ou clé
        /// inconnue). JobDetails reste à vide, la BDD ne le stocke pas : l'addon, qui lit
        /// JobDetails.Uid (métier du joueur), doit traiter un métier vide comme inconnu.
        /// </summary>
        SimpleMeDto? BuildSimpleMeFromDbByUserKey(string userKey);

        /// <summary>
        /// Vérifie que userKey appartient bien à userId, sans exiger de JWT. Réutilise le cache
        /// hash(userKey) → userId déjà alimenté par tout login/sync réussi (voir RememberUserKeyToUserId) :
        /// clé connue → comparaison directe, zéro appel MyHordes. Clé inconnue → un seul appel
        /// GetMeIdentity() pour amorcer le cache, jamais revu ensuite pour cette clé.
        /// </summary>
        Task<bool> VerifyUserKeyOwnershipAsync(string userKey, int userId);

        IEnumerable<HeroSkillDto> GetHeroSkills();
        IEnumerable<CauseOfDeathDto> GetCausesOfDeath();
        IEnumerable<CleanUpTypeDto> GetCleanUpTypes();
        IEnumerable<ItemRecipeDto> GetRecipes();
        Task<BankLastUpdateDto> GetBankAsync();
        /// <summary>Banque d'une ville (version donnée ou la plus récente) ; null si la version n'existe pas pour cette ville.</summary>
        BankLastUpdateDto? GetBank(int townId, int? lastUpdateId);
        /// <summary>Versions visibles de la banque, triées par id croissant.</summary>
        List<BankVersionDto> GetBankVersions(int townId);
        /// <summary>Importe les pictos du joueur ; <paramref name="currentMapId"/> (0 hors ville, null si inconnue) lève la limite des 24 h s'il a quitté la ville du dernier import.</summary>
        Task<bool> ImportUserPictosAsync(int userId, int? currentMapId = null);
        /// <summary>Lance <see cref="ImportUserPictosAsync"/> en tâche de fond, avec la clé du joueur de la requête courante.</summary>
        void QueuePictosImportInBackground(int userId, int currentMapId);
        CitizensLastUpdateDto GetCitizens(int townId);
        IEnumerable<MyHordesOptimizerRuinDto> GetRuins(int? townId);
        IEnumerable<BuildingDto> GetBuildings();

        /// <summary>Niveaux de maison et améliorations, statiques (fichiers de l'extracteur).</summary>
        HomeReferentialDto GetHomeReferential();

        /// <summary>Paramètres du modèle de veille (fichier statique) ; objets clés par IdItem.</summary>
        NightwatchReferentialDto GetNightwatchReferential();

        /// <summary>Évolutions des chantiers par uid, statiques (Data/Buildings/upgrades.json de l'extracteur).</summary>
        Dictionary<string, BuildingUpgradeCodeModel> GetBuildingUpgrades();
        Dictionary<string, string> GetItemEmotes();
        /// <summary>Carte actuelle, ou à la version <paramref name="versionId"/> ; null si cette version n'est pas visible pour la ville.</summary>
        MyHordesOptimizerMapDto? GetMap(int townId, int? versionId = null);
        /// <summary>Fouilles actuelles, ou à la version <paramref name="versionId"/> ; null si cette version n'est pas visible pour la ville.</summary>
        IEnumerable<MyHordesOptimizerMapDigDto>? GetMapDigs(int townId, int? versionId = null);
        /// <summary>Versions visibles de la carte, triées par id croissant.</summary>
        List<MapVersionDto> GetMapVersions(int townId);
        List<MyHordesOptimizerMapDigDto> CreateOrUpdateMapDigs(int townId, int userId, List<MyHordesOptimizerMapDigDto> requests);
        void DeleteMapDigs(int idCell, int diggerId, int day);
        List<TownGazetteDayDto> GetGazette(int townId);
    }
}
