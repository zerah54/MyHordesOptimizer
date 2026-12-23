using System.Threading.Tasks;
using AutoMapper;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Data.Building;
using MyHordesOptimizerApi.Data.Buildings;
using MyHordesOptimizerApi.Data.Camping;
using MyHordesOptimizerApi.Data.CauseOfDeath;
using MyHordesOptimizerApi.Data.Citizens;
using MyHordesOptimizerApi.Data.Heroes;
using MyHordesOptimizerApi.Data.Items;
using MyHordesOptimizerApi.Data.Jobs;
using MyHordesOptimizerApi.Data.Ruins;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Translations;
using MyHordesOptimizerApi.MappingProfiles;
using MyHordesOptimizerApi.MappingProfiles.Items;
using MyHordesOptimizerApi.Models.Translation;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Import;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Interfaces.Translations;

namespace MyHordesOptimizerApiUnitTests.Referentiels
{
    /// <summary>
    /// ImportItemsAsync vide et réimporte des tables référentielles GLOBALES (ItemProperty,
    /// BuildingRessources, RecipeItemComponent, ItemAction, RecipeItemResult, RuinItemDrop) sans
    /// clause WHERE, et n'était protégé par aucun verrou : deux exécutions concurrentes pouvaient
    /// verrouiller ces tables dans un ordre différent côté MySQL (risque de deadlock), en plus de se
    /// marcher dessus sur les DELETE FROM. Preuve que ReferentialImportLock sérialise désormais ces
    /// écritures.
    /// </summary>
    public class MyHordesImportServiceReferentialLockTests
    {
        private sealed class EmptyApiRepository : IMyHordesApiRepository
        {
            public Task<Dictionary<string, MyHordesItem>> GetItemsAsync() => Task.FromResult<Dictionary<string, MyHordesItem>>(new());
            public Task<MyHordesUserDetailsDto> GetMeAsync() => throw new NotSupportedException();
            public Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => throw new NotSupportedException();
            public Task<MyHordesUserDetailsDto> GetMeIdentityAsync() => throw new NotSupportedException();
            public Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId) => throw new NotSupportedException();
            public Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids) => throw new NotSupportedException();
            public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync() => throw new NotSupportedException();
            public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync() => throw new NotSupportedException();
            public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync() => throw new NotSupportedException();
            public Task<List<int>> GetTownListAsync(int? season = null) => throw new NotSupportedException();
            public Task<List<int>> GetAlphaTownListAsync() => throw new NotSupportedException();
            public Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids) => throw new NotSupportedException();
            public Task<MyHordesMap> GetMapDetailsAsync(int mapId) => throw new NotSupportedException();
        }

        private sealed class EmptyCodeRepository : IMyHordesCodeRepository
        {
            public Dictionary<string, Dictionary<string, dynamic[]>> GetItemsDropRates() =>
                new()
                {
                    // ImportItemsAsync les lit sans garde.
                    ["empty_dig"] = new(),
                    ["base_dig"] = new()
                };
            public Dictionary<string, List<string>> GetItemsProperties() => new();
            public Dictionary<string, List<string>> GetItemsActions() => new();
            public Dictionary<string, MyHordesRecipeCodeModel> GetRecipes() => new();

            public Dictionary<string, MyHordesRuinCodeModel> GetRuins() => throw new NotSupportedException();
            public List<MyHordesCategoryCodeModel> GetCategories() => throw new NotSupportedException();
            public Dictionary<string, string> GetItemsCatapult() => throw new NotSupportedException();
            public Dictionary<string, MyHordesActionsCodeModel> GetActions() => throw new NotSupportedException();
            public List<MyHordesHerosCapacitiesCodeModel> GetHeroCapacities() => throw new NotSupportedException();
            public List<MyHordesCauseOfDeathModel> GetCausesOfDeath() => throw new NotSupportedException();
            public List<MyHordesCleanUpTypeModel> GetCleanUpTypes() => throw new NotSupportedException();
            public MyHordesCampingBonusModel GetCampingBonus() => throw new NotSupportedException();
            public List<MyHordesCampingResultModel> GetCampingResults() => throw new NotSupportedException();
            public Dictionary<string, BuildingCodeModel> GetBuildings() => throw new NotSupportedException();
            public Dictionary<string, BuildingHardResourcesCodeModel> GetBuildingHardResources() => throw new NotSupportedException();
            public Dictionary<string, BuildingUpgradeCodeModel> GetBuildingUpgrades() => throw new NotSupportedException();
            public Dictionary<string, string> GetItemEmotes() => throw new NotSupportedException();
            public Dictionary<string, Dictionary<string, string>> GetBuildingAvailability() => throw new NotSupportedException();
            public Dictionary<string, JobCodeModel> GetJobs() => throw new NotSupportedException();
            public List<HomeLevelCodeModel> GetHomeLevels() => throw new NotSupportedException();
            public List<HomeUpgradeCodeModel> GetHomeUpgrades() => throw new NotSupportedException();
            public Dictionary<string, MyHordesCitizenStatusCodeModel> GetCitizenStatuses() => throw new NotSupportedException();
            public Dictionary<string, MyHordesMetaResultCodeModel> GetMetaResults() => throw new NotSupportedException();
            public Dictionary<string, MyHordesItemExtrasCodeModel> GetItemExtras() => throw new NotSupportedException();
            public List<string> GetInventoryOrder() => throw new NotSupportedException();
            public Dictionary<string, Newtonsoft.Json.Linq.JArray> GetResultGroups() => throw new NotSupportedException();
            public Dictionary<string, MyHordesMetaResultCodeModel> GetMetaRequirements() => throw new NotSupportedException();
            public Dictionary<string, string> GetItemsNightwatch() => throw new NotSupportedException();
            public MyHordesOptimizerApi.Data.Nightwatch.NightwatchReferentialCodeModel GetNightwatchReferential() => throw new NotSupportedException();
        }

        private sealed class EmptyTranslationService : ITranslationService
        {
            public Task<Dictionary<string, List<YmlTranslationFileModel>>> GetTranslations() =>
                Task.FromResult(new Dictionary<string, List<YmlTranslationFileModel>>());
            public Task<TranslationResultDto> GetTranslationAsync(string locale, string sourceString) => throw new NotSupportedException();
            public Task ResetTranslation() => throw new NotSupportedException();
        }

        /// <summary>
        /// Échoue dès que le contexte lit sa chaîne de connexion, donc au premier accès BDD : aucun délai réseau, et
        /// <see cref="Accessed"/> dit si la BDD a été sollicitée.
        /// </summary>
        private sealed class UnreachableSqlConfiguration : IMyHordesOptimizerSqlConfiguration
        {
            public bool Accessed { get; private set; }

            public string ConnectionString
            {
                get
                {
                    Accessed = true;
                    throw new InvalidOperationException("BDD volontairement inatteignable");
                }
            }
        }

        private static MyHordesImportService NewService(ReferentialImportLock referentialImportLock, UnreachableSqlConfiguration? sqlConfiguration = null)
        {
            var mapperConfiguration = new MapperConfiguration(cfg =>
            {
                cfg.AddProfile<ItemsMappingProfiles>();
                cfg.AddProfile<CodeModelMappingProfiles>();
            }, NullLoggerFactory.Instance);

            var dbContext = new MhoContext(
                new DbContextOptionsBuilder<MhoContext>().Options,
                sqlConfiguration ?? new UnreachableSqlConfiguration(),
                NullLoggerFactory.Instance);

            return new MyHordesImportService(
                serviceScopeFactory: null!,
                webApiRepository: null!,
                translationsConfiguration: null!,
                myHordesJsonApiRepository: new EmptyApiRepository(),
                myHordesCodeRepository: new EmptyCodeRepository(),
                translationService: new EmptyTranslationService(),
                mapper: mapperConfiguration.CreateMapper(),
                logger: NullLogger<MyHordesImportService>.Instance,
                dbContext: dbContext,
                townSyncLock: new TownSyncLock(),
                referentialImportLock: referentialImportLock);
        }

        [Fact]
        public async Task ImportItemsAsync_VerrouReferentielDejaTenu_AttendLaLiberationAvantDeContinuer()
        {
            var referentialImportLock = new ReferentialImportLock();
            await referentialImportLock.WaitAsync();

            // Les doublures répondent de façon synchrone : sans verrou, l'import aurait déjà sollicité la BDD et
            // échoué quand l'appel rend la main.
            var sqlConfiguration = new UnreachableSqlConfiguration();
            var importTask = NewService(referentialImportLock, sqlConfiguration).ImportItemsAsync();

            importTask.IsCompleted.Should().BeFalse("ImportItemsAsync attend ReferentialImportLock");
            sqlConfiguration.Accessed.Should().BeFalse(
                "ImportItemsAsync ne doit pas pouvoir ouvrir sa transaction tant que ReferentialImportLock est tenu ailleurs");

            referentialImportLock.Release();

            Func<Task> act = () => importTask;
            await act.Should().ThrowAsync<InvalidOperationException>("la connexion BDD est volontairement inatteignable, une fois le verrou obtenu");
            sqlConfiguration.Accessed.Should().BeTrue();
        }

        [Fact]
        public async Task ImportBuildingAsync_VerrouReferentielDejaTenu_AttendLaLiberationAvantDeContinuer()
        {
            var referentialImportLock = new ReferentialImportLock();
            await referentialImportLock.WaitAsync();

            var buildingTask = NewService(referentialImportLock).ImportBuildingAsync();

            // EmptyApiRepository.GetBuildingAsync, premier appel du corps de la méthode, lève aussitôt : sans verrou,
            // la tâche serait déjà en échec.
            buildingTask.IsCompleted.Should().BeFalse(
                "ImportBuildingAsync ne doit pas pouvoir progresser tant que ReferentialImportLock est tenu ailleurs");

            referentialImportLock.Release();

            Func<Task> act = () => buildingTask;
            await act.Should().ThrowAsync<NotSupportedException>("EmptyApiRepository.GetBuildingAsync n'est atteint qu'une fois le verrou obtenu");
        }

        [Fact]
        public async Task ImportRuins_VerrouReferentielDejaTenu_AttendLaLiberationAvantDeContinuer()
        {
            var referentialImportLock = new ReferentialImportLock();
            await referentialImportLock.WaitAsync();

            var ruinsTask = NewService(referentialImportLock).ImportRuinsAsync();

            // EmptyApiRepository.GetRuinsAsync, premier appel du corps de la méthode, lève aussitôt : sans verrou, la
            // tâche serait déjà en échec.
            ruinsTask.IsCompleted.Should().BeFalse(
                "ImportRuinsAsync ne doit pas pouvoir progresser tant que ReferentialImportLock est tenu ailleurs");

            referentialImportLock.Release();

            Func<Task> act = () => ruinsTask;
            await act.Should().ThrowAsync<NotSupportedException>("EmptyApiRepository.GetRuinsAsync n'est atteint qu'une fois le verrou obtenu");
        }
    }
}