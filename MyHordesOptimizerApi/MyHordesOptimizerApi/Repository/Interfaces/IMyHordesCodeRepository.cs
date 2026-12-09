using MyHordesOptimizerApi.Data.CauseOfDeath;
using MyHordesOptimizerApi.Data.Citizens;
using MyHordesOptimizerApi.Data.Heroes;
using MyHordesOptimizerApi.Data.Items;
using MyHordesOptimizerApi.Data.Ruins;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;
using MyHordesOptimizerApi.Data.Camping;
using MyHordesOptimizerApi.Data.Building;
using MyHordesOptimizerApi.Data.Buildings;
using MyHordesOptimizerApi.Data.Jobs;
using MyHordesOptimizerApi.Data.Nightwatch;

namespace MyHordesOptimizerApi.Repository.Interfaces
{
    public interface IMyHordesCodeRepository
    {
        Dictionary<string, MyHordesRuinCodeModel> GetRuins();
        List<MyHordesCategoryCodeModel> GetCategories();
        Dictionary<string, List<string>> GetItemsProperties();
        Dictionary<string, List<string>> GetItemsActions();
        Dictionary<string, string> GetItemsCatapult();
        Dictionary<string, MyHordesActionsCodeModel> GetActions();
        Dictionary<string, Dictionary<string, dynamic[]>> GetItemsDropRates();
        List<MyHordesHerosCapacitiesCodeModel> GetHeroCapacities();
        List<MyHordesCauseOfDeathModel> GetCausesOfDeath();
        List<MyHordesCleanUpTypeModel> GetCleanUpTypes();
        Dictionary<string, MyHordesRecipeCodeModel> GetRecipes();
        MyHordesCampingBonusModel GetCampingBonus();
        List<MyHordesCampingResultModel> GetCampingResults();
        Dictionary<string, BuildingCodeModel> GetBuildings();
        Dictionary<string, BuildingHardResourcesCodeModel> GetBuildingHardResources();
        Dictionary<string, Dictionary<string, string>> GetBuildingAvailability();
        Dictionary<string, BuildingUpgradeCodeModel> GetBuildingUpgrades();
        Dictionary<string, string> GetItemEmotes();
        Dictionary<string, JobCodeModel> GetJobs();
        List<HomeLevelCodeModel> GetHomeLevels();
        List<HomeUpgradeCodeModel> GetHomeUpgrades();
        Dictionary<string, MyHordesCitizenStatusCodeModel> GetCitizenStatuses();
        Dictionary<string, MyHordesMetaResultCodeModel> GetMetaResults();
        Dictionary<string, MyHordesItemExtrasCodeModel> GetItemExtras();
        /// <summary>Uids des objets dans l'ordre des inventaires du jeu.</summary>
        List<string> GetInventoryOrder();
        Dictionary<string, JArray> GetResultGroups();
        Dictionary<string, MyHordesMetaResultCodeModel> GetMetaRequirements();
        Dictionary<string, string> GetItemsNightwatch();
        NightwatchReferentialCodeModel GetNightwatchReferential();
    }
}
