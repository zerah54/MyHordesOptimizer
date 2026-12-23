using Common.Core.Repository.Impl;
using Common.Core.Repository.Interfaces;
using Discord.Interactions;
using Discord.WebSocket;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.HttpLogging;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Configuration.Impl;
using MyHordesOptimizerApi.Configuration.Impl.ExternalTools;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Configuration.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Controllers.ActionFillters;
using MyHordesOptimizerApi.DiscordBot.Services;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Hubs.HubFilters;
using MyHordesOptimizerApi.Providers.Impl;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Impl;
using MyHordesOptimizerApi.Repository.Impl.ExternalTools;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Serilog;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.Bank;
using MyHordesOptimizerApi.Services.Impl.Estimations;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
using MyHordesOptimizerApi.Services.Impl.BuildingPlans;
using MyHordesOptimizerApi.Services.Impl.Import;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Impl.Towns;
using MyHordesOptimizerApi.Services.Impl.Translations;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.Estimations;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Services.Interfaces.Import;
using MyHordesOptimizerApi.Services.Interfaces.Translations;
using Sentry;
using Sentry.AspNetCore;
using Serilog;
using Serilog.Events;
using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Net.Http;
using System.Net.Sockets;
using System.Reflection;
using System.Text.Json.Serialization;
using System.Threading.RateLimiting;
using Discord;

var builder = WebApplication.CreateBuilder(args);

// Sentry en prod seulement : ni le local ni le serveur de dev ne s'en servent.
// Release par défaut : MyHordesOptimizerApi@<InformationalVersion>, qui porte le commit du build.
var sentryEnabled = builder.Environment.IsProduction();
if (sentryEnabled)
{
    builder.UseSentry((SentryAspNetCoreOptions options) =>
    {
        options.Dsn = "https://bac883f9c765169e27cfbbb52f170cb9@o4506962035539968.ingest.us.sentry.io/4508809012314112";
        options.AutoSessionTracking = true;
        options.SetBeforeSend(SentryRedaction.RedactEvent);
        options.SetBeforeBreadcrumb(SentryRedaction.RedactBreadcrumb);
    });
}

// Bascule vers un MyHordes lancé en local, demandée par le profil de lancement
// « MyHordesOptimizerApi (MyHordes local) ».
// Les valeurs elles-mêmes (URL et clé d'application, qui diffèrent de celles de production)
// sont lues dans la section MyHordesLocalGame d'appsettings.Development.json : ce fichier
// n'est pas versionné, alors que launchSettings.json l'est. Le profil ne porte donc qu'un
// drapeau, et aucun secret ne part dans le dépôt.
if (builder.Environment.IsDevelopment()
    && string.Equals(Environment.GetEnvironmentVariable("MHO_USE_LOCAL_GAME"), "true", StringComparison.OrdinalIgnoreCase))
{
    var localGameSection = builder.Configuration.GetSection("MyHordesLocalGame");
    var localGameOverrides = new Dictionary<string, string?>();
    // Toute clé présente dans la section surcharge son homologue de MyHordes : rien à
    // recompiler pour en ajouter une nouvelle.
    foreach (var setting in localGameSection.GetChildren())
    {
        localGameOverrides[$"MyHordes:{setting.Key}"] = setting.Value;
    }

    if (localGameOverrides.Count > 0)
    {
        builder.Configuration.AddInMemoryCollection(localGameOverrides);
    }
}

builder.Services.AddCors();
// EnableForHttps=true : l'API n'est jamais servie qu'en HTTPS en prod, aucune compensation par
// reverse proxy n'est en place (updateProd.sh est hors dépôt, traité comme absent).
builder.Services.AddResponseCompression(options =>
{
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
    options.EnableForHttps = true;
});
// Cache mémoire des référentiels quasi-statiques (Fetcher/Parameters/WishList) : voir
// Services/Caching/ReferentialCacheKeys.cs pour les clés et leur invalidation.
builder.Services.AddMemoryCache();
builder.Host.UseSerilog((_, services, configuration) =>
{
    configuration.ReadFrom.Configuration(builder.Configuration)
                 .Enrich.With(services.GetService<MyHordesOptimizerEnricher>()!);
    if (sentryEnabled)
    {
        // Serilog remplace les fournisseurs de logs : c'est ce puits qui transmet les erreurs à Sentry.
        // Error et au-delà = un événement ; Information et au-delà = fil d'Ariane de la requête.
        configuration.WriteTo.Sentry(minimumEventLevel: LogEventLevel.Error, minimumBreadcrumbLevel: LogEventLevel.Information);
    }
});
builder.Services.AddHttpContextAccessor();
builder.Services.AddHttpClient();
var myHordesHttpClientBuilder = builder.Services.AddHttpClient(nameof(MyHordesApiRepository), client =>
{
    // 30s et non 10 : MyHordes a déjà connu des épisodes de latence où 10s coupait des appels
    // pourtant en train d'aboutir. L'appel HTTP est fait hors du verrou de synchronisation, donc ce
    // délai ne bloque pas les autres utilisateurs. L'import des pictos d'un joueur a le sien, plus long.
    client.Timeout = TimeSpan.FromSeconds(30);
});

if (builder.Environment.IsDevelopment())
{
    // Permet de viser un MyHordes lancé en local (http://myhordes.localhost) sans toucher au
    // fichier hosts de la machine : les navigateurs résolvent d'eux-mêmes tout nom en
    // `.localhost` vers l'adresse de bouclage (RFC 6761), mais le résolveur de Windows ne le
    // fait pas et .NET s'appuie sur lui — d'où un "Hôte inconnu" au moindre appel.
    // On rétablit donc cette résolution ici, au moment de la connexion uniquement : l'URL
    // demandée n'est pas modifiée, l'en-tête Host reste le nom d'origine, ce dont dépend
    // l'hôte virtuel qui sert le jeu.
    myHordesHttpClientBuilder.ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
    {
        ConnectCallback = async (context, cancellationToken) =>
        {
            var requestedHost = context.DnsEndPoint.Host;
            var targetHost = requestedHost.Equals("localhost", StringComparison.OrdinalIgnoreCase)
                             || requestedHost.EndsWith(".localhost", StringComparison.OrdinalIgnoreCase)
                ? "127.0.0.1"
                : requestedHost;

            var socket = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
            try
            {
                await socket.ConnectAsync(targetHost, context.DnsEndPoint.Port, cancellationToken);
                return new NetworkStream(socket, ownsSocket: true);
            }
            catch
            {
                socket.Dispose();
                throw;
            }
        }
    });
}
builder.Services.AddHttpClient(nameof(GestHordesRepository)).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler()
{
    UseCookies = true,
});
builder.Services.AddAuthorization();
builder.Services.AddControllers(config =>
{
    config.Filters.Add<MhoHeaderActionFilter>();
    config.Filters.Add<ApiExceptionFilter>();
    config.Filters.Add<JwtActionFilter>();
    config.Filters.Add<PreTownReadAccessFilter>();
}).AddJsonOptions(options =>
{
    options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
});

builder.Services.AddAutoMapper(opt =>
{
    opt.AllowNullDestinationValues = true;
    opt.LicenseKey = builder.Configuration["AutoMapper:LicenseKey"];
}, Assembly.GetAssembly(typeof(Program)));

builder.Services.AddSignalR(options =>
{
    options.AddFilter<JwtHubFilter>();
});

// Providers
builder.Services.AddScoped<IUserInfoProvider, UserInfoProvider>();
builder.Services.AddScoped<IMhoHeadersProvider, MhoHeadersProvider>();

// Admin
builder.Services.AddScoped<AdminService>();

// Configuration
builder.Services.AddSingleton<IMyHordesApiConfiguration, MyHordesApiConfiguration>();
builder.Services.AddSingleton<IGestHordesConfiguration, GestHordesConfiguration>();
builder.Services.AddSingleton<IBigBrothHordesConfiguration, BigBrothHordesConfiguration>();
builder.Services.AddSingleton<IFataMorganaConfiguration, FataMorganaConfiguration>();
builder.Services.AddSingleton<IZenHordesConfiguration, ZenHordesConfiguration>();
builder.Services.AddSingleton<IMyHordesTranslationsConfiguration, MyHordesTranslationsConfiguration>();
builder.Services.AddTransient<IMyHordesOptimizerSqlConfiguration, MyHordesOptimizerSqlConfiguration>();
builder.Services.AddSingleton<IMyHordesScrutateurConfiguration, MyHordesScrutateurConfiguration>();
builder.Services.AddSingleton<IDiscordBotConfiguration, DiscordBotConfiguration>();
builder.Services.AddSingleton<IAuthenticationConfiguration, AuthenticationConfiguration>();
builder.Services.AddSingleton<ITokenRateLimitConfiguration, TokenRateLimitConfiguration>();

builder.Services.AddSingleton<IMyHordesOptimizerFirebaseConfiguration, MyHordesOptimizerFirebaseConfiguration>();

// Repository
builder.Services.AddSingleton<IWebApiRepository, SimpleWebApiRepository>();
builder.Services.AddSingleton<IMyHordesCodeRepository, MyHordesCodeRepository>();

builder.Services.AddScoped<IMyHordesApiRepository, MyHordesApiRepository>();

builder.Services.AddScoped<IBigBrothHordesRepository, BigBrothHordesRepository>();
builder.Services.AddScoped<IFataMorganaRepository, FataMorganaRepository>();
builder.Services.AddScoped<IZenHordesRepository, ZenHordesRepository>();
builder.Services.AddScoped<IGestHordesRepository, GestHordesRepository>();

builder.Services.AddSingleton<IGlossaryRepository, GlossaryRepository>();

builder.Services.AddSingleton<ITranslastionRepository, GitlabWebApiTranslationRepository>();

// Services
builder.Services.AddScoped<IMyHordesFetcherService, MyHordesFetcherService>();
builder.Services.AddScoped<IExternalToolsService, ExternalToolsService>();
builder.Services.AddScoped<IMyHordesImportService, MyHordesImportService>();
builder.Services.AddScoped<ITownSnapshotService, TownSnapshotService>();
builder.Services.AddScoped<BankHistoryBackfillService>();
// Singleton : porte l'état de l'import global, qui survit à la requête qui l'a déclenché
builder.Services.AddSingleton<ImportJobRunner>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<ImportJobRunner>());
// Singleton : porte l'état des mises à jour d'outils externes, qui survit à la requête qui les a déclenchées
builder.Services.AddSingleton<ExternalToolsUpdateJobRunner>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<ExternalToolsUpdateJobRunner>());
// Verrou d'écriture des villes : forcément un singleton, il n'a de sens que partagé par tous.
builder.Services.AddSingleton<TownSyncLock>();
// Verrou des imports référentiels globaux (tables sans IdTown) : distinct de TownSyncLock, singleton
// pour la même raison.
builder.Services.AddSingleton<ReferentialImportLock>();
// Verrous des propositions de plan : en mémoire, partagés par tous les hubs.
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<BuildingPlanLockRegistry>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Interfaces.IBuildingPlanBroadcaster, BuildingPlanBroadcaster>();
builder.Services.AddHostedService<BuildingPlanLockSweeper>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanLockRegistry>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Interfaces.INightwatchPlanBroadcaster, MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanBroadcaster>();
builder.Services.AddHostedService<MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanLockSweeper>();
builder.Services.AddSingleton<ICampingPlanBroadcaster, MyHordesOptimizerApi.Services.Impl.CampingPlans.CampingPlanBroadcaster>();
builder.Services.AddSingleton<MyHordesOptimizerApi.Services.Impl.Expeditions.ExpeditionLockRegistry>();
builder.Services.AddHostedService<MyHordesOptimizerApi.Services.Impl.Expeditions.ExpeditionLockSweeper>();
builder.Services.AddScoped<IWishListService, WishListService>();
builder.Services.AddSingleton<IMinesweeperBoardGenerator, MinesweeperBoardGenerator>();
builder.Services.AddScoped<IMinesweeperService, MinesweeperService>();
builder.Services.AddSingleton<ITranslationService, TranslationService>();
builder.Services.AddSingleton<IMyHordesRuineService, MyHordesRuineService>();
builder.Services.AddSingleton<IGlossaryService, GlossaryService>();
builder.Services.AddScoped<IMyHordesOptimizerParametersService, MyHordesOptimizerParametersService>();
builder.Services.AddScoped<IMyHordesOptimizerMapService, MyHordesOptimizerMapService>();
builder.Services.AddScoped<MyHordesOptimizerApi.Services.Interfaces.ISoulZoneService, MyHordesOptimizerApi.Services.Impl.Maps.SoulZones.SoulZoneService>();
builder.Services.AddScoped<IMyHordesOptimizerEstimationService, MyHordesOptimizerEstimationService>();
builder.Services.AddScoped<IRefinementService, MyHordesOptimizerApi.Services.Impl.Estimations.Refinement.RefinementService>();
builder.Services.AddScoped<ICampingService, CampingService>();
builder.Services.AddScoped<ICitizenItemActionsProvider, CitizenItemActionsProvider>();
builder.Services.AddScoped<ICitizenDayStateEngine, CitizenDayStateEngine>();
builder.Services.AddScoped<ICitizenStateOrderRankingEngine, CitizenStateOrderRankingEngine>();
builder.Services.AddScoped<IAuthenticationService, AuthenticationService>();
// Singleton : le compteur par userKey doit survivre à la requête et être partagé entre GET/POST Token.
builder.Services.AddSingleton<ITokenRateLimiter, TokenRateLimiter>();
builder.Services.AddScoped<ITownAccessService, TownAccessService>();
builder.Services.AddScoped<IExpeditionService, ExpeditionService>();
builder.Services.AddScoped<IExpeditionLockScopeService, MyHordesOptimizerApi.Services.Impl.Expeditions.ExpeditionLockScopeService>();
builder.Services.AddScoped<IMapRouteService, MyHordesOptimizerApi.Services.Impl.MapRoutes.MapRouteService>();
builder.Services.AddScoped<IBuildingPlanService, MyHordesOptimizerApi.Services.Impl.BuildingPlans.BuildingPlanService>();
builder.Services.AddScoped<INightwatchPlanService, MyHordesOptimizerApi.Services.Impl.Nightwatch.NightwatchPlanService>();
builder.Services.AddScoped<ICampingPlanService, MyHordesOptimizerApi.Services.Impl.CampingPlans.CampingPlanService>();
builder.Services.AddScoped<IDailyProgramService, MyHordesOptimizerApi.Services.Impl.DailyProgram.DailyProgramService>();
builder.Services.AddScoped<ITownService, TownService>();
builder.Services.AddScoped<IGhoulService, MyHordesOptimizerApi.Services.Impl.Ghouls.GhoulService>();
builder.Services.AddScoped<IUserAccountService, UserAccountService>();
builder.Services.AddScoped<IDirectorySearchService, DirectorySearchService>();
builder.Services.AddScoped<INoteService, NoteService>();
builder.Services.AddScoped<IPreTownService, MyHordesOptimizerApi.Services.Impl.PreTowns.PreTownService>();
builder.Services.AddScoped<IPreTownLinkService, MyHordesOptimizerApi.Services.Impl.PreTowns.PreTownLinkService>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.WishListGroupMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.WishListItemMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.BuildingPlanMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.BuildingPlanSettingsMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.NightwatchPlanMerger>();
builder.Services.AddScoped<IPreTownMerger, MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers.NoteMerger>();
builder.Services.AddScoped<IMapThemeService, MapThemeService>();
builder.Services.AddScoped<IAddonParamSetService, AddonParamSetService>();
builder.Services.AddScoped<IForumStyleSetService, ForumStyleSetService>();
builder.Services.AddScoped<IUserWishListGroupService, UserWishListGroupService>();
builder.Services.AddScoped<IUserWishListZoneService, UserWishListZoneService>();
builder.Services.AddScoped<IETagVersionService, ETagVersionService>();

// Add the discord client to services
builder.Services.AddSingleton(new DiscordSocketClient(new DiscordSocketConfig
{
    GatewayIntents = GatewayIntents.AllUnprivileged
                     & ~GatewayIntents.GuildScheduledEvents
                     & ~GatewayIntents.GuildInvites,
}));
builder.Services.AddSingleton(sp =>
{
    var client = sp.GetRequiredService<DiscordSocketClient>();
    return new InteractionService(client, new InteractionServiceConfig
    {
        DefaultRunMode = RunMode.Async,
        LogLevel = LogSeverity.Info
    });
});
var jsonLocalizationManager = new JsonLocalizationManager(
        basePath: Path.Combine("DiscordBot", "Assets"),
        fileName: "messages"
    );
builder.Services.AddSingleton<ILocalizationManager>(jsonLocalizationManager);
builder.Services.AddHostedService<InteractionHandlingHostedService>();    // Add the slash command handler
builder.Services.AddHostedService<DiscordStartupHostedService>();         // Add the discord startup service
// Compteurs /aa et /timer : une seule instance, à la fois service hébergé (boucle d'échéances) et planificateur injecté dans les modules
builder.Services.AddSingleton<DiscordTimerHostedService>();
builder.Services.AddSingleton<IDiscordTimerScheduler>(sp => sp.GetRequiredService<DiscordTimerHostedService>());
builder.Services.AddHostedService(sp => sp.GetRequiredService<DiscordTimerHostedService>());
builder.Services.AddScoped<MapHistoryInterceptor>();
builder.Services.AddDbContext<MhoContext>((sp, options) => options
    .AddInterceptors(sp.GetRequiredService<MapHistoryInterceptor>())
    // Contrôles supplémentaires à la lecture, pour des messages d'erreur plus précis : en dev seulement.
    .EnableDetailedErrors(builder.Environment.IsDevelopment()), ServiceLifetime.Transient);
builder.Services.AddTransient<MyHordesOptimizerEnricher>();
builder.Services.AddHttpLogging(logging =>
{
    logging.LoggingFields = LogRedaction.HttpLoggingFields;
});

builder.Services.AddBearerAuthentication(builder.Configuration);

// Chiffre le claim JWT MHO_UserKey (AuthenticationService/JwtActionFilter/JwtHubFilter) : un JWT
// n'est signé, pas chiffré, son payload serait sinon lisible en clair par quiconque l'intercepte.
builder.Services.AddDataProtection();

builder.Services.AddRateLimiter(options =>
{
    options.AddConcurrencyLimiter(policyName: "MhoInRice", limiterOptions =>
     {
         limiterOptions.PermitLimit = builder.Configuration.GetSection("MhoApiLimit").GetValue<int>("PermitLimit");
         limiterOptions.QueueProcessingOrder = QueueProcessingOrder.OldestFirst;
         limiterOptions.QueueLimit = builder.Configuration.GetSection("MhoApiLimit").GetValue<int>("QueueLimit");
     });
    options.AddRefinementPolicy();
});

var app = builder.Build();

// Garde-fou de migration des clés de villes : une erreur de lecture du marqueur empêche le démarrage.
using (var guardScope = app.Services.CreateScope())
{
    var guardContext = guardScope.ServiceProvider.GetRequiredService<MhoContext>();
    var markerPresent = guardContext.Parameters.AsNoTracking()
        .Any(p => p.Name == TownIdentityStartupGuard.MarkerName && p.Value == "1");
    TownIdentityStartupGuard.Check(markerPresent, codeExpectsMigratedKeys: false);
}

// Tout premier middleware du pipeline : doit envelopper toute réponse, y compris celles produites
// par les middlewares ajoutés plus loin (HttpLogging, etc.).
app.UseResponseCompression();

if (app.Environment.IsDevelopment())
{
    app.UseDeveloperExceptionPage();
}
// configure CORS
// En développement seulement, on autorise les origines du jeu et du site lancés en local,
// pour pouvoir tester l'addon contre cette API.
// AllowAnyOrigin est impossible ici : il est incompatible avec AllowCredentials.
var allowedOrigins = app.Environment.IsDevelopment()
    ? new[] { "null", "http://myhordes.localhost", "https://myhordes.localhost", "http://localhost:4200" }
    : new[] { "null" };
app.UseCors(x => x
        .WithOrigins(allowedOrigins)
        .AllowAnyMethod()
        .AllowCredentials()
        .AllowAnyHeader());
app.Use((context, next) =>
{
    context.Request.EnableBuffering();
    return next();
});

app.UseHttpsRedirection();
app.UseRouting();
// Après le routage : les politiques posées sur une route ([EnableRateLimiting]) lisent son endpoint.
app.UseRateLimiter();

app.UseHttpLogging();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
// Sonde de disponibilité du site : sans BDD ni service externe, hors filtres MVC (JWT, en-têtes MHO).
app.MapGet("/health", () => Results.Ok()).AllowAnonymous();
app.MapHub<ExpeditionsHub>("/hub/expeditions");
app.MapHub<BuildingPlansHub>("/hub/building-plans");
app.MapHub<NightwatchPlansHub>("/hub/nightwatch-plans");
app.MapHub<CampingPlansHub>("/hub/camping-plans");

app.Run();
