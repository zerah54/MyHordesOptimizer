using System.Collections.Generic;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Configuration.Impl.ExternalTools;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Configuration.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Controllers.ActionFillters;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Providers.Impl;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Impl;
using MyHordesOptimizerApi.Repository.Impl.ExternalTools;
using Common.Core.Repository.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
using MyHordesOptimizerApi.Services.Impl.Import;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Services.Interfaces.Import;
using MyHordesOptimizerApi.Services.Interfaces.Translations;
using MyHordesOptimizerApiIntegrationTests.Configuration;

var builder = WebApplication.CreateBuilder(args);

// Miroir de MyHordesOptimizerApi/Program.cs : requis par CompressionHttpTests.
builder.Services.AddResponseCompression(options =>
{
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
    options.EnableForHttps = true;
});

// Requis par les tests d'authentification Bearer (ExternalToolsController, C1 de la vague de
// correction sécurité) : sans AddBearerAuthentication + UseAuthentication ci-dessous, aucun jeton
// n'est jamais validé dans cet hôte de test et HttpContext.User reste anonyme quel que soit le
// jeton envoyé — JwtActionFilter peuplerait alors UserInfoProvider.UserId à 0 pour tout le monde.
// Valeurs codées en dur ici (pas de fichier de config dans ce projet de test) : elles n'ont besoin
// que d'être cohérentes entre AuthenticationService.CreateToken (émission) et AddBearerAuthentication
// (validation), les deux lisant la même section "Authentication:Jwt".
builder.Configuration.AddInMemoryCollection(new Dictionary<string, string?>
{
    ["Authentication:Jwt:Secret"] = "test-jwt-secret-integration-tests-32-chars-minimum",
    ["Authentication:Jwt:Issuer"] = "mho-integration-tests",
    ["Authentication:Jwt:Audience"] = "mho-integration-tests-audience",
    ["Authentication:Jwt:ValideTimeInMinute"] = "20160"
});
builder.Services.AddBearerAuthentication(builder.Configuration);

// Requis depuis G3 (chiffrement du claim MHO_UserKey) : AuthenticationService/JwtActionFilter
// résolvent désormais IDataProtectionProvider par constructeur.
builder.Services.AddDataProtection();

builder.Services.AddControllers(config =>
{
    config.Filters.Add<ApiExceptionFilter>();
    config.Filters.Add<JwtActionFilter>();
    config.Filters.Add<PreTownReadAccessFilter>();
})
    // Sous WebApplicationFactory (dotnet test), Assembly.GetEntryAssembly() renvoie le testhost
    // VSTest — la découverte de contrôleurs par défaut ne scanne alors que CE projet de test, jamais
    // MyHordesOptimizerApi (un assembly référencé, pas l'assembly d'entrée). Sans cette ligne, tous
    // les contrôleurs de l'API (MinesweeperController compris) répondent 404 quel que soit le test.
    .AddApplicationPart(typeof(MyHordesOptimizerApi.Controllers.MinesweeperController).Assembly);
builder.Services.AddHttpClient();
builder.Services.AddTransient<IMyHordesOptimizerSqlConfiguration, MyHordesOptimizerSqlConfiguration>();
builder.Services.AddScoped<MapHistoryInterceptor>();
builder.Services.AddDbContext<MhoContext>((sp, options) => options
    .AddInterceptors(sp.GetRequiredService<MapHistoryInterceptor>())
    .EnableDetailedErrors(), ServiceLifetime.Transient);

// IUserInfoProvider/AutoMapper : requis par JwtActionFilter/ApiExceptionFilter, sans quoi le
// contrôleur de test lui-même échoue à se construire (voir MinesweeperController).
builder.Services.AddScoped<IUserInfoProvider, UserInfoProvider>();
builder.Services.AddAutoMapper(opt =>
{
    opt.AllowNullDestinationValues = true;
}, typeof(MyHordesOptimizerApi.Controllers.MinesweeperController).Assembly);

// Services testés par HTTP dans MyHordesOptimizerApiIntegrationTests.Controllers.MinesweeperControllerTests
// et MinesweeperLeaderboardTests. Ce Program.cs est un hôte de test minimal, distinct de celui de
// l'API réelle (MyHordesOptimizerApi/Program.cs) — WebApplicationFactory<Program> résout le symbole
// `Program` vers CE fichier, pas vers le vrai. Ajouter ici tout service qu'un nouveau test HTTP
// doit pouvoir résoudre.
builder.Services.AddSingleton<IMinesweeperBoardGenerator, MinesweeperBoardGenerator>();
builder.Services.AddScoped<IMinesweeperService, MinesweeperService>();

// Requis par TownServiceDailyActionTests (Services.Impl.TownService).
builder.Services.AddSingleton<IMyHordesApiConfiguration, MyHordesOptimizerApi.Configuration.Impl.MyHordesApiConfiguration>();
builder.Services.AddScoped<IMyHordesApiRepository, MyHordesApiRepository>();
builder.Services.AddScoped<ITownService, TownService>();
builder.Services.AddScoped<IGhoulService, MyHordesOptimizerApi.Services.Impl.Ghouls.GhoulService>();

// Requis par UserAccountServiceTests (Services.Impl.UserAccountService).
builder.Services.AddScoped<IUserAccountService, UserAccountService>();

// Requis par NoteServiceTests (Services.Impl.NoteService).
builder.Services.AddScoped<INoteService, NoteService>();
builder.Services.AddScoped<IPreTownService, MyHordesOptimizerApi.Services.Impl.PreTowns.PreTownService>();
builder.Services.AddScoped<IPreTownLinkService, MyHordesOptimizerApi.Services.Impl.PreTowns.PreTownLinkService>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.WishListGroupMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.WishListItemMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.BuildingPlanMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.BuildingPlanSettingsMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.NightwatchPlanMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.NoteMerger>();

// Requis par MapThemeServiceTests.
builder.Services.AddScoped<IMapThemeService, MapThemeService>();
// Requis par AddonParamSetServiceTests.
builder.Services.AddScoped<IAddonParamSetService, AddonParamSetService>();
builder.Services.AddScoped<IForumStyleSetService, ForumStyleSetService>();
// Requis par UserWishListGroupServiceTests.
builder.Services.AddScoped<IUserWishListGroupService, UserWishListGroupService>();
builder.Services.AddScoped<IUserWishListZoneService, UserWishListZoneService>();

// Requis par ETagCacheHttpTests / ETagVersionServiceTests (mécanisme ETag, famille 1).
builder.Services.AddScoped<IETagVersionService, ETagVersionService>();
// Requis par ETagCacheHttpTests (Controllers.FetcherController, exercé par HTTP pour la 1ère fois ici :
// FetcherController/WishListController demandent IMemoryCache par constructeur pour leur cache référentiels).
builder.Services.AddMemoryCache();

// Requis par ExternalToolsServiceLockingTests (Services.Impl.ExternalTools.ExternalToolsService).
builder.Services.AddSingleton<IGestHordesConfiguration, GestHordesConfiguration>();
builder.Services.AddSingleton<IBigBrothHordesConfiguration, BigBrothHordesConfiguration>();
builder.Services.AddSingleton<IFataMorganaConfiguration, FataMorganaConfiguration>();
builder.Services.AddSingleton<IZenHordesConfiguration, ZenHordesConfiguration>();
builder.Services.AddScoped<IBigBrothHordesRepository, BigBrothHordesRepository>();
builder.Services.AddScoped<IFataMorganaRepository, FataMorganaRepository>();
builder.Services.AddScoped<IZenHordesRepository, ZenHordesRepository>();
builder.Services.AddScoped<IGestHordesRepository, GestHordesRepository>();
builder.Services.AddSingleton<TownSyncLock>();
builder.Services.AddSingleton<ReferentialImportLock>();
builder.Services.AddScoped<IExternalToolsService, ExternalToolsService>();

// Requis par ExpeditionServiceDayLockTests (Services.Impl.ExpeditionService).
// Accès toujours accordé : les tests de service (expéditions, ville, outils externes, liste de
// souhaits, carte) les appellent sans jeton (UserId 0, pas de ville). Le contrôle d'accès est couvert
// par TownAccessServiceTests, ExpeditionServiceAccessTests et TownWriteAccessHttpTests, qui utilisent
// le vrai TownAccessService.
builder.Services.AddScoped<ITownAccessService, MyHordesOptimizerApiIntegrationTests.Fakes.AllowAllTownAccessService>();
builder.Services.AddScoped<IExpeditionService, ExpeditionService>();
builder.Services.AddScoped<IExpeditionLockScopeService, MyHordesOptimizerApi.Services.Impl.Expeditions.ExpeditionLockScopeService>();
builder.Services.AddScoped<IMapRouteService, MyHordesOptimizerApi.Services.Impl.MapRoutes.MapRouteService>();
builder.Services.AddScoped<IBuildingPlanService, MyHordesOptimizerApi.Services.Impl.BuildingPlans.BuildingPlanService>();
builder.Services.AddScoped<INightwatchPlanService, MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanService>();
// Verrous des propositions de plan ; AddSignalR rend IHubContext<BuildingPlansHub> résoluble pour le diffuseur
// du contrôleur (sans MapHub ni balayeur : aucun test HTTP n'ouvre de connexion).
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Impl.BuildingPlans.BuildingPlanLockRegistry>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Impl.Expeditions.ExpeditionLockRegistry>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Interfaces.IBuildingPlanBroadcaster, MyHordesOptimizerApi.Services.Impl.BuildingPlans.BuildingPlanBroadcaster>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanLockRegistry>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Interfaces.INightwatchPlanBroadcaster, MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanBroadcaster>();
builder.Services.AddSignalR();
builder.Services.AddScoped<ICampingService, CampingService>();
builder.Services.AddScoped<ICampingPlanService, MyHordesOptimizerApi.Services.Impl.CampingPlans.CampingPlanService>();
builder.Services.AddSingleton<ICampingPlanBroadcaster, MyHordesOptimizerApi.Services.Impl.CampingPlans.CampingPlanBroadcaster>();

// Requis par TownWriteAccessHttpTests (Controllers.MyHordesOptimizerMapController).
builder.Services.AddScoped<IMyHordesOptimizerMapService, MyHordesOptimizerMapService>();
builder.Services.AddScoped<MyHordesOptimizerApi.Services.Interfaces.ISoulZoneService, MyHordesOptimizerApi.Services.Impl.Maps.SoulZones.SoulZoneService>();

// Requis par CitizenStateControllerTests (Controllers.CitizenStateController).
builder.Services.AddSingleton<IMyHordesCodeRepository, MyHordesCodeRepository>();
builder.Services.AddScoped<ICitizenItemActionsProvider, CitizenItemActionsProvider>();
builder.Services.AddScoped<ICitizenDayStateEngine, CitizenDayStateEngine>();
builder.Services.AddScoped<ICitizenStateOrderRankingEngine, CitizenStateOrderRankingEngine>();
builder.Services.AddSingleton<IMyHordesScrutateurConfiguration, MyHordesOptimizerApi.Configuration.Impl.MyHordesScrutateurConfiguration>();
builder.Services.AddScoped<IMyHordesFetcherService, MyHordesFetcherService>();

// Requis par AuthenticationControllerFallbackTests (Controllers.AuthenticationController).
builder.Services.AddSingleton<IAuthenticationConfiguration, MyHordesOptimizerApi.Configuration.Impl.AuthenticationConfiguration>();
builder.Services.AddScoped<IAuthenticationService, AuthenticationService>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Configuration.Interfaces.ITokenRateLimitConfiguration, MyHordesOptimizerApi.Configuration.Impl.TokenRateLimitConfiguration>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Interfaces.ITokenRateLimiter, MyHordesOptimizerApi.Services.Impl.TokenRateLimiter>();

// Requis par ExternalToolsControllerAuthTests / ExternalToolsUpdateJobRunnerTownDriftTests
// (Controllers.ExternalToolsController) : le contrôleur résout ces deux services directement,
// jamais exercé par HTTP avant la vague de correction C1/I2.
builder.Services.AddScoped<IMhoHeadersProvider, MhoHeadersProvider>();
builder.Services.AddSingleton<ExternalToolsUpdateJobRunner>();

// Requis par WishListServiceLockingTests (Services.Impl.WishListService).
builder.Services.AddScoped<IWishListService, WishListService>();

// Requis par MyHordesImportServiceLockingTests (Services.Impl.Import.MyHordesImportService).
// webApiRepository/translationsConfiguration/translationService : jamais lus par le chemin exercé
// ici (ImportSingleTownAsync -> MigrateTownId), null! suffit — même astuce que
// MyHordesImportServiceItemsTransactionScopeTests (test unitaire, construction directe).
builder.Services.AddScoped<IWebApiRepository>(_ => null!);
builder.Services.AddSingleton<IMyHordesTranslationsConfiguration>(_ => null!);
builder.Services.AddSingleton<ITranslationService>(_ => null!);
builder.Services.AddScoped<IMyHordesImportService, MyHordesImportService>();

// Requis par AttaqueEstimationAccessTests (estimations) et RefinementFlowTests (affinage).
builder.Services.AddScoped<MyHordesOptimizerApi.Services.Interfaces.Estimations.IMyHordesOptimizerEstimationService, MyHordesOptimizerApi.Services.Impl.Estimations.MyHordesOptimizerEstimationService>();
builder.Services.AddScoped<MyHordesOptimizerApi.Services.Interfaces.Estimations.IRefinementService, MyHordesOptimizerApi.Services.Impl.Estimations.Refinement.RefinementService>();
// Requis par RefinementFlowTests (limiteur de POST Refinement, miroir du vrai Program.cs).
builder.Services.AddRateLimiter(options => options.AddRefinementPolicy());

var app = builder.Build();
// Tout premier middleware, comme dans le vrai Program.cs.
app.UseResponseCompression();
app.UseHttpsRedirection();
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.Run();

public partial class Program { }
