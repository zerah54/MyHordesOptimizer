using AutoMapper;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.Citizen;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.MajCase;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Authentication;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.FataMorgana;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.GestHordes;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.HeroicAction;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.ZenHordes;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Extensions.Models;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Models.ExternalTools;
using MyHordesOptimizerApi.Models.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Bank;
using MyHordesOptimizerApi.Services.Impl.Items;
using MyHordesOptimizerApi.Services.Impl.Buildings;
using MyHordesOptimizerApi.Services.Impl.Gazette;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.MapRoutes;
using MyHordesOptimizerApi.Services.Impl.Maps;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Impl.Towns;
using MyHordesOptimizerApi.Services.Impl.Users;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using Newtonsoft.Json.Linq;
using IAuthenticationService = MyHordesOptimizerApi.Services.Interfaces.IAuthenticationService;
using ITownAccessService = MyHordesOptimizerApi.Services.Interfaces.ITownAccessService;
using IMyHordesFetcherService = MyHordesOptimizerApi.Services.Interfaces.IMyHordesFetcherService;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.ExternalTools
{
    public class ExternalToolsService : IExternalToolsService
    {
        protected ILogger<ExternalToolsService> Logger { get; private set; }
        protected IBigBrothHordesRepository BigBrothHordesRepository { get; private set; }
        protected IFataMorganaRepository FataMorganaRepository { get; private set; }
        protected IZenHordesRepository ZenHordesRepository { get; private set; }
        protected IGestHordesRepository GestHordesRepository { get; private set; }
        protected IMyHordesApiRepository MyHordesApiRepository { get; private set; }
        protected IMapper Mapper { get; private set; }
        protected IUserInfoProvider UserInfoProvider { get; private set; }
        protected IServiceScopeFactory ServiceScopeFactory { get; private set; }
        protected TownSyncLock TownSyncLock { get; private set; }
        protected IAuthenticationService AuthenticationService { get; private set; }
        protected IMyHordesScrutateurConfiguration MyHordesScrutateurConfiguration { get; private set; }
        protected ITownAccessService TownAccessService { get; private set; }
        protected IMyHordesFetcherService MyHordesFetcherService { get; private set; }

        public ExternalToolsService(ILogger<ExternalToolsService> logger,
            IBigBrothHordesRepository bigBrothHordesRepository,
            IFataMorganaRepository fataMorganaRepository,
            IZenHordesRepository zenHordesRepository,
            IGestHordesRepository gestHordesRepository,
            IMapper mapper,
            IUserInfoProvider userInfoProvider,
            IServiceScopeFactory serviceScopeFactory,
            IMyHordesApiRepository myHordesApiRepository,
            TownSyncLock townSyncLock,
            IAuthenticationService authenticationService,
            IMyHordesScrutateurConfiguration myHordesScrutateurConfiguration,
            ITownAccessService townAccessService,
            IMyHordesFetcherService myHordesFetcherService)
        {
            Logger = logger;
            BigBrothHordesRepository = bigBrothHordesRepository;
            FataMorganaRepository = fataMorganaRepository;
            ZenHordesRepository = zenHordesRepository;
            GestHordesRepository = gestHordesRepository;
            Mapper = mapper;
            UserInfoProvider = userInfoProvider;
            ServiceScopeFactory = serviceScopeFactory;
            MyHordesApiRepository = myHordesApiRepository;
            TownSyncLock = townSyncLock;
            AuthenticationService = authenticationService;
            MyHordesScrutateurConfiguration = myHordesScrutateurConfiguration;
            TownAccessService = townAccessService;
            MyHordesFetcherService = myHordesFetcherService;
        }

        public async Task<UpdateResponseDto> UpdateExternalsTools(UpdateRequestDto updateRequestDto, IExternalToolsProgressSink? sink = null)
        {
            sink ??= NullExternalToolsProgressSink.Instance;
            // Auteur de l'historique de carte pour toutes les tâches ci-dessous (scopes DI neufs).
            using var historyAuthor = MapHistoryScope.Begin(null, null, UserInfoProvider.UserId);
            var plan = ExternalToolsUpdatePlan.Build(updateRequestDto);
            var response = new UpdateResponseDto(updateRequestDto);
            var townDetails = updateRequestDto.TownDetails;
            var tasks = new List<Task>();

            // BBH, Fata et GH ne lisent ni le townId résolu ni le LastUpdateInfo MHO (préambule
            // ci-dessous) : elles démarrent donc immédiatement, sans attendre les deux allers-retours
            // DB qui ne concernent que MyHordes Optimizer.
            if (plan.Bbh)
            {
                var bbhTask = Task.Run(async () =>
                {
                    try
                    {
                        await BigBrothHordesRepository.UpdateAsync();
                        sink.Succeeded(ExternalToolId.BigBrothHordes, ExternalToolUpdateUnits.Map);
                    }
                    catch (WebApiException e)
                    {
                        LogUpdateFailure(e, "globale BBH", updateRequestDto);
                        response.MapResponseDto.BigBrothHordesStatus = $"{e.Message} : {e.Response}";
                        sink.Failed(ExternalToolId.BigBrothHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "globale BBH", updateRequestDto);
                        response.MapResponseDto.BigBrothHordesStatus = e.Message;
                        sink.Failed(ExternalToolId.BigBrothHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                });
                tasks.Add(bbhTask);
            }
            if (plan.Fata)
            {
                var fataTask = Task.Run(async () =>
                {
                    try
                    {
                        var fataRequestDto = Mapper.Map<FataMorganaUpdateRequestDto>(updateRequestDto);
                        fataRequestDto.UserId = UserInfoProvider.UserId;
                        fataRequestDto.UserKey = UserInfoProvider.UserKey!;
                        await FataMorganaRepository.UpdateAsync(fataRequestDto);
                        sink.Succeeded(ExternalToolId.FataMorgana, ExternalToolUpdateUnits.Map);
                    }
                    catch (WebApiException e)
                    {
                        LogUpdateFailure(e, "globale Fata", updateRequestDto);
                        response.MapResponseDto.FataMorganaStatus = $"{e.Message} : {e.Response}";
                        sink.Failed(ExternalToolId.FataMorgana, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "globale Fata", updateRequestDto);
                        response.MapResponseDto.FataMorganaStatus = e.Message;
                        sink.Failed(ExternalToolId.FataMorgana, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                });
                tasks.Add(fataTask);
            }
            if (plan.Zen)
            {
                var zenTask = Task.Run(async () =>
                {
                    try
                    {
                        var zenRequestDto = Mapper.Map<ZenHordesUpdateRequestDto>(updateRequestDto);
                        zenRequestDto.UserId = UserInfoProvider.UserId;
                        zenRequestDto.Key = UserInfoProvider.UserKey!;
                        await ZenHordesRepository.UpdateAsync(zenRequestDto);
                        sink.Succeeded(ExternalToolId.ZenHordes, ExternalToolUpdateUnits.Map);
                    }
                    catch (WebApiException e)
                    {
                        LogUpdateFailure(e, "ZenHordes", updateRequestDto);
                        response.MapResponseDto.ZenHordesStatus = $"{e.Message} : {e.Response}";
                        sink.Failed(ExternalToolId.ZenHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "ZenHordes", updateRequestDto);
                        response.MapResponseDto.ZenHordesStatus = e.Message;
                        sink.Failed(ExternalToolId.ZenHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                });
                tasks.Add(zenTask);
            }
            // Attendue par la MAJ citoyen GH : GH ne connaît la ville du joueur qu'après /majScript
            var ghTask = Task.CompletedTask;
            if (plan.GhMap)
            {
                ghTask = Task.Run(async () =>
                {
                    var ghFailed = false;
                    var ghCell = GestHordesCellOf(updateRequestDto);
                    try
                    {
                        await GestHordesRepository.UpdateAsync(ghCell != null ? Mapper.Map<GestHordesMajScriptRequest>(updateRequestDto) : null);
                        // /majScript ignore un sol vide : seul /api/majCase sait le vider
                        if (townDetails.IsChaos && ghCell?.Objects is { Count: 0 })
                        {
                            await GestHordesRepository.UpdateCellItemAsync(Mapper.Map<GestHordesMajCaseRequestDto>(updateRequestDto));
                        }
                    }
                    catch (WebApiException e)
                    {
                        LogUpdateFailure(e, "GH", updateRequestDto);
                        response.MapResponseDto.GestHordesApiStatus = $"{e.Message} : {e.Response}";
                        sink.Failed(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                        ghFailed = true;
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "GH", updateRequestDto);
                        response.MapResponseDto.GestHordesApiStatus = e.Message;
                        sink.Failed(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language));
                        ghFailed = true;
                    }

                    // Une seule fin pour une seule unité : sans ce garde-fou, un envoi réussi après un envoi
                    // en échec redonnerait une notification de succès sur une unité déjà close.
                    if (!ghFailed)
                    {
                        sink.Succeeded(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Map);
                    }
                });
                tasks.Add(ghTask);
            }

            // Le client envoie toujours le mapId (jamais le townId stable attribué par l'import global) :
            // on résout une fois ici et on réutilise cette valeur dans toutes les tâches parallèles.
            // Ce préalable, comme le LastUpdateInfo, n'est lu que par des unités MyHordes Optimizer :
            // son échec ne doit donc faire tomber que MHO, pas Gest'Hordes ni Fata Morgana.
            var resolvedTownId = 0;
            LastUpdateInfo? newLastUpdate = null;
            var mhoPreambleFailed = false;
            if (plan.NeedsTownId)
            {
                try
                {
                    using (var resolveScope = ServiceScopeFactory.CreateScope())
                    {
                        resolvedTownId = await resolveScope.ServiceProvider.GetRequiredService<MhoContext>().ResolveTownIdAsync(townDetails.TownId);
                    }
                    if (plan.NeedsLastUpdateInfo)
                    {
                        using var scope = ServiceScopeFactory.CreateScope();
                        var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                        newLastUpdate = await AddLastUpdateInfoAsync(dbContext, UserInfoProvider.GenerateLastUpdateInfo(), townDetails.TownId);
                        await dbContext.SaveChangesAsync();
                    }
                }
                catch (Exception e)
                {
                    // Changement de comportement par rapport à l'ancienne route (avant cette refonte) :
                    // une exception ici remontait alors non attrapée jusqu'au contrôleur (HTTP 500).
                    // Désormais elle est rattrapée, et l'ancienne route répond 200 avec un statut
                    // d'erreur porté par MapResponseDto.MhoApiStatus.
                    LogUpdateFailure(e, "préalable MHO", updateRequestDto);
                    sink.FailAllPending(ExternalToolUpdateUnits.Map, PlayerMessages.ForToolFailure(e).In(sink.Language), ExternalToolId.MyHordesOptimizer);
                    response.MapResponseDto.MhoApiStatus = e.Message;
                    mhoPreambleFailed = true;
                }
            }

            #region Maps
            // Référencée par les tâches Bags/Citizen/Digs ci-dessous : elles écrivent les mêmes
            // lignes (TownCitizens, MapCells/MapCellDigs) que mhoTask et doivent attendre sa fin
            // avant de démarrer, sans quoi leur résultat dépend de l'ordre d'exécution des tâches.
            Task? mhoTask = null;
            // Fourchettes de fouilles restantes observées pendant cette mise à jour, par case (x, y
            // absolus). Écrites par mhoTask, relues par digsTask APRÈS l'avoir attendue : une fouille
            // réussie déjà comprise dans une observation du moment ne doit pas être soustraite deux fois.
            var observedDigBounds = new Dictionary<(int X, int Y), DigBounds>();
            if (plan.MhoMap && !mhoPreambleFailed)
            {
                mhoTask = Task.Run(async () =>
                {
                    try
                    {
                        var me = await MyHordesApiRepository.GetMapForToolsUpdateAsync();

                        // On peut rejoindre une ville sans F5 : la MAJ peut précéder le login dans cette ville.
                        if (me.MapId.HasValue)
                        {
                            MyHordesFetcherService.QueuePictosImportInBackground(UserInfoProvider.UserId, me.MapId.Value);
                        }

                        if (me.MapId.HasValue && me.MapId.Value != UserInfoProvider.TownDetail?.TownId)
                        {
                            var simpleMe = Mapper.Map<SimpleMeDto>(me);
                            var renewedToken = AuthenticationService.CreateToken(simpleMe, UserInfoProvider.UserKey!);
                            sink.SetRenewedToken(new AuthenticationResponseDto { SimpleMe = simpleMe, Token = renewedToken });
                        }

                        // La carte et les citoyens viennent de la ville que MyHordes associe à la clé du
                        // joueur ; la ville écrite est celle envoyée par le client. Elles doivent être la
                        // même, sinon n'importe qui pourrait écrire sa carte et ses citoyens dans une autre
                        // ville (et s'y déclarer citoyen). Vérifié APRÈS le renouvellement du jeton : un
                        // client resté sur son ancienne ville récupère quand même le bon jeton.
                        if (me.MapId != townDetails.TownId)
                        {
                            throw new MhoForbiddenException($"La ville envoyée ({townDetails.TownId}) n'est pas celle du joueur dans MyHordes ({me.MapId?.ToString() ?? "aucune"}).", PlayerMessages.SentTownMismatch);
                        }

                        // Gazette : 2e appel minimal, seulement si celle du jour n'est pas encore en base.
                        // Hors verrou : un appel HTTP ne doit pas tenir le verrou de la ville.
                        MyHordesNews? gazetteNews = null;
                        if (me.Map?.Days > 1)
                        {
                            bool alreadyCaptured;
                            using (var gazetteScope = ServiceScopeFactory.CreateScope())
                            {
                                var gazetteDb = gazetteScope.ServiceProvider.GetRequiredService<MhoContext>();
                                alreadyCaptured = TownGazetteRecorder.IsCaptured(gazetteDb, await gazetteDb.ResolveTownIdAsync(townDetails.TownId), me.Map.Days.Value);
                            }
                            if (!alreadyCaptured)
                            {
                                var gazetteMap = (await MyHordesApiRepository.GetGazetteAsync()).Map;
                                // fields= n'est pas un contrat : un jour absent ou différent (la nuit est passée) invalide la gazette.
                                if (gazetteMap?.Days == me.Map.Days && me.Map.City != null)
                                {
                                    gazetteNews = gazetteMap?.City?.News;
                                    if (gazetteNews != null)
                                    {
                                        me.Map.City.News = gazetteNews;
                                    }
                                }
                            }
                        }

                        // Même clé que le login (GetSimpleMeAsync) : le mapId, jamais le townId
                        // résolu. Sans cet alignement, ce chemin et le login verrouillent deux
                        // sémaphores différents pour la même ville et ne s'excluent pas mutuellement.
                        await using var townLock = await TownSyncLock.AcquireTownAsync(-townDetails.TownId);

                        using var scope = ServiceScopeFactory.CreateScope();
                        var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                        await using var transaction = await dbContext.Database.BeginTransactionAsync();

                        var zones = me.Map!.Zones;
                        var itemResolver = new MyHordesItemResolver(await dbContext.Items.ToListAsync());
                        var listCells = new List<MapCell>();
                        var listCellItems = new List<MapCellItem>();
                        // Cases dont le sol est connu à l'instant (API MyHordes ou addon) : leurs objets
                        // en base sont remplacés, y compris par un sol vide.
                        var cellsWithKnownFloor = new List<MapCell>();

                        // Relu sous le verrou : le préalable a résolu la ville avant, une création ou une migration a pu passer depuis.
                        var townId = await dbContext.ResolveTownIdAsync(townDetails.TownId);
                        using var historyDay = MapHistoryScope.Begin(townId, me.Map!.Days > 0 ? me.Map.Days : null, UserInfoProvider.UserId);

                        // La garde ne concerne que la ligne provisoire -mapId : une ville stable n'en est jamais une.
                        if (townId == -me.MapId && TownCreation.HasTownIdCollision(dbContext, me, Logger))
                        {
                            throw new MhoConflictException($"La ville {me.MapId} recouvre une ligne provisoire d'une autre saison : MAJ ignorée.", PlayerMessages.TownOfOtherSeason);
                        }
                        Task<Town?> LoadTownEntityAsync() => dbContext.Towns
                            .Include(town => town.TownCitizens)
                            .Include(town => town.TownCadavers)
                            .FirstOrDefaultAsync(town => town.IdTown == townId);
                        var townEntity = await LoadTownEntityAsync();
                        if (townEntity == null)
                        {
                            // Le LastUpdateInfo du préalable vient d'un autre contexte : EF le réinsérerait.
                            var lastUpdate = await dbContext.LastUpdateInfos.FirstAsync(x => x.IdLastUpdateInfo == newLastUpdate!.IdLastUpdateInfo);
                            TownCreation.Create(dbContext, Mapper, me, lastUpdate, MyHordesScrutateurConfiguration);
                            await dbContext.SaveChangesAsync();
                            townEntity = await LoadTownEntityAsync();
                        }
                        if (townEntity != null)
                        {
                            // Mise à jour centralisée : on exploite tout le /json/me déjà payé
                            // (day, puits, porte, dimensions, coordonnées...), pas seulement 6 champs
                            townEntity.UpdateFromMapDetails(me.Map);
                            TownDayStateRecorder.Record(dbContext, townId, me.Map);
                            // Appel SÉPARÉ, et réservé à /json/me : c'est la seule source qui demande
                            // les trois rôles, et leur absence y signifie « plus personne ».
                            townEntity.UpdateRolesFromMapDetails(me.Map);
                            if (me.MapId > 0)
                            {
                                townEntity.MapId = me.MapId;
                            }
                            // Garde-fou : le joueur qui met à jour est dans cette ville, elle ne peut pas être terminée
                            townEntity.IsFinished = false;

                            // Citoyens, cadavres et banque : jusqu'ici seul le login (GetSimpleMeAsync)
                            // les persistait, ce chemin les laissait périmer entre deux connexions.
                            foreach (var myHordeCitizen in me.Map.Citizens ?? new List<MyHordesUserDto>())
                            {
                                var mappedCitizen = Mapper.Map<TownCitizen>(myHordeCitizen, opt => opt.SetDbContext(dbContext));
                                var existingCitizen = townEntity.TownCitizens.FirstOrDefault(citizen => citizen.IdUser == mappedCitizen.IdUser);
                                if (existingCitizen == null)
                                {
                                    mappedCitizen.IdTown = townId;
                                    mappedCitizen.IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo;
                                    dbContext.Add(mappedCitizen);
                                }
                                else
                                {
                                    existingCitizen.UpdateAllButKeysProperties(mappedCitizen, ignoreNull: true);
                                    existingCitizen.IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo;
                                }
                            }
                            // Les citoyens passés côté cadavres ne sont plus listés dans map.citizens :
                            // on marque leur ligne comme morte au lieu de la perdre (même logique que le login).
                            foreach (var myHordeCadaver in (me.Map.Cadavers ?? new List<MyHordesCitizenRankingDto>()).Where(cadaver => cadaver.Id.HasValue))
                            {
                                var mappedCadaver = Mapper.Map<TownCadaver>(myHordeCadaver, opt => opt.SetDbContext(dbContext));
                                var deadCitizen = townEntity.TownCitizens.FirstOrDefault(citizen => citizen.IdUser == mappedCadaver.IdUser);
                                if (deadCitizen != null)
                                {
                                    deadCitizen.Dead = true;
                                }
                                var existingCadaver = townEntity.TownCadavers.FirstOrDefault(cadaver => cadaver.IdUser == mappedCadaver.IdUser);
                                if (existingCadaver == null)
                                {
                                    mappedCadaver.IdTown = townId;
                                    mappedCadaver.IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo;
                                    dbContext.Add(mappedCadaver);
                                }
                                else
                                {
                                    existingCadaver.UpdateAllButKeysProperties(mappedCadaver, ignoreNull: true);
                                }
                            }
                            // Banque : version enregistrée seulement si l'état change, purge des jours écoulés au changement de jour.
                            if (me.Map.City?.Bank != null)
                            {
                                var mappedBankItems = me.Map.City.Bank
                                    .Select(item => (Source: item, Item: itemResolver.Resolve(item)))
                                    .Where(pair => pair.Item != null)
                                    .Select(pair => new TownBankItem
                                    {
                                        IdTown = townId,
                                        IdItem = pair.Item!.IdItem,
                                        IdItemNavigation = pair.Item,
                                        IsBroken = pair.Source.Broken,
                                        Count = pair.Source.Count,
                                        IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo
                                    })
                                    .ToList();
                                TownBankHistory.Record(dbContext, townId, me.Map.Days ?? townEntity.Day, newLastUpdate!.IdLastUpdateInfo, mappedBankItems, me.Map.City?.Buildings);
                            }
                            TownBuildingSync.Replace(dbContext, townId, newLastUpdate!.IdLastUpdateInfo, me.Map.City, Logger);
                            TownBuildingSync.ReplaceDefense(dbContext, townId, newLastUpdate.IdLastUpdateInfo, me.Map.City?.Defense);
                            // Sans liste de bâtiments dans la réponse, les niveaux en base seraient périmés.
                            if (gazetteNews != null && me.Map.City?.Buildings != null)
                            {
                                TownGazetteRecorder.Record(dbContext, townId, me.Map.Days!.Value, gazetteNews, newLastUpdate.IdLastUpdateInfo);
                            }
                        }

                        var allCell = await dbContext.MapCells.Where(cell => cell.IdTown == townId)
                                                              .ToListAsync();
                        // Nuits pas encore traitées : AVANT les observations, qui décrivent l'état d'après la nuit.
                        if (townEntity != null)
                        {
                            DigRegeneration.ApplyPendingNights(dbContext, townEntity, () => allCell, me.Map, MyHordesScrutateurConfiguration);
                        }
                        // Observations de l'état de fouille (état natif, note « zone épuisée », relevés du
                        // Fouineur) : après la régénération, dont elles exploitent l'historique.
                        int? observationDay = me.Map?.Days ?? townEntity?.Day;
                        var digObservations = townEntity != null && observationDay.HasValue
                            ? DigObservations.ForTown(dbContext, townEntity, observationDay.Value, MyHordesScrutateurConfiguration, () => allCell)
                            : DigObservations.WithoutHistory(MyHordesScrutateurConfiguration);
                        // Les identifiants de ruine et d'objet portés par la carte sont ceux de
                        // MyHordes : ce sont des auto-incréments de fixtures, ils se traduisent en
                        // clés MHO plutôt que de se recopier. Une entrée dont le mhId n'est pas
                        // encore renseigné est lue sous sa clé, ce qu'elle signifiait avant le
                        // découplage.
                        var clesRuineParMhId = (await dbContext.Ruins.ToListAsync())
                            .ToDictionary(ruin => ruin.MhId ?? ruin.IdRuin, ruin => ruin.IdRuin);
                        // X et Y sont les clés de la case. MyHordes les ajoute d'office, même non
                        // demandés, mais on ne s'appuie pas sur une chaîne `fields=` : sans
                        // coordonnées, la case n'est pas localisable.
                        // Index par position : la boucle parcourt toute la carte (jusqu'à 900 cases).
                        var allCellByPosition = new Dictionary<(int X, int Y), MapCell>(allCell.Count);
                        foreach (var knownCell in allCell)
                        {
                            allCellByPosition.TryAdd((knownCell.X, knownCell.Y), knownCell);
                        }
                        foreach (var zone in zones!.Where(zone => zone.X.HasValue && zone.Y.HasValue))
                        {
                            int? nbHero = null;
                            int? nbZombie = null;
                            bool? isDried = null;

                            // Details est désormais typé : le tableau vide que MyHordes renvoie pour
                            // les cases sans détail est traduit en null par EmptyPhpArrayConverter,
                            // ce qui remplace la désérialisation manuelle qui vivait ici.
                            var details = zone.Details;
                            if (details != null)
                            {
                                nbHero = details.H;
                                nbZombie = details.Z;
                                isDried = details.Dried;
                            }

                            // Le sentinel négatif (case enterrée) n'est pas un prototype du jeu :
                            // MHO lui réserve la ruine « bâtiment non déterré », de clé négative
                            // elle aussi. Aucune traduction ne doit y toucher.
                            int? type = zone.Building?.Type;
                            if (type.HasValue && type.Value >= 0)
                            {
                                if (clesRuineParMhId.TryGetValue(type.Value, out var cleRuine))
                                {
                                    type = cleRuine;
                                }
                                else
                                {
                                    Logger.LogWarning("UpdateMap : ruine {MhId} inconnue en {X}/{Y}, case laissée sans bâtiment.",
                                        type.Value, zone.X, zone.Y);
                                    type = null;
                                }
                            }
                            var existingCellModel = allCellByPosition.GetValueOrDefault((zone.X!.Value, zone.Y!.Value));
                            var cell = new MapCell()
                            {
                                IdTown = townId,
                                // Seule la case du joueur (la seule dont MyHordes renvoie details.dried) voit
                                // son contenu relevé : les autres ne reçoivent que les infos globales de la
                                // carte et gardent leur date (null ignoré par UpdateAllButKeysProperties).
                                IdLastUpdateInfo = isDried.HasValue ? newLastUpdate!.IdLastUpdateInfo : null,
                                X = zone.X!.Value,
                                Y = zone.Y!.Value,
                                IsTown = zone.X == me.Map!.City!.X && zone.Y == me.Map.City.Y,
                                IsVisitedToday = !Convert.ToBoolean(zone.Nvt),
                                IsNeverVisited = false,
                                DangerLevel = zone.Danger,
                                IdRuin = type,
                                NbZombie = nbZombie,
                                NbZombieKilled = null,
                                NbHero = nbHero,
                                IsRuinCamped = zone.Building?.Camped,
                                IsRuinDryed = zone.Building?.Dried,
                                NbRuinDig = zone.Building?.Dig,
                                Tag = zone.Tag
                            };
                            // Une case jamais vue en base (existingCellModel null) n'a pas encore d'IdCell :
                            // on référence `cell` en attendant l'insertion.
                            var cellModel = existingCellModel ?? cell;
                            if (zone.Items != null)
                            {
                                cellsWithKnownFloor.Add(cellModel);
                                cell.IdFloorLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo;
                                // IdItem est une clé étrangère : un objet non résolu est ignoré plutôt
                                // que rattaché à un identifiant inventé.
                                foreach (var item in zone.Items.Where(item => item.Uuid != null || item.Id.HasValue))
                                {
                                    var cleItem = itemResolver.Resolve(item)?.IdItem;
                                    if (cleItem == null)
                                    {
                                        Logger.LogWarning("UpdateMap : objet {Uuid}/{MhId} inconnu en {X}/{Y}, ignoré.",
                                            item.Uuid, item.Id, zone.X, zone.Y);
                                        continue;
                                    }
                                    var cellItem = new MapCellItem()
                                    {
                                        Count = item.Count,
                                        IdItem = cleItem.Value,
                                        // Normalisé : la clé doit égaler celle de la ligne en base (isBroken NOT NULL) pour que EF en fasse un UPDATE.
                                        IsBroken = item.Broken ?? false,
                                        // IdCell à jour dès la construction : le RemoveRange ci-dessous lit cette
                                        // valeur en mémoire (LINQ-to-Objects) avant tout AddRange/SaveChanges, donc
                                        // avant que EF ne résolve la FK depuis IdCellNavigation. Sans elle, le filtre
                                        // de suppression des anciennes lignes tombe à 0 pour toutes les cases connues
                                        // et ne supprime jamais rien, laissant les lignes persistantes d'une synchro à
                                        // l'autre percuter la clé primaire (idCell, idItem, isBroken) au prochain insert.
                                        IdCell = cellModel.IdCell,
                                        IdCellNavigation = cellModel
                                    };
                                    listCellItems.Add(cellItem);
                                }
                            }
                            if (existingCellModel != null)
                            {
                                existingCellModel.UpdateAllButKeysProperties(cell, ignoreNull: true);
                                listCells.Add(existingCellModel);
                            }
                            else
                            {
                                listCells.Add(cell);
                            }

                            // Fouilles restantes : l'excavation d'abord, puis l'état natif (case du joueur
                            // seulement), qui décrit la case après tout ce qui s'y est passé.
                            if (zone.Exc.HasValue)
                            {
                                bool isExcavated = zone.Exc.Value == 1;
                                // Sur une transition seulement : un premier relevé (null) ne dit pas QUAND
                                // l'excavation a eu lieu, ses objets ont pu être trouvés depuis.
                                if (isExcavated && cellModel.IsExcavated == false)
                                {
                                    cellModel.ApplyExcavation((MyHordesScrutateurConfiguration.MinItemAdd + MyHordesScrutateurConfiguration.MaxItemAdd) / 2.0,
                                        MyHordesScrutateurConfiguration.MaxItemAdd,
                                        MyHordesScrutateurConfiguration.MaxItemPerCell);
                                }
                                cellModel.IsExcavated = isExcavated;
                            }
                            // État natif (case du joueur) : lu à l'instant par le serveur, donc plus récent que
                            // la page lue par l'addon. Appliqué après les observations de la page (plus bas).
                            if (isDried.HasValue)
                            {
                                digObservations.ObserveAuthoritative(cellModel, isDried.Value ? DigBounds.Depleted : DigBounds.NotDepleted);
                            }
                        }
                        if (UpdateRequestMapToolsToUpdateDetailsDto.IsCell(updateRequestDto.Map!.ToolsToUpdate.IsMyHordesOptimizer) && updateRequestDto.Map.Cell != null)
                        {
                            UpdateCellInfoDto updateCellDto = updateRequestDto.Map.Cell;
                            var realX = updateRequestDto.TownDetails.TownX + updateCellDto.X;
                            var realY = updateRequestDto.TownDetails.TownY - updateCellDto.Y;

                            var cellToUpdate = listCells.Single(cell => cell.X == realX && cell.Y == realY);
                            foreach (var bounds in PageCellReading.Apply(updateCellDto, cellToUpdate, allCell, digObservations, newLastUpdate!.IdLastUpdateInfo))
                            {
                                RecordDigBounds(observedDigBounds, realX, realY, bounds);
                            }
                            if (updateCellDto.Objects != null)
                            {
                                // Sol relevé par l'addon (ville en chaos, où l'API n'en donne pas) : il remplace
                                // celui de la case.
                                listCellItems.RemoveAll(item => item.IdCellNavigation == cellToUpdate || (cellToUpdate.IdCell != 0 && item.IdCell == cellToUpdate.IdCell));
                                listCellItems.AddRange(MapPageFloor(updateCellDto.Objects, cellToUpdate));
                                cellsWithKnownFloor.Add(cellToUpdate);
                            }
                            await PlacePageCitizensAsync(dbContext, townId, updateCellDto.CitizenId, realX, realY, newLastUpdate.IdLastUpdateInfo);
                        }
                        foreach (var (observedCell, observedBounds) in digObservations.ApplyAuthoritative())
                        {
                            RecordDigBounds(observedDigBounds, observedCell.X, observedCell.Y, observedBounds);
                        }
                        // Les cases existantes sont suivies par EF et déjà mises à jour : seules les nouvelles sont à ajouter.
                        var knownCells = new HashSet<MapCell>(allCell);
                        foreach (var newCell in listCells.Where(cell => !knownCells.Contains(cell)))
                        {
                            dbContext.Add(newCell);
                        }
                        // Ne plus vider les MapCellDig ici : digsTask (voir plus bas) fait déjà l'upsert
                        // exact par (case, citoyen, jour). Ce RemoveRange sur toute la grille effaçait la
                        // fouille des AUTRES citoyens à chaque MAJ carte, sans exception ni log.
                        if (cellsWithKnownFloor.Count > 0)
                        {
                            // Par case et non par objet : un sol devenu vide doit aussi effacer les anciens objets.
                            var knownFloorCellIds = cellsWithKnownFloor.Where(cell => cell.IdCell != 0).Select(cell => cell.IdCell).Distinct().ToList();
                            // Même SaveChanges : EF change un objet supprimé puis rajouté avec la même clé en UPDATE, d'où aucune version fantôme au sol vide.
                            dbContext.MapCellItems.RemoveRange(await dbContext.MapCellItems.Where(cellItem => knownFloorCellIds.Contains(cellItem.IdCell)).ToListAsync());
                            dbContext.MapCellItems.AddRange(listCellItems);
                        }
                        // Itinéraires créés dans MyHordes : instantané du jour, remplacé en bloc (le jeu les
                        // efface chaque nuit). Rien n'est touché si MyHordes ne les a pas renvoyés.
                        if (townEntity != null && observationDay.HasValue && me.Map?.Expeditions != null)
                        {
                            var authorIds = me.Map.Expeditions
                                .Select(expedition => expedition?.Author?.Id)
                                .Where(authorId => authorId.HasValue)
                                .Select(authorId => authorId!.Value)
                                .Distinct()
                                .ToList();
                            var knownAuthorIds = await dbContext.Users
                                .Where(user => authorIds.Contains(user.IdUser))
                                .Select(user => user.IdUser)
                                .ToHashSetAsync();
                            dbContext.MapRouteGames.RemoveRange(await dbContext.MapRouteGames.Where(gameRoute => gameRoute.IdTown == townId).ToListAsync());
                            dbContext.MapRouteGames.AddRange(MapRouteGames.FromMyHordes(me.Map.Expeditions, townId, observationDay.Value,
                                townEntity.Width, townEntity.Height, knownAuthorIds, newLastUpdate!.IdLastUpdateInfo));
                        }
                        await dbContext.SaveChangesAsync();
                        // Après le SaveChanges du sol (une zone vidée par cette synchro doit être vue à 0 case) ;
                        // aucun ChangeTracker.Clear() ne doit s'intercaler avant le SaveChanges suivant.
                        if (townEntity != null)
                        {
                            await ReplaceSoulZonesAsync(scope.ServiceProvider, dbContext, townEntity, updateRequestDto);
                        }
                        await transaction.CommitAsync();
                        sink.Succeeded(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Map);
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "carte MHO", updateRequestDto);
                        response.MapResponseDto.MhoApiStatus = e.Message;
                        var message = PlayerMessages.ForToolFailure(e).In(sink.Language);
                        // Ici et non dans une tâche à part : les sacs, statuts et fouilles attendent la fin de celle-ci.
                        if (PageCellReading.IsMyHordesUnavailable(e)
                            && await TrySavePageReadingsAsync(updateRequestDto, resolvedTownId, newLastUpdate!.IdLastUpdateInfo, observedDigBounds))
                        {
                            message = $"{message} {PlayerMessages.PageReadingsSaved.In(sink.Language)}";
                        }
                        sink.Failed(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Map, message);
                    }
                });
                tasks.Add(mhoTask);
            }
            #endregion

            #region Bag
            if (plan.MhoBags && !mhoPreambleFailed)
            {
                var mHOBagTask = Task.Run(async () =>
                {
                    try
                    {
                        // mhoTask écrit aussi TownCitizens pour cette ville : on attend sa fin avant
                        // d'y toucher, puis on prend le même verrou pour s'exclure d'un autre joueur
                        // de la même ville en train de faire la même mise à jour.
                        if (mhoTask != null) await mhoTask;
                        // Après mhoTask : si elle a confirmé la ville auprès de MyHordes, elle y a aussi inscrit le
                        // joueur (cas d'un jeton resté sur l'ancienne ville). Sinon, il faut en être citoyen.
                        await TownAccessService.EnsureCanWriteTownAsync(resolvedTownId, townDetails.TownId);
                        await using var townLock = await TownSyncLock.AcquireTownAsync(-townDetails.TownId);

                        await UpdateBagsAsync(resolvedTownId, updateRequestDto.Bags!.Contents);
                        sink.Succeeded(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Bags);
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "sacs MHO", updateRequestDto);
                        response.BagsResponseDto.MhoStatus = e.Message;
                        sink.Failed(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Bags, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                });
                tasks.Add(mHOBagTask);
            }
            #endregion

            #region Citizen

            try
            {
                var townCitizenDetail = new TownCitizen()
                {
                    IdTown = resolvedTownId,
                    IdUser = UserInfoProvider.UserId
                };
                var ghUpdateCitizenRequest = new GestHordesMajCitizenRequest(UserInfoProvider.UserId, UserInfoProvider.UserKey!);

                var patchHomeMho = false;
                if (updateRequestDto.Amelios != null)
                {
                    if (updateRequestDto.Amelios.ToolsToUpdate.IsMyHordesOptimizer)
                    {
                        var homeDetail = Mapper.Map<TownCitizen>(updateRequestDto.Amelios.Values);
                        townCitizenDetail.ImportHomeDetail(homeDetail);
                        patchHomeMho = true;
                    }
                    if (updateRequestDto.Amelios.ToolsToUpdate.IsGestHordes)
                    {
                        ghUpdateCitizenRequest.Maison = Mapper.Map<GestHordesMajCitizenMaisonDto>(updateRequestDto.Amelios.Values);
                    }
                }

                var patchChestMho = false;
                List<UpdateObjectDto>? chestItemsToApply = null;
                if (updateRequestDto.Chest != null && updateRequestDto.Chest.ToolsToUpdate.IsMyHordesOptimizer)
                {
                    chestItemsToApply = updateRequestDto.Chest.Contents;
                    patchChestMho = true;
                }

                var patchHeroicActionMho = false;
                if (updateRequestDto.HeroicActions != null)
                {
                    var heroicActionDetail = GetHeroicActionCitizenDetail(updateRequestDto.HeroicActions.Actions);
                    if (updateRequestDto.HeroicActions.ToolsToUpdate.IsMyHordesOptimizer)
                    {
                        townCitizenDetail.ImportHeroicActionDetail(heroicActionDetail);
                        patchHeroicActionMho = true;
                    }
                    if (updateRequestDto.HeroicActions.ToolsToUpdate.IsGestHordes)
                    {
                        var ghActionHero = Mapper.Map<GestHordesMajCitizenActionsHeroDto>(heroicActionDetail);
                        ghUpdateCitizenRequest.ActionsHero.ImportHeroicActionDetail(ghActionHero);
                    }
                }

                var patchStatusMho = false;
                if (updateRequestDto.Status != null)
                {
                    var statusDetail = GetTownCitizenStatusDetail(updateRequestDto.Status.Values);
                    if (updateRequestDto.Status.ToolsToUpdate.IsMyHordesOptimizer)
                    {
                        townCitizenDetail.ImportStatusDetail(statusDetail);
                        patchStatusMho = true;
                    }
                    if (updateRequestDto.Status.ToolsToUpdate.IsGestHordes)
                    {
                        var ghStatus = Mapper.Map<GestHordesMajCitizenActionsHeroDto>(statusDetail);
                        ghUpdateCitizenRequest.ActionsHero.ImportStatusDetail(ghStatus);
                    }
                }

                if (plan.MhoCitizen && !mhoPreambleFailed)
                {
                    var mHOCitizenDetailTask = Task.Run(async () =>
                    {
                        try
                        {
                            // mhoTask écrit aussi la ligne TownCitizens du joueur courant : on attend
                            // sa fin, puis on prend le même verrou par ville qu'elle (autre joueur de
                            // la même ville en train de synchroniser en parallèle).
                            if (mhoTask != null) await mhoTask;
                            // Après mhoTask : si elle a confirmé la ville auprès de MyHordes, elle y a aussi inscrit le
                            // joueur (cas d'un jeton resté sur l'ancienne ville). Sinon, il faut en être citoyen.
                            await TownAccessService.EnsureCanWriteTownAsync(resolvedTownId, townDetails.TownId);
                            await using var townLock = await TownSyncLock.AcquireTownAsync(-townDetails.TownId);

                            using var scope = ServiceScopeFactory.CreateScope();
                            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                            await using var transaction = await dbContext.Database.BeginTransactionAsync();
                            if (patchHomeMho)
                            {
                                townCitizenDetail.IdLastUpdateInfoHome = newLastUpdate!.IdLastUpdateInfo;
                            }
                            if (patchStatusMho)
                            {
                                townCitizenDetail.IdLastUpdateInfoStatus = newLastUpdate!.IdLastUpdateInfo;
                            }
                            if (patchHeroicActionMho)
                            {
                                townCitizenDetail.IdLastUpdateInfoHeroicAction = newLastUpdate!.IdLastUpdateInfo;
                            }
                            var citizenDetail = await dbContext.TownCitizens
                                .Include(x => x.IdChestNavigation)
                                .ThenInclude(x => x!.ChestItems)
                                .SingleAsync(citizen => citizen.IdTown == townCitizenDetail.IdTown && citizen.IdUser == townCitizenDetail.IdUser);
                            citizenDetail.UpdateAllButKeysProperties(townCitizenDetail, ignoreNull: true);
                            if (patchChestMho)
                            {
                                ReplaceChestItems(dbContext, citizenDetail, chestItemsToApply!, newLastUpdate!.IdLastUpdateInfo);
                            }
                            if (patchStatusMho && updateRequestDto.Status!.Day is int statusDay)
                            {
                                SyncHomePoolFromStatus(dbContext, citizenDetail, statusDay, updateRequestDto.Status.Values.Contains(GoodSmellStatus), newLastUpdate!.IdLastUpdateInfo);
                            }
                            // citizenDetail est suivi : seules les colonnes modifiées partent dans l'UPDATE.
                            await dbContext.SaveChangesAsync();
                            await transaction.CommitAsync();
                            sink.Succeeded(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Citizen);
                        }
                        catch (Exception e)
                        {
                            LogUpdateFailure(e, "citoyen MHO", updateRequestDto);
                            response.HeroicActionsResponseDto.MhoStatus = e.Message;
                            response.StatusResponseDto.MhoStatus = e.Message;
                            response.HomeResponseDto.MhoStatus = e.Message;
                            response.ChestResponseDto.MhoStatus = e.Message;
                            sink.Failed(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Citizen, PlayerMessages.ForToolFailure(e).In(sink.Language));
                        }
                    });
                    tasks.Add(mHOCitizenDetailTask);
                }

                if (plan.GhCitizen)
                {
                    var gHCitizenDetailTask = Task.Run(async () =>
                    {
                        try
                        {
                            await ghTask;
                            await GestHordesRepository.UpdateCitizenAsync(ghUpdateCitizenRequest);
                            sink.Succeeded(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Citizen);
                        }
                        catch (Exception e)
                        {
                            LogUpdateFailure(e, "citoyen GH", updateRequestDto);
                            response.HeroicActionsResponseDto.GestHordesStatus = e.Message;
                            response.StatusResponseDto.GestHordesStatus = e.Message;
                            response.HomeResponseDto.GestHordesStatus = e.Message;
                            sink.Failed(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Citizen, PlayerMessages.ForToolFailure(e).In(sink.Language));
                        }
                    });
                    tasks.Add(gHCitizenDetailTask);
                }
            }
            catch (Exception e)
            {
                LogUpdateFailure(e, "inconnue", updateRequestDto);
                response.HeroicActionsResponseDto.MhoStatus = e.Message;
                response.HeroicActionsResponseDto.GestHordesStatus = e.Message;
                response.StatusResponseDto.MhoStatus = e.Message;
                response.HomeResponseDto.MhoStatus = e.Message;
                response.HomeResponseDto.GestHordesStatus = e.Message;
                // Un Failed sur une unité non déclarée volerait le solde d'une autre unité du même
                // outil (ex. la Map de MHO encore en cours) : ne notifier que les unités du plan.
                if (plan.MhoCitizen) sink.Failed(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Citizen, PlayerMessages.ForToolFailure(e).In(sink.Language));
                if (plan.GhCitizen) sink.Failed(ExternalToolId.GestHordes, ExternalToolUpdateUnits.Citizen, PlayerMessages.ForToolFailure(e).In(sink.Language));
            }

            #endregion

            #region SuccesDig

            if (plan.MhoDigs && !mhoPreambleFailed)
            {
                var digsTask = Task.Run(async () =>
                {
                    var successedDig = updateRequestDto.SuccessedDig;
                    try
                    {
                        // mhoTask écrit les mêmes cases (fouilles restantes) : on attend sa fin, puis on prend
                        // le même verrou par ville (autre joueur de la même ville en train de synchroniser).
                        if (mhoTask != null) await mhoTask;
                        // Après mhoTask : si elle a confirmé la ville auprès de MyHordes, elle y a aussi inscrit le
                        // joueur (cas d'un jeton resté sur l'ancienne ville). Sinon, il faut en être citoyen.
                        await TownAccessService.EnsureCanWriteTownAsync(resolvedTownId, townDetails.TownId);
                        await using var townLock = await TownSyncLock.AcquireTownAsync(-townDetails.TownId);

                        using var scope = ServiceScopeFactory.CreateScope();
                        var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                        await using var transaction = await dbContext.Database.BeginTransactionAsync();

                        var realX = updateRequestDto.TownDetails.TownX + successedDig!.Cell.X;
                        var realY = updateRequestDto.TownDetails.TownY - successedDig.Cell.Y;
                        var townId = resolvedTownId;
                        // Sans MAJ de carte, le contexte ambiant n'a ni ville ni jour : sans cela la fouille du jour est écartée de la version.
                        using var historyDay = MapHistoryScope.Begin(townId, successedDig.Cell.Day, UserInfoProvider.UserId);

                        var digCell = await dbContext.MapCells.SingleAsync(cell => cell.IdTown == townId
                                                                         && cell.X == realX
                                                                         && cell.Y == realY);
                        var cellId = digCell.IdCell;
                        var day = successedDig.Cell.Day;
                        // Fouilles déjà enregistrées pour la case et le jour, en une requête (suivies : mises à jour en place).
                        var cellDigByUser = (await dbContext.MapCellDigs.Where(cellDig => cellDig.IdCell == cellId && cellDig.Day == day)
                                                                        .ToListAsync())
                                            .ToDictionary(cellDig => cellDig.IdUser);
                        // Écart avec les fouilles réussies déjà enregistrées pour (case, citoyen, jour) :
                        // les fouilles restantes en sont nettes, seul l'écart s'y reporte.
                        int successDelta = 0;
                        foreach (var dig in successedDig.Values)
                        {
                            var cellDigModel = cellDigByUser.GetValueOrDefault(dig.CitizenId);
                            successDelta += dig.SuccessDigs - (cellDigModel?.NbSucces ?? 0);
                            if (cellDigModel == null)
                            {
                                cellDigModel = new MapCellDig()
                                {
                                    Day = successedDig.Cell.Day,
                                    IdCell = cellId,
                                    IdUser = dig.CitizenId,
                                    NbSucces = dig.SuccessDigs,
                                    NbTotalDig = dig.TotalDigs,
                                    IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo
                                };
                                dbContext.Add(cellDigModel);
                                cellDigByUser[dig.CitizenId] = cellDigModel;
                            }
                            else
                            {
                                cellDigModel.NbSucces = dig.SuccessDigs;
                                cellDigModel.NbTotalDig = dig.TotalDigs;
                                cellDigModel.IdLastUpdateInfo = newLastUpdate!.IdLastUpdateInfo;
                            }
                        }
                        digCell.ApplySuccessfulDigsDelta(successDelta);
                        // Une observation faite pendant cette même mise à jour (état natif, relevé du
                        // Fouineur) comprend déjà ces fouilles : elle reste la référence.
                        if (observedDigBounds.TryGetValue((realX, realY), out var observed))
                        {
                            digCell.ClampRemaining(observed);
                        }
                        await dbContext.SaveChangesAsync();
                        await transaction.CommitAsync();
                        sink.Succeeded(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Digs);
                    }
                    catch (Exception e)
                    {
                        LogUpdateFailure(e, "fouilles MHO", updateRequestDto);
                        response.DigResponseDto.MhoStatus = e.Message;
                        sink.Failed(ExternalToolId.MyHordesOptimizer, ExternalToolUpdateUnits.Digs, PlayerMessages.ForToolFailure(e).In(sink.Language));
                    }
                });
                tasks.Add(digsTask);
            }

            #endregion

            await Task.WhenAll(tasks);
            return response;
        }

        public async Task<List<CaseGH>> UpdateGHZoneRegenAsync(UpdateZoneRegenDto requestDto)
        {
            var xVille = requestDto.TownX;
            var yVille = requestDto.TownY;
            var totalX = requestDto.MapNbX;
            var totalY = requestDto.MapNbY;
            var zone = requestDto.Direction;
            var casesRegen = new List<CaseGH>();

            switch (zone)
            {
                case "N":
                    casesRegen = GetRegenNord(requestDto);
                    break;
                case "NE":
                    var zoneNord = GetRegenNord(requestDto);
                    var zoneEst = GetRegenEst(requestDto);
                    for (var y = yVille - 1; y >= 0; y--)
                    {
                        for (var x = xVille + 1; x < totalX; x++)
                        {
                            casesRegen.Add(new CaseGH(x, y));
                        }
                    }
                    casesRegen.RemoveAll(zone => zoneNord.Contains(zone) || zoneEst.Contains(zone));
                    break;
                case "E":
                    casesRegen = GetRegenEst(requestDto);
                    break;
                case "S":
                    casesRegen = GetRegenSud(requestDto);
                    break;
                case "SE":
                    var zoneSud = GetRegenSud(requestDto);
                    zoneEst = GetRegenEst(requestDto);
                    for (var y = yVille + 1; y < totalY; y++)
                    {
                        for (var x = xVille + 1; x < totalX; x++)
                        {
                            casesRegen.Add(new CaseGH(x, y));
                        }
                    }
                    casesRegen.RemoveAll(zone => zoneSud.Contains(zone) || zoneEst.Contains(zone));
                    break;
                case "SW":
                    zoneSud = GetRegenSud(requestDto);
                    var zoneOuest = GetRegenOuest(requestDto);
                    zoneOuest = GetRegenOuest(requestDto);
                    for (var y = yVille + 1; y < totalY; y++)
                    {
                        for (var x = xVille + -1; x >= 0; x--)
                        {
                            casesRegen.Add(new CaseGH(x, y));
                        }
                    }
                    casesRegen.RemoveAll(zone => zoneSud.Contains(zone) || zoneOuest.Contains(zone));
                    break;
                case "W":
                    casesRegen = GetRegenOuest(requestDto);
                    break;
                case "NW":
                    zoneNord = GetRegenNord(requestDto);
                    zoneOuest = GetRegenOuest(requestDto);
                    for (var y = yVille - 1; y >= 0; y--)
                    {
                        for (var x = xVille + -1; x >= 0; x--)
                        {
                            casesRegen.Add(new CaseGH(x, y));
                        }
                    }
                    casesRegen.RemoveAll(zone => zoneNord.Contains(zone) || zoneOuest.Contains(zone));
                    break;
            }
            List<dynamic> cellToUpdate = requestDto.DynamicsCells.Where(cell => casesRegen.Any(caseRegen => cell.x == caseRegen.X && cell.y == caseRegen.Y)).ToList();
            foreach (var cell in cellToUpdate)
            {
                var jObject = cell as JObject;
                var nbPelle = 0;
                var idPelle = -1;
                var idMax = -1;
                foreach (var key in jObject!.Children())
                {
                    var prop = key as JProperty;
                    if (prop != null && prop.Name.IndexOf("idObjet") > 0)
                    {
                        Match match = Regex.Match(prop.Name, "(\\d+)");
                        var idObj = int.Parse(match.Value);
                        if (idObj > idMax)
                        {
                            idMax = idObj;
                        }
                        var value = prop.Value;
                        if (value.Value<string>() == "5001")
                        {
                            idPelle = idObj;
                            nbPelle = jObject.Property($"dataObjet[{idPelle}][nbr]")!.Value.Value<int>();
                        }
                    }
                }
                nbPelle++;
                if (idPelle == -1)
                {
                    jObject.Add(new JProperty($"dataObjet[{idMax + 1}][nbr]", nbPelle));
                    jObject.Add(new JProperty($"dataObjet[{idMax + 1}][idObjet]", 5001));
                    jObject.Add(new JProperty($"dataObjet[{idMax + 1}][type]", 4));
                }
                else
                {
                    jObject[$"dataObjet[{idPelle}][nbr]"] = nbPelle;
                }
            }
            await GestHordesRepository.UpdateGHZoneRegenAsync(requestDto.PHPSESSID, cellToUpdate);
            return casesRegen;
        }

        #region GH

        /// <summary>
        /// Case destinée à Gest'Hordes : la sienne, remplie selon ses options. Les addons antérieurs passent GH
        /// en mode « cell » et ne remplissent que la case partagée (ponytail: repli à retirer quand ils auront disparu).
        /// </summary>
        /// <summary>Échec d'une unité de la MAJ : exception en Warning, requête complète (volumineuse) en Debug seulement.</summary>
        private void LogUpdateFailure(Exception e, string unit, UpdateRequestDto updateRequestDto)
        {
            Logger.LogWarning(e, "Exception pendant la MAJ {Unit} (ville {TownId}, joueur {UserId})",
                unit, updateRequestDto.TownDetails?.TownId, UserInfoProvider.UserId);
            if (Logger.IsEnabled(LogLevel.Debug))
            {
                Logger.LogDebug("Requête de la MAJ {Unit} en échec : {Request}", unit, updateRequestDto.ToJson());
            }
        }

        private static UpdateCellInfoDto? GestHordesCellOf(UpdateRequestDto dto)
        {
            return dto.Map!.GestHordesCell
                   ?? (UpdateRequestMapToolsToUpdateDetailsDto.IsCell(dto.Map.ToolsToUpdate.IsGestHordes) ? dto.Map.Cell : null);
        }

        #region ZoneRegen

        private List<CaseGH> GetRegenNord(UpdateZoneRegenDto requestDto)
        {
            var xVille = requestDto.TownX;
            var yVille = requestDto.TownY;
            var totalX = requestDto.MapNbX;
            var casesRegen = new List<CaseGH>();
            var count = 0;

            for (var y = yVille - 1; y >= 0; y--)
            {
                count++;
                int offSet = count / 2;
                for (var x = xVille - offSet; x <= xVille + offSet; x++)
                {
                    if (x >= 0 && x <= totalX)
                    {
                        casesRegen.Add(new CaseGH(x, y));
                    }
                }
            }
            return casesRegen;
        }

        private List<CaseGH> GetRegenEst(UpdateZoneRegenDto requestDto)
        {
            var xVille = requestDto.TownX;
            var yVille = requestDto.TownY;
            var totalX = requestDto.MapNbX;
            var casesRegen = new List<CaseGH>();
            var count = 0;

            for (var x = xVille + 1; x < totalX; x++)
            {
                count++;
                int offSet = count / 2;
                for (var y = yVille - offSet; y <= yVille + offSet; y++)
                {
                    if (x >= 0 && x <= totalX)
                    {
                        casesRegen.Add(new CaseGH(x, y));
                    }
                }
            }
            return casesRegen;
        }

        private List<CaseGH> GetRegenSud(UpdateZoneRegenDto requestDto)
        {
            var xVille = requestDto.TownX;
            var yVille = requestDto.TownY;
            var totalX = requestDto.MapNbX;
            var totalY = requestDto.MapNbY;
            var casesRegen = new List<CaseGH>();
            var count = 0;

            for (var y = yVille + 1; y < totalY; y++)
            {
                count++;
                int offSet = count / 2;
                for (var x = xVille - offSet; x <= xVille + offSet; x++)
                {
                    if (x >= 0 && x <= totalX)
                    {
                        casesRegen.Add(new CaseGH(x, y));
                    }
                }
            }
            return casesRegen;
        }

        private List<CaseGH> GetRegenOuest(UpdateZoneRegenDto requestDto)
        {
            var xVille = requestDto.TownX;
            var yVille = requestDto.TownY;
            var totalX = requestDto.MapNbX;
            var casesRegen = new List<CaseGH>();
            var count = 0;

            for (var x = xVille - 1; x >= 0; x--)
            {
                count++;
                int offSet = count / 2;
                for (var y = yVille - offSet; y <= yVille + offSet; y++)
                {
                    if (x >= 0 && x <= totalX)
                    {
                        casesRegen.Add(new CaseGH(x, y));
                    }
                }
            }
            return casesRegen;
        }

        #endregion

        #endregion

        #region Bags

        /// <summary>Chaman de la ville : porteur du rôle, ou citoyen dont le métier est « shaman ».</summary>
        private static bool IsShamanOfTown(MhoContext dbContext, Town town, int townId, int userId)
        {
            return town.IdShaman == userId
                || dbContext.TownCitizens.AsNoTracking().Any(citizen => citizen.IdTown == townId && citizen.IdUser == userId && citizen.JobUid == "shaman");
        }

        /// <summary>Écarte les objets dont l'IdItem n'existe pas dans le référentiel local (icône non résolue côté addon, référentiel pas à jour...), en journalisant chacun pour diagnostic immédiat plutôt que de laisser la violation de clé étrangère faire échouer tout le SaveChanges.</summary>
        private List<UpdateObjectDto> FilterKnownItems(HashSet<int> validItemIds, List<UpdateObjectDto> items, string context, int townId, int userId)
        {
            var known = new List<UpdateObjectDto>();
            foreach (var item in items)
            {
                if (validItemIds.Contains(item.Id))
                {
                    known.Add(item);
                }
                else
                {
                    Logger.LogWarning("{Context} : objet {IdItem} inconnu (ville {TownId}, utilisateur {UserId}), ignoré.",
                        context, item.Id, townId, userId);
                }
            }
            return known;
        }

        /// <summary>
        /// Ajoute au contexte le LastUpdateInfo de <paramref name="dto"/>, après avoir créé son joueur s'il manque (clé étrangère vers Users).
        /// <paramref name="unlockedMapId"/> : ville dont l'appelant ne tient pas encore le verrou, pris le temps de cette création.
        /// </summary>
        private LastUpdateInfo AddLastUpdateInfo(MhoContext dbContext, LastUpdateInfoDto dto, int? unlockedMapId = null)
        {
            if (!dbContext.Users.Any(user => user.IdUser == dto.UserId))
            {
                // Le login et mhoTask créent le joueur en « vérifier puis ajouter » sous ce verrou : insérer
                // entre leur vérification et leur SaveChanges les ferait échouer sur un doublon.
                using var townLock = unlockedMapId is int mapId ? TownSyncLock.AcquireTownBlocking(-mapId) : null;
                UserCreation.EnsureExists(dbContext, dto.UserId, dto.UserName);
            }
            return TrackLastUpdateInfo(dbContext, dto);
        }

        private async Task<LastUpdateInfo> AddLastUpdateInfoAsync(MhoContext dbContext, LastUpdateInfoDto dto, int? unlockedMapId = null)
        {
            if (!await dbContext.Users.AnyAsync(user => user.IdUser == dto.UserId))
            {
                // Même verrou que AddLastUpdateInfo (voir ce commentaire).
                await using var townLock = unlockedMapId is int mapId ? await TownSyncLock.AcquireTownAsync(-mapId) : null;
                UserCreation.EnsureExists(dbContext, dto.UserId, dto.UserName);
            }
            return TrackLastUpdateInfo(dbContext, dto);
        }

        private LastUpdateInfo TrackLastUpdateInfo(MhoContext dbContext, LastUpdateInfoDto dto)
        {
            return dbContext.LastUpdateInfos.Update(Mapper.Map<LastUpdateInfo>(dto, opt => opt.SetDbContext(dbContext))).Entity;
        }

        private async Task UpdateBagsAsync(int townId, List<UpdateBagsContentsDto> bags)
        {
            if (bags != null)
            {
                using var scope = ServiceScopeFactory.CreateScope();
                var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                await using var transaction = await dbContext.Database.BeginTransactionAsync();
                var newLastUpdate = await AddLastUpdateInfoAsync(dbContext, UserInfoProvider.GenerateLastUpdateInfo());
                await dbContext.SaveChangesAsync();
                var validItemIds = await dbContext.Items.Select(i => i.IdItem).ToHashSetAsync();

                foreach (var bag in bags)
                {
                    var citizen = await dbContext.TownCitizens
                        .Include(x => x.IdBagNavigation)
                        .ThenInclude(bag => bag!.BagItems)
                        .SingleAsync(x => x.IdTown == townId && x.IdUser == bag.UserId);
                    if (citizen.IdBagNavigation == null)
                    {
                        citizen.IdBagNavigation = new Bag()
                        {
                            IdLastUpdateInfo = newLastUpdate.IdLastUpdateInfo
                        };
                    }
                    dbContext.BagItems.RemoveRange(citizen.IdBagNavigation.BagItems);
                    citizen.IdBagNavigation.BagItems.Clear();
                    foreach (var item in FilterKnownItems(validItemIds, bag.Objects, "UpdateBags", townId, bag.UserId))
                    {
                        citizen.IdBagNavigation.BagItems.Add(new BagItem()
                        {
                            Count = item.Count,
                            IdItem = item.Id,
                            IsBroken = item.IsBroken
                        });
                        citizen.IdBagNavigation.IdLastUpdateInfo = newLastUpdate.IdLastUpdateInfo;
                    }
                }
                await dbContext.SaveChangesAsync();
                await transaction.CommitAsync();
            }
        }

        public LastUpdateInfoDto UpdateCitizenBag(int townId, int userId, List<UpdateObjectDto> bag)
        {
            // Même clé que le flux combiné (-mapId, mHOBagTask écrit les mêmes BagItems) : sans cet
            // alignement, les deux chemins se marcheraient dessus sans jamais s'exclure.
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens
                       .Include(x => x.IdBagNavigation)
                       .ThenInclude(bag => bag!.BagItems)
                       .Single(x => x.IdTown == townId && x.IdUser == userId);
            if(citizen.IdBagNavigation is not null)
            {
                dbContext.BagItems.RemoveRange(citizen.IdBagNavigation.BagItems);
                citizen.IdBagNavigation.BagItems.Clear();
                // Suppressions envoyées avant les ajouts : un objet repris garde la même clé (sac, objet, cassé).
                dbContext.SaveChanges();
            } 
            else
            {
                var newBag = dbContext.Add(new Bag()).Entity;
                dbContext.SaveChanges();
                citizen.IdBagNavigation = newBag;
                citizen.IdBag = newBag.IdBag;
            }
            var validItemIds = dbContext.Items.Select(i => i.IdItem).ToHashSet();
            var knownItems = FilterKnownItems(validItemIds, bag, "UpdateCitizenBag", townId, userId);
            // Un seul SaveChanges pour tous les objets, et non un aller-retour par objet.
            foreach (var item in knownItems)
            {
                var bagItem = dbContext.Add(new BagItem()
                {
                    Count = item.Count,
                    IdItem = item.Id,
                    IsBroken = item.IsBroken,
                    IdBag = citizen.IdBag!.Value
                }).Entity;
                citizen.IdBagNavigation.BagItems.Add(bagItem);
            }
            if (knownItems.Count > 0)
            {
                citizen.IdBagNavigation.IdLastUpdateInfo = newLastUpdate.IdLastUpdateInfo;
            }
            dbContext.SaveChanges();
            transaction.Commit();
            return lastUpdateInfoDto;
        }

        #endregion

        /// <summary>Vide puis recrée les ChestItem d'un citoyen déjà chargé (avec IdChestNavigation.ChestItems inclus). Partagé entre UpdateCitizenChest et le flux combiné addon.</summary>
        private void ReplaceChestItems(MhoContext dbContext, TownCitizen citizen, List<UpdateObjectDto> items, int lastUpdateInfoId)
        {
            if (citizen.IdChestNavigation is not null)
            {
                dbContext.ChestItems.RemoveRange(citizen.IdChestNavigation.ChestItems);
                citizen.IdChestNavigation.ChestItems.Clear();
                // Suppressions envoyées avant les ajouts : un objet repris garde la même clé (coffre, objet, cassé).
                dbContext.SaveChanges();
            }
            else
            {
                var newChest = dbContext.Add(new Chest()).Entity;
                dbContext.SaveChanges();
                citizen.IdChestNavigation = newChest;
                citizen.IdChest = newChest.IdChest;
            }
            var validItemIds = dbContext.Items.Select(i => i.IdItem).ToHashSet();
            foreach (var item in FilterKnownItems(validItemIds, items, "ReplaceChestItems", citizen.IdTown, citizen.IdUser))
            {
                var chestItem = dbContext.Add(new ChestItem()
                {
                    Count = item.Count,
                    IdItem = item.Id,
                    IsBroken = item.IsBroken,
                    IdChest = citizen.IdChest!.Value
                }).Entity;
                citizen.IdChestNavigation.ChestItems.Add(chestItem);
            }
            citizen.IdChestNavigation.IdLastUpdateInfo = lastUpdateInfoId;
            citizen.IdLastUpdateInfoChest = lastUpdateInfoId;
            dbContext.SaveChanges();
        }

        public LastUpdateInfoDto UpdateCitizenChest(int townId, int userId, List<UpdateObjectDto> chest)
        {
            // Même clé que le flux combiné (-mapId, mHOCitizenDetailTask appelle aussi ReplaceChestItems).
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens
                .Include(x => x.IdChestNavigation)
                .ThenInclude(chestNav => chestNav!.ChestItems)
                .Single(x => x.IdTown == townId && x.IdUser == userId);

            ReplaceChestItems(dbContext, citizen, chest, newLastUpdate.IdLastUpdateInfo);

            transaction.Commit();
            return lastUpdateInfoDto;
        }

        public LastUpdateInfoDto UpdateCitizenHome(int townId, int userId, CitizenHomeValueDto homeDetails)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens.Single(x => x.IdTown == townId && x.IdUser == userId);
            var citizenDetail = Mapper.Map<TownCitizen>(homeDetails);
            citizen.UpdateAllButKeysProperties(citizenDetail, ignoreNull: true);
            citizen.IdLastUpdateInfoHome = newLastUpdate.IdLastUpdateInfo;
            dbContext.SaveChanges();
            transaction.Commit();

            return lastUpdateInfoDto;
        }

        #region CitizenStatus

        public LastUpdateInfoDto UpdateCitizenStatus(int townId, int userId, List<string> status)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens.Single(x => x.IdTown == townId && x.IdUser == userId);
            var citizenDetail = GetTownCitizenStatusDetail(status);
            citizen.UpdateAllButKeysProperties(citizenDetail, ignoreNull: true);
            citizen.IdLastUpdateInfoStatus = newLastUpdate.IdLastUpdateInfo;
            dbContext.SaveChanges();
            transaction.Commit();
            return lastUpdateInfoDto;
        }

        /// <summary>État donné uniquement par le bain (home_pool) et retiré à l'attaque.</summary>
        private const string GoodSmellStatus = "good_smell";
        private const string HomePoolActionKey = "home_pool";

        /// <summary>Aligne l'action quotidienne home_pool du jour sur la présence de l'état good_smell.</summary>
        private static void SyncHomePoolFromStatus(MhoContext dbContext, TownCitizen citizen, int day, bool bathTaken, int idLastUpdateInfo)
        {
            var existing = dbContext.TownCitizenDailyActions
                .SingleOrDefault(a => a.IdTown == citizen.IdTown && a.IdUser == citizen.IdUser && a.Day == day && a.ActionKey == HomePoolActionKey);
            if (bathTaken && existing == null)
            {
                dbContext.TownCitizenDailyActions.Add(new TownCitizenDailyAction
                {
                    IdTown = citizen.IdTown,
                    IdUser = citizen.IdUser,
                    Day = day,
                    ActionKey = HomePoolActionKey,
                    IdLastUpdateInfo = idLastUpdateInfo
                });
            }
            else if (!bathTaken && existing != null)
            {
                dbContext.TownCitizenDailyActions.Remove(existing);
            }
        }

        private TownCitizen GetTownCitizenStatusDetail(List<string> statusValues)
        {
            var statusDetail = new TownCitizen()
            {
                IsAddict = false,
                IsArmWounded = false,
                IsCamper = false,
                IsCheatingDeathActive = false,
                IsCleanBody = false,
                IsConvalescent = false,
                IsDesy = false,
                IsDrugged = false,
                IsDrunk = false,
                IsEyeWounded = false,
                IsFootWounded = false,
                IsHandWounded = false,
                IsHungOver = false,
                IsHeadWounded = false,
                IsImmune = false,
                IsInfected = false,
                IsLegWounded = false,
                IsQuenched = false,
                IsSated = false,
                IsTerrorised = false,
                IsThirsty = false,
                IsTired = false,
            };
            foreach (var status in statusValues)
            {
                foreach (StatusValue statusValue in Enum.GetValues(typeof(StatusValue)))
                {
                    if (statusValue.GetDescription() == status)
                    {
                        switch (statusValue)
                        {
                            case StatusValue.Addict:
                                statusDetail.IsAddict = true;
                                break;
                            case StatusValue.ArmWounded:
                                statusDetail.IsArmWounded = true;
                                break;
                            case StatusValue.Camper:
                                statusDetail.IsCamper = true;
                                break;
                            case StatusValue.CheatingDeathActive:
                                statusDetail.IsCheatingDeathActive = true;
                                break;
                            case StatusValue.CleanBody:
                                statusDetail.IsCleanBody = true;
                                break;
                            case StatusValue.Convalescent:
                                statusDetail.IsConvalescent = true;
                                break;
                            case StatusValue.Desy:
                                statusDetail.IsDesy = true;
                                break;
                            case StatusValue.Drugged:
                                statusDetail.IsDrugged = true;
                                break;
                            case StatusValue.Drunk:
                                statusDetail.IsDrunk = true;
                                break;
                            case StatusValue.EyeWounded:
                                statusDetail.IsEyeWounded = true;
                                break;
                            case StatusValue.FootWounded:
                                statusDetail.IsFootWounded = true;
                                break;
                            case StatusValue.HandWounded:
                                statusDetail.IsHandWounded = true;
                                break;
                            case StatusValue.HangOver:
                                statusDetail.IsHungOver = true;
                                break;
                            case StatusValue.HeadWounded:
                                statusDetail.IsHeadWounded = true;
                                break;
                            case StatusValue.Immune:
                                statusDetail.IsImmune = true;
                                break;
                            case StatusValue.Infected:
                                statusDetail.IsInfected = true;
                                break;
                            case StatusValue.LegWounded:
                                statusDetail.IsLegWounded = true;
                                break;
                            case StatusValue.Quenched:
                                statusDetail.IsQuenched = true;
                                break;
                            case StatusValue.Sated:
                                statusDetail.IsSated = true;
                                break;
                            case StatusValue.Terrorised:
                                statusDetail.IsTerrorised = true;
                                break;
                            case StatusValue.Thirsty:
                                statusDetail.IsThirsty = true;
                                break;
                            case StatusValue.Tired:
                                statusDetail.IsTired = true;
                                break;
                        }
                    }
                }
            }
            return statusDetail;
        }

        public LastUpdateInfoDto UpdateGhoulStatus(int townId, int userId, UpdateGhoulStatusDto request)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens.Single(x => x.IdTown == townId && x.IdUser == userId);
            var citizenDetail = new TownCitizen();
            citizenDetail.IsGhoul = request.IsGhoul;
            citizenDetail.GhoulVoracity = request.Voracity;
            citizen.UpdateAllButKeysProperties(citizenDetail, ignoreNull: true);
            citizen.IdLastUpdateInfoGhoulStatus = newLastUpdate.IdLastUpdateInfo;
            dbContext.SaveChanges();
            transaction.Commit();
            return lastUpdateInfoDto;
        }
        #endregion

        #region CitizenHeroicAction

        public LastUpdateInfoDto UpdateCitizenHeroicActions(int townId, int userId, CitizenActionsHeroicValue actionHeroics)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            using var scope = ServiceScopeFactory.CreateScope();
            var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var mapId = townId;
            townId = dbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = dbContext.Database.BeginTransaction();
            LastUpdateInfoDto lastUpdateInfoDto = UserInfoProvider.GenerateLastUpdateInfo();
            var newLastUpdate = AddLastUpdateInfo(dbContext, lastUpdateInfoDto);
            dbContext.SaveChanges();

            var citizen = dbContext.TownCitizens.Single(x => x.IdTown == townId && x.IdUser == userId);
            var citizenDetail = Mapper.Map<TownCitizen>(actionHeroics);
            citizen.UpdateAllButKeysProperties(citizenDetail, ignoreNull: true);
            citizen.IdLastUpdateInfoHeroicAction = newLastUpdate.IdLastUpdateInfo;
            dbContext.SaveChanges();
            transaction.Commit();

            return lastUpdateInfoDto;
        }

        private TownCitizen GetHeroicActionCitizenDetail(List<ActionHeroicDto> heroicActions)
        {
            var heroicActionDetail = new TownCitizen();
            foreach (var action in heroicActions)
            {
                if (action.Label == "Empty")
                {
                    if (action.Value == (int)ActionHeroicZone.Outside)
                    {
                        heroicActionDetail.HasLuckyFind = false;
                        heroicActionDetail.HasHeroicReturn = false;
                        heroicActionDetail.HasUppercut = false;
                        heroicActionDetail.HasSecondWind = false;
                        heroicActionDetail.HasCheatDeath = false;
                        heroicActionDetail.HasBrotherInArms = false;
                    }
                    if (action.Value == (int)ActionHeroicZone.Inside)
                    {
                        heroicActionDetail.HasLuckyFind = false;
                        heroicActionDetail.HasRescue = false;
                        heroicActionDetail.HasSecondWind = false;
                        heroicActionDetail.HasCheatDeath = false;
                        heroicActionDetail.HasBrotherInArms = false;
                    }
                    return heroicActionDetail;
                }
                else
                {
                    foreach (ActionHeroicType heroicType in Enum.GetValues(typeof(ActionHeroicType)))
                    {
                        if (heroicType.IsEquivalentToLabel(action.Locale, action.Label))
                        {
                            switch (heroicType)
                            {
                                case ActionHeroicType.Apag:
                                    heroicActionDetail.Apagcharges = action.Value;
                                    break;
                                case ActionHeroicType.CheatDeath:
                                    heroicActionDetail.HasCheatDeath = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.HeroicReturn:
                                    heroicActionDetail.HasHeroicReturn = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.LuckyFind:
                                    heroicActionDetail.HasLuckyFind = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.Rescue:
                                    heroicActionDetail.HasRescue = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.SecondWind:
                                    heroicActionDetail.HasSecondWind = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.Uppercut:
                                    heroicActionDetail.HasUppercut = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.BreakThrough:
                                    heroicActionDetail.HasBreakThrough = Convert.ToBoolean(action.Value);
                                    break;
                                case ActionHeroicType.BrotherInArms:
                                    heroicActionDetail.HasBrotherInArms = Convert.ToBoolean(action.Value);
                                    break;
                            }
                        }
                    }
                }
            }
            return heroicActionDetail;
        }

        #endregion

        /// <summary>
        /// MyHordes n'a pas répondu : enregistre ce que l'addon a lu sur la page (case du joueur, zones d'âmes),
        /// dans une ville et une case déjà connues. La régénération nocturne n'est pas appliquée : sans la carte,
        /// la nuit serait enregistrée avec un vent et un niveau inconnus, définitivement.
        /// </summary>
        /// <returns><c>true</c> si quelque chose a été enregistré.</returns>
        private async Task<bool> TrySavePageReadingsAsync(UpdateRequestDto request, int resolvedTownId, int lastUpdateInfoId, Dictionary<(int X, int Y), DigBounds> observedDigBounds)
        {
            var pageCell = PageCellReading.WithoutMyHordes(request);
            if (pageCell == null && request.Souls == null)
            {
                return false;
            }
            try
            {
                var mapId = request.TownDetails.TownId;
                // MyHordes n'a pas confirmé la ville du joueur : il faut celle du jeton, ou en être citoyen.
                await TownAccessService.EnsureCanWriteTownAsync(resolvedTownId, mapId);
                await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
                using var scope = ServiceScopeFactory.CreateScope();
                var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                await using var transaction = await dbContext.Database.BeginTransactionAsync();

                var townId = await dbContext.ResolveTownIdAsync(mapId);
                var town = await dbContext.Towns.FirstOrDefaultAsync(town => town.IdTown == townId);
                if (town == null)
                {
                    return false;
                }
                using var historyDay = MapHistoryScope.Begin(townId, null, UserInfoProvider.UserId);

                var saved = false;
                MapCell? cell = null;
                IReadOnlyList<DigBounds> observedBounds = Array.Empty<DigBounds>();
                if (pageCell != null)
                {
                    var realX = request.TownDetails.TownX + pageCell.X;
                    var realY = request.TownDetails.TownY - pageCell.Y;
                    var townCells = await dbContext.MapCells.Where(mapCell => mapCell.IdTown == townId).ToListAsync();
                    cell = townCells.FirstOrDefault(mapCell => mapCell.X == realX && mapCell.Y == realY);
                    if (cell != null)
                    {
                        var digObservations = DigObservations.ForTown(dbContext, town, town.Day, MyHordesScrutateurConfiguration, () => townCells);
                        observedBounds = PageCellReading.Apply(pageCell, cell, townCells, digObservations, lastUpdateInfoId);
                        cell.IsVisitedToday = true;
                        cell.IsNeverVisited = false;
                        if (pageCell.Objects != null)
                        {
                            var knownItemIds = await dbContext.Items.Select(item => item.IdItem).ToHashSetAsync();
                            var knownObjects = FilterKnownItems(knownItemIds, pageCell.Objects, "Case sans MyHordes", townId, UserInfoProvider.UserId);
                            dbContext.MapCellItems.RemoveRange(await dbContext.MapCellItems.Where(item => item.IdCell == cell.IdCell).ToListAsync());
                            dbContext.MapCellItems.AddRange(MapPageFloor(knownObjects, cell));
                        }
                        await PlacePageCitizensAsync(dbContext, townId, pageCell.CitizenId, realX, realY, lastUpdateInfoId);
                        await dbContext.SaveChangesAsync();
                        saved = true;
                    }
                }
                saved |= await ReplaceSoulZonesAsync(scope.ServiceProvider, dbContext, town, request);
                await transaction.CommitAsync();
                foreach (var bounds in observedBounds)
                {
                    RecordDigBounds(observedDigBounds, cell!.X, cell.Y, bounds);
                }
                return saved;
            }
            catch (Exception e)
            {
                LogUpdateFailure(e, "case MHO sans MyHordes", request);
                return false;
            }
        }

        /// <summary>Objets au sol relevés par l'addon, rattachés à leur case.</summary>
        private List<MapCellItem> MapPageFloor(List<UpdateObjectDto> objects, MapCell cell)
        {
            var items = Mapper.Map<List<MapCellItem>>(objects);
            items.ForEach(item =>
            {
                item.IdCell = cell.IdCell;
                item.IdCellNavigation = cell;
            });
            return items;
        }

        /// <summary>Place sur la case les citoyens lus par l'addon. L'appelant enregistre : un seul SaveChanges avec la carte, donc une seule version d'historique.</summary>
        private static async Task PlacePageCitizensAsync(MhoContext dbContext, int townId, List<int>? citizenIds, int x, int y, int lastUpdateInfoId)
        {
            if (citizenIds is not { Count: > 0 })
            {
                return;
            }
            var presentCitizens = await dbContext.TownCitizens
                .Where(citizen => citizen.IdTown == townId && citizenIds.Contains(citizen.IdUser))
                .ToListAsync();
            foreach (var citizen in presentCitizens)
            {
                citizen.PositionX = x;
                citizen.PositionY = y;
                citizen.IdLastUpdateInfo = lastUpdateInfoId;
            }
            // En chaos, la liste lue en jeu fait foi pour la case : qui y était sans y figurer n'y est plus.
            // Hors chaos, MyHordes fournit les positions.
            if (!await dbContext.Towns.AnyAsync(town => town.IdTown == townId && (town.IsChaos || town.IsDevasted)))
            {
                return;
            }
            var leftCitizens = await dbContext.TownCitizens
                .Where(citizen => citizen.IdTown == townId && citizen.PositionX == x && citizen.PositionY == y && !citizenIds.Contains(citizen.IdUser))
                .ToListAsync();
            foreach (var citizen in leftCitizens)
            {
                citizen.PositionX = null;
                citizen.PositionY = null;
                citizen.IdLastUpdateInfo = lastUpdateInfoId;
            }
        }

        /// <summary>Remplace les zones d'âmes par celles relevées, si le joueur est le chaman de la ville.</summary>
        /// <returns><c>true</c> si elles ont été enregistrées.</returns>
        private async Task<bool> ReplaceSoulZonesAsync(IServiceProvider services, MhoContext dbContext, Town town, UpdateRequestDto request)
        {
            if (request.Souls == null || !IsShamanOfTown(dbContext, town, town.IdTown, UserInfoProvider.UserId))
            {
                return false;
            }
            var anchors = request.Souls
                .Select(soul => (X: request.TownDetails.TownX + soul.X, Y: request.TownDetails.TownY - soul.Y))
                .ToList();
            services.GetRequiredService<MyHordesOptimizerApi.Services.Interfaces.ISoulZoneService>()
                .ReplaceFromShaman(dbContext, town.IdTown, UserInfoProvider.UserId, anchors, DateTime.UtcNow);
            await dbContext.SaveChangesAsync();
            return true;
        }

        /// <summary>
        /// Retient la fourchette de fouilles restantes observée pour une case, croisée avec celles déjà
        /// relevées pendant la même mise à jour (état natif et relevé du Fouineur, par exemple).
        /// </summary>
        private static void RecordDigBounds(Dictionary<(int X, int Y), DigBounds> observed, int x, int y, DigBounds bounds)
        {
            observed[(x, y)] = observed.TryGetValue((x, y), out var previous) ? previous.Intersect(bounds) : bounds;
        }
    }
}
