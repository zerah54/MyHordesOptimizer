using AutoMapper;
using Discord;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Data.Buildings;
using MyHordesOptimizerApi.Data.Items;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Bag;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Buildings;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Gazette;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Extensions.Models;
using MyHordesOptimizerApi.MappingProfiles.Items;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Bank;
using MyHordesOptimizerApi.Services.Impl.Gazette;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Maps;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Impl.Towns;
using MyHordesOptimizerApi.Services.Interfaces;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl
{
    public class MyHordesFetcherService : IMyHordesFetcherService
    {
        protected TownSyncLock TownSyncLock { get; set; }
        protected ILogger<MyHordesFetcherService> Logger { get; set; }
        protected IMyHordesApiRepository MyHordesJsonApiRepository { get; set; }
        protected IServiceScopeFactory ServiceScopeFactory { get; private set; }
        protected IMyHordesCodeRepository MyHordesCodeRepository { get; set; }
        protected IMyHordesScrutateurConfiguration MyHordesScrutateurConfiguration { get; set; }
        protected readonly IMapper Mapper;
        protected IUserInfoProvider UserInfoProvider { get; set; }
        protected MhoContext DbContext { get; set; }
        protected ITownAccessService TownAccessService { get; set; }
        protected ISoulZoneService SoulZoneService { get; set; }
        private ReferentialImportLock ReferentialImportLock { get; }

        public MyHordesFetcherService(ILogger<MyHordesFetcherService> logger,
            IMyHordesApiRepository myHordesJsonApiRepository,
            IServiceScopeFactory serviceScopeFactory,
            IMyHordesCodeRepository myHordesCodeRepository,
            IMapper mapper,
            IUserInfoProvider userInfoProvider,
            IMyHordesScrutateurConfiguration myHordesScrutateurConfiguration,
            TownSyncLock townSyncLock,
            MhoContext mhoContext,
            ITownAccessService townAccessService,
            ISoulZoneService soulZoneService,
            ReferentialImportLock referentialImportLock)
        {
            SoulZoneService = soulZoneService;
            ReferentialImportLock = referentialImportLock;
            TownSyncLock = townSyncLock;
            Logger = logger;
            MyHordesJsonApiRepository = myHordesJsonApiRepository;
            ServiceScopeFactory = serviceScopeFactory;
            MyHordesCodeRepository = myHordesCodeRepository;
            Mapper = mapper;
            UserInfoProvider = userInfoProvider;
            MyHordesScrutateurConfiguration = myHordesScrutateurConfiguration;
            DbContext = mhoContext;
            TownAccessService = townAccessService;
        }

        public IEnumerable<ItemDto> GetItems(int? townId)
        {
            var sw = new Stopwatch();
            if (townId.HasValue)
            {
                townId = DbContext.ResolveTownId(townId.Value);
                sw.Start();
                var townBankItemLastUpdateId = TownBankHistory.LatestSnapshotId(DbContext, townId.Value);
                var items = DbContext.Items
                    // Catalogue : les prototypes que MyHordes ne renvoie plus n'ont plus à être
                    // proposés. Leur ligne reste en base et reste résolvable par navigation — la
                    // banque, les sacs et la carte continuent de les afficher.
                    .Where(item => !item.IsObsolete)
                    .Include(item => item.IdCategoryNavigation)
                    .AsSplitQuery()
                    .Include(item => item.PropertyNames)
                    .AsSplitQuery()
                    .Include(item => item.ActionNames)
                    .AsSplitQuery()
                    .Include(item => item.RecipeItemComponents)
                        .ThenInclude(recipe => recipe.RecipeNameNavigation)
                        .ThenInclude(recipe => recipe.RecipeItemResults)
                        .AsSplitQuery()
                    .Include(item => item.RecipeItemComponents)
                        .ThenInclude(recipe => recipe.RecipeNameNavigation)
                        .ThenInclude(recipe => recipe.ProvokingItemNavigation)
                        .AsSplitQuery()
                    .Include(item => item.RecipeItemResults)
                    .AsSplitQuery()
                    .Include(item => item.TownBankItems.Where(bankItem => bankItem.IdTown == townId && bankItem.IdLastUpdateInfo == townBankItemLastUpdateId))
                    .AsSplitQuery()
                    .Include(item => item.TownWishListItems.Where(wishListItem => wishListItem.IdTown == townId))
                    .AsSplitQuery()
                    .ToList();
                Logger.LogDebug("GetItem({@townId}) FetchInDb in {@ElapsedMilliseconds} ms", townId, sw.ElapsedMilliseconds);
                sw.Restart();
                var itemsDto = Mapper.Map<List<ItemDto>>(items);
                var builtBuildingUids = DbContext.TownBuildings
                    .Where(townBuilding => townBuilding.IdTown == townId && townBuilding.IsBuilt)
                    .Join(DbContext.Buildings, townBuilding => townBuilding.IdBuilding, building => building.IdBuilding, (townBuilding, building) => building.Uid)
                    .ToHashSet(StringComparer.Ordinal);
                EnrichItems(itemsDto, builtBuildingUids);
                PopulateBagChestMapCellCounts(itemsDto, townId.Value);
                Logger.LogDebug("GetItem({@townId}) Mapper in {@ElapsedMilliseconds} ms", townId, sw.ElapsedMilliseconds);
                sw.Stop();
                return itemsDto;
            }
            else
            {
                sw.Start();
                var items = DbContext.Items
                   // Catalogue : voir la branche par ville ci-dessus.
                   .Where(item => !item.IsObsolete)
                   .Include(item => item.IdCategoryNavigation)
                   .AsSplitQuery()
                   .Include(item => item.PropertyNames)
                   .AsSplitQuery()
                   .Include(item => item.ActionNames)
                   .AsSplitQuery()
                   .Include(item => item.RecipeItemComponents)
                       .ThenInclude(recipe => recipe.RecipeNameNavigation)
                       .ThenInclude(recipe => recipe.RecipeItemResults)
                       .AsSplitQuery()
                   .Include(item => item.RecipeItemComponents)
                       .ThenInclude(recipe => recipe.RecipeNameNavigation)
                       .ThenInclude(recipe => recipe.ProvokingItemNavigation)
                       .AsSplitQuery()
                   .Include(item => item.RecipeItemResults)
                   .AsSplitQuery()
                   .ToList();
                Logger.LogDebug("GetItem() FetchInDb in {@ElapsedMilliseconds} ms", sw.ElapsedMilliseconds);
                sw.Restart();
                var itemsDto = Mapper.Map<List<ItemDto>>(items);
                EnrichItems(itemsDto, null);
                Logger.LogDebug("GetItem() Mapper in {@ElapsedMilliseconds} ms", sw.ElapsedMilliseconds);
                sw.Stop();
                return itemsDto;
            }
        }

        /// <summary>
        /// Meta et result de chaque action, tel qu'extrait de <c>actions.json</c> — dont
        /// <see cref="MappingProfiles.Items.ItemOpenerResolver"/> a besoin pour dériver l'outil
        /// requis, le coût et la chance de réussite d'une ouverture. Mis en cache : le fichier ne
        /// change qu'au déploiement, pas à chaque appel de <see cref="GetItems"/>.
        /// </summary>
        private static Dictionary<string, MyHordesActionsCodeModel>? _actionsByNameCache;

        private Dictionary<string, MyHordesActionsCodeModel> GetActionsByName()
        {
            return _actionsByNameCache ??= MyHordesCodeRepository.GetActions();
        }

        /// <summary>
        /// Atomes d'effet de chaque résultat d'action, tel qu'extrait de <c>meta-results.json</c> —
        /// dont <see cref="MappingProfiles.Items.ItemStateImpactResolver"/> a besoin. Mis en cache
        /// pour la même raison que <see cref="_actionsByNameCache"/>.
        /// </summary>
        private static Dictionary<string, MyHordesMetaResultCodeModel>? _metaResultsByNameCache;

        private Dictionary<string, MyHordesMetaResultCodeModel> GetMetaResultsByName()
        {
            return _metaResultsByNameCache ??= MyHordesCodeRepository.GetMetaResults();
        }

        /// <summary>
        /// Nom de l'action catapulte de chaque objet, tel qu'extrait de <c>item-catapult.json</c> —
        /// dont <see cref="MappingProfiles.Items.ItemCatapultEffectResolver"/> a besoin. Mis en
        /// cache pour la même raison que <see cref="_actionsByNameCache"/>.
        /// </summary>
        private static Dictionary<string, string>? _itemsCatapultByUidCache;

        private Dictionary<string, string> GetItemsCatapultByUid()
        {
            return _itemsCatapultByUidCache ??= MyHordesCodeRepository.GetItemsCatapult();
        }

        private static Dictionary<string, JArray>? _resultGroupsCache;
        private static Dictionary<string, MyHordesMetaResultCodeModel>? _metaRequirementsCache;
        private static Dictionary<string, string>? _itemsNightwatchCache;
        private static Dictionary<string, MyHordesItemExtrasCodeModel>? _itemExtrasCache;
        private static List<string>? _inventoryOrderCache;

        /// <summary>
        /// Enrichit le catalogue (ouverture, catapulte, effets d'actions, recharges et leurs recettes, veille et sacs) ;
        /// un enrichissement récent qui échoue est journalisé et laissé à ses valeurs par défaut
        /// sans faire échouer la requête.
        /// </summary>
        private void EnrichItems(List<ItemDto> itemsDto, IReadOnlySet<string>? builtBuildingUids)
        {
            ItemOpenerResolver.PopulateOpenerRelations(itemsDto, itemsDto, GetActionsByName());
            ItemCatapultEffectResolver.PopulateCatapultEffects(itemsDto, itemsDto, GetItemsCatapultByUid(), GetActionsByName(), GetMetaResultsByName());

            var actionsOk = false;
            try
            {
                ItemActionEffectsResolver.PopulateActionEffects(itemsDto, itemsDto, GetActionsByName(), GetMetaResultsByName(),
                    _resultGroupsCache ??= MyHordesCodeRepository.GetResultGroups(),
                    _metaRequirementsCache ??= MyHordesCodeRepository.GetMetaRequirements(),
                    _itemsNightwatchCache ??= MyHordesCodeRepository.GetItemsNightwatch(),
                    builtBuildingUids);
                actionsOk = true;
            }
            catch (Exception ex)
            {
                Logger.LogError(ex, "EnrichItems : échec de PopulateActionEffects, effets d'actions ignorés");
                itemsDto.ForEach(item => item.ActionEffects = new());
            }

            if (actionsOk)
            {
                try
                {
                    ItemWeaponChargesResolver.PopulateReloads(itemsDto, itemsDto, GetActionsByName(), GetMetaResultsByName(),
                        _resultGroupsCache ??= MyHordesCodeRepository.GetResultGroups());
                }
                catch (Exception ex)
                {
                    Logger.LogError(ex, "EnrichItems : échec de PopulateReloads, recharges ignorées");
                    itemsDto.ForEach(item => item.ReloadCharges = null);
                }
            }

            try
            {
                var reloadRecipes = ItemReloadRecipesResolver.Build(itemsDto, GetActionsByName(), GetMetaResultsByName(),
                    _resultGroupsCache ??= MyHordesCodeRepository.GetResultGroups());
                foreach (var item in itemsDto)
                {
                    if (item.Uid != null && reloadRecipes.TryGetValue(item.Uid, out var recipes)) item.Recipes.AddRange(recipes);
                }
            }
            catch (Exception ex)
            {
                Logger.LogError(ex, "EnrichItems : échec de ItemReloadRecipesResolver.Build, recettes de recharge ignorées");
            }

            try
            {
                ItemWatchAndBagResolver.Populate(itemsDto, itemsDto, _itemExtrasCache ??= MyHordesCodeRepository.GetItemExtras());
                ItemInventoryOrderResolver.Populate(itemsDto, _inventoryOrderCache ??= MyHordesCodeRepository.GetInventoryOrder());
            }
            catch (Exception ex)
            {
                Logger.LogError(ex, "EnrichItems : échec de l'enrichissement veille, sacs et ordre d'inventaire, valeurs par défaut");
                foreach (var item in itemsDto)
                {
                    item.WatchImpact = 0;
                    item.BagCapacityBonus = null;
                    item.BagExclusiveGroup = null;
                }
            }
        }

        /// <summary>
        /// Sacs/coffres/carte : agrégés via 3 requêtes group-by dédiées plutôt qu'un Include filtré
        /// par objet (comme pour <c>BankCount</c>) — sur ~400 objets du catalogue, une sous-requête
        /// corrélée par objet coûterait bien plus qu'un scan group-by unique par table.
        /// </summary>
        private void PopulateBagChestMapCellCounts(List<ItemDto> itemsDto, int townId)
        {
            var bagCounts = DbContext.BagItems
                .Where(bagItem => bagItem.IdBagNavigation.TownCitizens.Any(citizen => citizen.IdTown == townId && citizen.Dead != true))
                .GroupBy(bagItem => bagItem.IdItem)
                .Select(g => new { IdItem = g.Key, Count = g.Sum(bagItem => bagItem.Count ?? 0) })
                .ToDictionary(g => g.IdItem, g => g.Count);

            var chestCounts = DbContext.ChestItems
                .Where(chestItem => chestItem.IdChestNavigation.TownCitizens.Any(citizen => citizen.IdTown == townId && citizen.Dead != true))
                .GroupBy(chestItem => chestItem.IdItem)
                .Select(g => new { IdItem = g.Key, Count = g.Sum(chestItem => chestItem.Count ?? 0) })
                .ToDictionary(g => g.IdItem, g => g.Count);

            var mapCellCounts = DbContext.MapCellItems
                .Where(mapCellItem => mapCellItem.IdCellNavigation.IdTown == townId)
                .GroupBy(mapCellItem => mapCellItem.IdItem)
                .Select(g => new { IdItem = g.Key, Count = g.Sum(mapCellItem => mapCellItem.Count ?? 0) })
                .ToDictionary(g => g.IdItem, g => g.Count);

            foreach (var itemDto in itemsDto)
            {
                itemDto.BagCount = bagCounts.GetValueOrDefault(itemDto.Id);
                itemDto.ChestCount = chestCounts.GetValueOrDefault(itemDto.Id);
                itemDto.MapCellItemCount = mapCellCounts.GetValueOrDefault(itemDto.Id);
            }
        }

        /// <summary>
        /// Catalogue complet (sans recettes/banque/wishlist) utilisé comme référence par
        /// <see cref="MappingProfiles.Items.ItemOpenerResolver"/> quand le lot à enrichir n'est
        /// qu'un sous-ensemble des objets (ex. la banque d'une ville).
        /// </summary>
        private List<ItemWithoutRecipeDto> GetItemCatalogForOpenerRelations()
        {
            var items = DbContext.Items
                .Where(item => !item.IsObsolete)
                .Include(item => item.PropertyNames)
                .AsSplitQuery()
                .Include(item => item.ActionNames)
                .AsSplitQuery()
                .ToList();
            return Mapper.Map<List<ItemWithoutRecipeDto>>(items);
        }

        /// <summary>
        /// Uids des objets dont la consommation affecte les PA/PE ou les statuts d'un citoyen —
        /// dérivé des actions, pas une liste codée en dur. Sert au simulateur PA/PE pour filtrer
        /// son catalogue sans polluer <see cref="ItemDto"/> d'un champ propre à cet outil.
        /// </summary>
        public IEnumerable<string> GetItemUidsWithCitizenStateImpact()
        {
            return ItemStateImpactResolver.GetImpactfulItemUids(
                GetItemCatalogForOpenerRelations(), GetActionsByName(), GetMetaResultsByName());
        }

        /// <summary>
        /// Synchronise la ville du citoyen connecté et renvoie son profil.
        /// <para>
        /// Cet appel est sur le chemin critique de TOUTES les connexions à l'addon : il ne doit
        /// contenir aucun import (historique des villes jouées, pictos), sous peine de rendre
        /// l'authentification tributaire d'un traitement long. Ne reste ici que ce qui décrit
        /// l'instant présent de la ville, sous le verrou de cette ville seulement.
        /// </para>
        /// </summary>
        public async Task<SimpleMeDto> GetSimpleMeAsync()
        {
            var sw = new Stopwatch();
            sw.Start();
            var myHordeMeResponse = await MyHordesJsonApiRepository.GetMeAsync();
            Logger.LogDebug("GetSimpleMeAsync MyHordesJsonApiRepository.GetMe() après {ElapsedMs} ms", sw.ElapsedMilliseconds);
            // userKey ET identité MyHordes vérifiés ensemble par l'appel ci-dessus : c'est le seul
            // endroit sûr pour alimenter le repli 429/503 de AuthenticationController (voir C2).
            RememberUserKeyToUserId(UserInfoProvider.UserKey!, myHordeMeResponse.Id!.Value);
            var townSynchronized = false;
            if (myHordeMeResponse.Map != null) // Si l'utilisateur est en ville
            {
                Logger.LogDebug("GetSimpleMeAsync Waiting for Lock");
                // Clé de verrou : l'IdTown provisoire (-mapId) écrit par le mapping ci-dessous.
                await using var townLock = await TownSyncLock.AcquireTownAsync(-myHordeMeResponse.MapId!.Value);
                Logger.LogDebug("GetSimpleMeAsync Lock ok après {ElapsedMs} ms", sw.ElapsedMilliseconds);
                if (!TownCreation.HasTownIdCollision(DbContext, myHordeMeResponse, Logger))
                {
                    townSynchronized = true;
                    Logger.LogDebug("GetSimpleMeAsync User en ville !");

                    if (!await DbContext.Users.AnyAsync(u => u.IdUser == UserInfoProvider.UserId))
                    {
                        Logger.LogDebug("GetSimpleMeAsync Création du user en DB");

                        var user = Mapper.Map<User>(myHordeMeResponse);
                        DbContext.Add(user);
                        await DbContext.SaveChangesAsync();
                        DbContext.ChangeTracker.Clear();
                        Logger.LogDebug("GetSimpleMeAsync Création du user en DB après {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    }

                    // Mise à jour de l'avatar à chaque connexion
                    // ExecuteUpdate : pas de tracking, évite tout conflit d'identité avec
                    // les User résolus plus loin (LastUpdateInfo, TownCitizen.IdUserNavigation)
                    await DbContext.Users
                        .Where(u => u.IdUser == UserInfoProvider.UserId && u.Avatar != myHordeMeResponse.Avatar)
                        .ExecuteUpdateAsync(setters => setters.SetProperty(u => u.Avatar, myHordeMeResponse.Avatar));

                    using var historyScope = MapHistoryScope.Begin(-myHordeMeResponse.MapId!.Value,
                        myHordeMeResponse.Map.Days > 0 ? myHordeMeResponse.Map.Days : null, myHordeMeResponse.Id.Value);
                    await using var transaction = await DbContext.Database.BeginTransactionAsync();
                    var newLastUpdate = DbContext.LastUpdateInfos.Update(Mapper.Map<LastUpdateInfo>(UserInfoProvider.GenerateLastUpdateInfo()));
                    await DbContext.SaveChangesAsync();
                    Logger.LogDebug("GetSimpleMeAsync Génération du lastupdate {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    var lastUpdate = await DbContext.LastUpdateInfos.FirstAsync(x => x.IdLastUpdateInfo == newLastUpdate.Entity.IdLastUpdateInfo);
                    Logger.LogDebug("GetSimpleMeAsync Récupération du lastupdate {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    var existingTown = await DbContext.Towns
                        .Include(town => town.TownCitizens)
                        .Include(town => town.TownCadavers)
                        .FirstOrDefaultAsync(t => t.IdTown == -myHordeMeResponse.MapId!.Value);
                    Logger.LogDebug("GetSimpleMeAsync Récupération de la town {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    if (existingTown == null)
                    {
                        Logger.LogDebug("GetSimpleMeAsync La Town n'existe pas !");
                        TownCreation.Create(DbContext, Mapper, myHordeMeResponse, lastUpdate, MyHordesScrutateurConfiguration);
                        TownDayStateRecorder.Record(DbContext, -myHordeMeResponse.MapId!.Value, myHordeMeResponse.Map);
                        await DbContext.SaveChangesAsync();
                        Logger.LogDebug("GetSimpleMeAsync Création de la Town après {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    }
                    else
                    {
                        Logger.LogDebug("GetSimpleMeAsync La Town existe {TownId} !", existingTown.IdTown);
                        var town = TownCreation.MapTown(DbContext, Mapper, myHordeMeResponse, lastUpdate);
                        var citizens = town.TownCitizens;
                        var bankItems = town.TownBankItems;
                        var cadavers = town.TownCadavers;
                        // On met à jour la ville (logique partagée avec les outils externes et l'import)
                        existingTown.UpdateFromMapDetails(myHordeMeResponse.Map);
                        TownDayStateRecorder.Record(DbContext, existingTown.IdTown, myHordeMeResponse.Map);
                        // Appel SÉPARÉ, et réservé à /json/me : c'est la seule source qui demande les
                        // trois rôles, et leur absence y signifie « plus personne » — pas « non transmis ».
                        existingTown.UpdateRolesFromMapDetails(myHordeMeResponse.Map);
                        if (myHordeMeResponse.MapId > 0)
                        {
                            existingTown.MapId = myHordeMeResponse.MapId;
                        }
                        // La langue de la ville vient UNIQUEMENT de `map.language`, écrit par
                        // UpdateFromMapDetails. Le `locale` du joueur qui synchronise n'a AUCUN
                        // rapport avec elle — un joueur allemand dans une ville française reste un
                        // joueur allemand — et ne doit jamais l'alimenter, pas même en repli : mieux
                        // vaut une colonne vide qu'une langue fausse.
                        // Garde-fou : le citoyen connecté est dans cette ville, elle ne peut pas être terminée
                        existingTown.IsFinished = false;
                        // Pas de DbContext.Update(existingTown) ici : l'entité est déjà trackée (chargée via
                        // FirstOrDefault ci-dessus), EF détecte déjà ses changements de propriétés. Update()
                        // sur un graphe force TOUTE entité atteignable (dont les User rattachés via la fixup
                        // TownCitizen.IdUserNavigation) à l'état Modified, ce qui écrase leurs colonnes avec
                        // les valeurs en mémoire — potentiellement obsolètes si une autre tâche (ex. l'import
                        // pictos en fond) a modifié ce User entre son chargement et ce SaveChanges (lost update).
                        // Nouvelle version de banque si elle a changé
                        TownBankHistory.Record(DbContext, existingTown.IdTown, myHordeMeResponse.Map.Days ?? existingTown.Day, lastUpdate.IdLastUpdateInfo, bankItems, myHordeMeResponse.Map.City?.Buildings);
                        // On maj les citoyens en place, sans jamais supprimer de ligne :
                        // le TownCitizen d'un mort est conservé (Dead = true) et le détail
                        // qui ne remonte pas de MH (maison, actions héroïques, statuts,
                        // chaman, sac) est préservé grâce à ignoreNull
                        foreach (var c in citizens)
                        {
                            var existingCitizen = existingTown.TownCitizens.FirstOrDefault(citizen => citizen.IdUser == c.IdUser);
                            if (existingCitizen == null)
                            {
                                DbContext.Add(c);
                            }
                            else
                            {
                                existingCitizen.UpdateAllButKeysProperties(c, ignoreNull: true);
                                existingCitizen.IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo;
                            }
                        }
                        // Les citoyens passés côté cadavres ne sont plus listés dans map.citizens :
                        // on marque leur ligne comme morte au lieu de la perdre
                        foreach (var cadaver in cadavers)
                        {
                            var deadCitizen = existingTown.TownCitizens.FirstOrDefault(citizen => citizen.IdUser == cadaver.IdUser);
                            if (deadCitizen != null)
                            {
                                deadCitizen.Dead = true;
                            }
                        }
                        // On maj les cadavers en place (CleanUp, renseigné à part, est préservé)
                        foreach (var cadaver in cadavers)
                        {
                            var existingCadaver = existingTown.TownCadavers.FirstOrDefault(c => c.IdUser == cadaver.IdUser);
                            if (existingCadaver == null)
                            {
                                DbContext.Add(cadaver);
                            }
                            else
                            {
                                existingCadaver.UpdateAllButKeysProperties(cadaver, ignoreNull: true);
                            }
                        }
                        // Régénération nocturne des zones, pour les nuits pas encore traitées (voir
                        // DigRegeneration). Les cases ne sont chargées que s'il y a une nuit à appliquer.
                        DigRegeneration.ApplyPendingNights(DbContext,
                            existingTown,
                            () => DbContext.MapCells.Where(cell => cell.IdTown == existingTown.IdTown).ToList(),
                            myHordeMeResponse.Map,
                            MyHordesScrutateurConfiguration);
                        await DbContext.SaveChangesAsync();
                        Logger.LogDebug("GetSimpleMeAsync Update de toute la Town après {ElapsedMs} ms", sw.ElapsedMilliseconds);
                    }
                    await transaction.CommitAsync();
                    Logger.LogDebug("GetSimpleMeAsync Transaction commit {ElapsedMs} ms", sw.ElapsedMilliseconds);
                }
                Logger.LogDebug("GetSimpleMeAsync Lock released {ElapsedMs} ms", sw.ElapsedMilliseconds);
            }
            else if (await DbContext.Users.AnyAsync(u => u.IdUser == myHordeMeResponse.Id.Value))
            {
                // Hors ville : rien d'autre à synchroniser ici, mais c'est le bon moment pour rafraîchir
                // pictos/playedMaps (throttlé 24h dans ImportUserPictosAsync) — ce joueur vient
                // probablement de terminer une vie, son historique a de bonnes chances d'avoir changé.
                QueuePictosImportInBackground(myHordeMeResponse.Id.Value, 0);
            }

            // Pictos gagnés par les morts dans cette ville. Aucune requête MyHordes supplémentaire
            // (les données sont déjà dans la réponse ci-dessus), mais un volume d'écritures qui n'a
            // rien à faire sur le chemin de l'authentification : on le confie à une tâche de fond,
            // qui reprendra le verrou de la ville pour son compte.
            if (townSynchronized)
            {
                QueueCadaverPictosUpsert(-myHordeMeResponse.MapId!.Value, myHordeMeResponse.Map!.Cadavers);

                // Pareil pour pictos/playedMaps. Pas de garde "nouvelle ville pour ce citoyen" ici :
                // map.citizens liste TOUS les citoyens de la ville, donc la ligne TownCitizen d'un
                // joueur peut déjà exister sans qu'il ait lui-même synchronisé (créée par la synchro
                // d'un AUTRE citoyen — voir MyHordeCitizenToUserValueResolver). Le seul signal fiable est
                // celui d'ImportUserPictosAsync : la ville retenue par le dernier import du joueur lui-même.
                QueuePictosImportInBackground(myHordeMeResponse.Id.Value, myHordeMeResponse.MapId!.Value);
            }

            return Mapper.Map<SimpleMeDto>(myHordeMeResponse);
        }

        /// <summary>
        /// Résolution userId depuis un userKey, alimentée uniquement par <see cref="GetSimpleMeAsync"/>
        /// (userKey ET identité MyHordes vérifiés ensemble dans le même appel). Sert de repli 429/503
        /// à AuthenticationController — jamais de valeur fournie par le client (voir C2). Clé = hash
        /// du userKey, jamais le userKey en clair (SHA256 suffit, ce n'est pas un stockage de mot de
        /// passe, juste éviter de le traîner inutilement en mémoire).
        /// </summary>
        /// <remarks>
        /// ponytail: en mémoire, jamais purgée — une entrée par userKey distinct vu depuis le dernier
        /// redémarrage. Volume borné par le nombre de clés MyHordes actives, pas un souci en pratique ;
        /// passer à une entrée avec expiration si ça devait un jour grossir sans borne.
        /// </remarks>
        private static readonly ConcurrentDictionary<string, int> UserIdByUserKeyHash = new();

        private static string HashUserKey(string userKey)
        {
            var hash = SHA256.HashData(Encoding.UTF8.GetBytes(userKey));
            return Convert.ToHexString(hash);
        }

        private void RememberUserKeyToUserId(string userKey, int userId)
        {
            UserIdByUserKeyHash[HashUserKey(userKey)] = userId;
        }

        public async Task<bool> VerifyUserKeyOwnershipAsync(string userKey, int userId)
        {
            var hash = HashUserKey(userKey);
            if (UserIdByUserKeyHash.TryGetValue(hash, out var knownUserId))
            {
                return knownUserId == userId;
            }
            var identity = await MyHordesJsonApiRepository.GetMeIdentityAsync();
            RememberUserKeyToUserId(userKey, identity.Id!.Value);
            return identity.Id.Value == userId;
        }

        public SimpleMeDto? BuildSimpleMeFromDbByUserKey(string userKey)
        {
            if (!UserIdByUserKeyHash.TryGetValue(HashUserKey(userKey), out var userId))
            {
                return null;
            }
            return BuildSimpleMeFromDb(userId);
        }

        private SimpleMeDto? BuildSimpleMeFromDb(int userId)
        {
            var user = DbContext.Users.AsNoTracking().FirstOrDefault(u => u.IdUser == userId);
            if (user == null)
            {
                return null;
            }

            var citizen = DbContext.TownCitizens.AsNoTracking()
                .Include(c => c.IdTownNavigation)
                .FirstOrDefault(c => c.IdUser == userId && !c.IdTownNavigation.IsFinished);
            if (citizen == null)
            {
                return null;
            }

            var town = citizen.IdTownNavigation;

            // IdTown peut être une clé locale provisoire (-mapId, voir TownCreation.HasTownIdCollision) tant que
            // la ville n'a pas de MapId MyHordes synchronisé. L'exposer comme TownId confondrait les
            // deux pour TOUS les consommateurs, qui le lisent comme un vrai MapId (piège
            // IdTown/MapId documenté). Repli impossible dans ce cas : null, comme "rien en BDD" —
            // AuthenticationController rethrow l'exception 429/503 d'origine.
            if (town.MapId == null)
            {
                return null;
            }

            return new SimpleMeDto
            {
                Id = user.IdUser,
                UserName = user.Name,
                Avatar = user.Avatar,
                TownDetails = new SimpleMeTownDetailDto
                {
                    TownId = town.MapId.Value,
                    TownX = town.X,
                    TownY = town.Y,
                    TownMaxX = town.Width,
                    TownMaxY = town.Height,
                    IsChaos = town.IsChaos,
                    IsDevaste = town.IsDevasted,
                    TownType = town.TownTypeId.HasValue ? ((TownType)town.TownTypeId.Value).ToString() : null,
                    Day = town.Day,
                    HasExternalApi = town.HasExternalApi
                }
                // JobDetails laissé à son défaut (Uid/Id/Label/Description vides) : voir commentaire
                // sur l'interface, non consommé par le front.
            };
        }

        /// <summary>
        /// Délai minimal entre deux enregistrements des pictos d'une même ville. Tous les citoyens
        /// d'une ville portent la même liste de cadavres : sans cette garde, une ville de 40 joueurs
        /// se connectant au changement de jour lancerait 40 fois le même travail, sérialisé sur le
        /// verrou de la ville — donc en compétition avec les synchronisations, elles sur le chemin
        /// HTTP. Le contenu ne change qu'à la mort d'un citoyen, quelques minutes de retard sont sans
        /// conséquence. En mémoire seulement : au redémarrage, un premier passage à vide est bénin.
        /// </summary>
        private static readonly TimeSpan CadaverPictosMinimumInterval = TimeSpan.FromMinutes(15);
        private static readonly ConcurrentDictionary<int, DateTime> LastCadaverPictosUpsert = new();

        /// <summary>
        /// Enregistre les pictos des cadavres d'une ville hors du cycle de vie de la requête HTTP.
        /// Le scope dédié est indispensable : le <see cref="MhoContext"/> de la requête est libéré
        /// dès la réponse envoyée, l'utiliser depuis la tâche de fond lèverait un ObjectDisposed.
        /// </summary>
        private void QueueCadaverPictosUpsert(int townId, List<MyHordesCitizenRankingDto>? cadavers)
        {
            if (cadavers == null || cadavers.Count == 0)
            {
                return;
            }
            var now = DateTime.UtcNow;
            // AddOrUpdate plutôt que Try* : la date n'est remplacée que si la précédente est assez
            // ancienne, et l'opération étant atomique, deux connexions simultanées ne peuvent pas
            // toutes les deux se croire les premières.
            var scheduled = false;
            LastCadaverPictosUpsert.AddOrUpdate(townId,
                _ =>
                {
                    scheduled = true;
                    return now;
                },
                (_, previous) =>
                {
                    if (now - previous < CadaverPictosMinimumInterval)
                    {
                        return previous;
                    }
                    scheduled = true;
                    return now;
                });
            if (!scheduled)
            {
                return;
            }
            _ = Task.Run(async () =>
            {
                try
                {
                    using var scope = ServiceScopeFactory.CreateScope();
                    var dbContext = scope.ServiceProvider.GetRequiredService<MhoContext>();
                    await using var townLock = await TownSyncLock.AcquireTownAsync(townId);
                    await UpsertCadaverPictosAsync(dbContext, townId, cadavers);
                }
                catch (Exception ex)
                {
                    // Date retirée (si personne ne l'a remplacée) : la connexion suivante retente sans attendre 15 min.
                    LastCadaverPictosUpsert.TryRemove(new KeyValuePair<int, DateTime>(townId, now));
                    Logger.LogWarning(ex, "GetSimpleMeAsync: échec de la mise à jour des pictos des cadavers de la ville {TownId}", townId);
                }
            });
        }

        /// <summary>
        /// Déclenche ImportUserPictosAsync hors du cycle de vie de la requête HTTP. Scope dédié pour
        /// la même raison que <see cref="QueueCadaverPictosUpsert"/> : le DbContext de la requête est
        /// libéré dès la réponse envoyée. ImportUserPictosAsync gère lui-même son propre throttle
        /// (24h) et son propre verrou (villes de l'historique du joueur) : rien à dupliquer ici.
        /// </summary>
        public void QueuePictosImportInBackground(int userId, int currentMapId)
        {
            // Capturé ici, dans le scope requête où JwtActionFilter/GetToken l'a déjà posé : le nouveau
            // scope de fond a son propre IUserInfoProvider vide, sinon GenerateUrl y enverrait un
            // userkey= vide et MyHordes rejetterait l'appel en invalid_userkey (voir ExternalToolsUpdateJobRunner
            // pour le même besoin de capture).
            var userKey = UserInfoProvider.UserKey;
            _ = Task.Run(async () =>
            {
                try
                {
                    using var scope = ServiceScopeFactory.CreateScope();
                    scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserKey = userKey;
                    var fetcherService = scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>();
                    await fetcherService.ImportUserPictosAsync(userId, currentMapId);
                }
                catch (Exception ex)
                {
                    Logger.LogWarning(ex, "GetSimpleMeAsync: échec de l'import automatique des pictos/playedMaps pour {UserId}", userId);
                }
            });
        }

        // Pictos obtenus par chaque mort DANS cette ville (champ `rewards` des cadavers).
        // Le référentiel Picto est complété à la volée : `rewards` porte les libellés dans les
        // 4 langues demandées, mais pas `community`, qui reste donc à sa valeur par défaut.
        // Ne couvre que les morts : les pictos d'un survivant ne remontent jamais par cette voie.
        // Le contexte est passé explicitement : l'appelant tourne en tâche de fond, avec le sien.
        private async Task UpsertCadaverPictosAsync(MhoContext dbContext, int townId, List<MyHordesCitizenRankingDto>? cadavers)
        {
            // L'id du cadavre sert de clé (IdUser) : sans lui la ligne n'identifie personne.
            var cadaversWithPictos = cadavers?
                .Where(cadaver => cadaver.Id.HasValue && cadaver.Rewards != null && cadaver.Rewards.Count > 0)
                .ToList();
            if (cadaversWithPictos == null || cadaversWithPictos.Count == 0)
            {
                return;
            }

            var rewards = cadaversWithPictos.SelectMany(cadaver => cadaver.Rewards!.Values).ToList();

            // Référentiel d'abord : Picto porte la FK de TownCitizenPicto
            var clesPictoParMhId = await UpsertPictoReferentialAsync(dbContext, rewards);

            var lastUpdate = DateTime.UtcNow;
            // Indexation par (citoyen, picto) : le rapprochement ligne à ligne était quadratique,
            // et une ville de fin de saison peut compter plusieurs centaines de lignes.
            var existingLines = await dbContext.TownCitizenPictos
                .Where(picto => picto.IdTown == townId)
                .ToDictionaryAsync(picto => (picto.IdUser, picto.IdPicto));
            foreach (var cadaver in cadaversWithPictos)
            {
                // Une ligne de picto n'a de sens qu'avec son id ET son compteur. Si MyHordes ne les
                // a pas transmis, on n'écrit rien : ni ligne inventée, ni compteur existant écrasé.
                foreach (var reward in cadaver.Rewards!.Values.Where(reward => reward.Id.HasValue && reward.Number.HasValue))
                {
                    // L'identifiant reçu est celui de MyHordes : il se traduit en clé MHO, il ne se
                    // recopie pas. Le référentiel vient d'être complété, un mhId absent de la
                    // correspondance signalerait un défaut de cet appel — la ligne est écartée
                    // plutôt que rattachée à un picto au hasard.
                    if (!clesPictoParMhId.TryGetValue(reward.Id!.Value, out var clePicto))
                    {
                        Logger.LogWarning("UpsertTownCitizenPictos : picto {MhId} non résolu, ligne ignorée.", reward.Id.Value);
                        continue;
                    }
                    if (existingLines.TryGetValue((cadaver.Id!.Value, clePicto), out var existingLine))
                    {
                        existingLine.Count = reward.Number!.Value;
                        existingLine.LastUpdate = lastUpdate;
                    }
                    else
                    {
                        dbContext.TownCitizenPictos.Add(new TownCitizenPicto()
                        {
                            IdTown = townId,
                            IdUser = cadaver.Id.Value,
                            IdPicto = clePicto,
                            Count = reward.Number!.Value,
                            LastUpdate = lastUpdate
                        });
                    }
                }
            }
            await dbContext.SaveChangesAsync();
        }

        /// <summary>
        /// Complète le référentiel des pictos avec ceux encore inconnus, sous
        /// <see cref="ReferentialImportLock"/> et avec son propre enregistrement : les lignes de
        /// détail qui les référencent ne peuvent être écrites qu'une fois ceux-ci en base.
        /// </summary>
        private Task<Dictionary<int, int>> UpsertPictoReferentialAsync(MhoContext dbContext, List<MyHordesTownPictoDto> rewards)
        {
            var modeles = rewards
                .Where(reward => reward.Id.HasValue)
                .GroupBy(reward => reward.Id!.Value)
                .ToDictionary(group => group.Key, group => group.First());
            return ResoudreClesPictosAsync(dbContext, modeles.Keys, mhId =>
            {
                var reward = modeles[mhId];
                return new Picto()
                {
                    Img = MyHordesExtensions.RemoveImageFingerprint(reward.Img) ?? string.Empty,
                    NameFr = reward.Name?.Fr,
                    NameEn = reward.Name?.En,
                    NameEs = reward.Name?.Es,
                    NameDe = reward.Name?.De,
                    DescFr = reward.Desc?.Fr,
                    DescEn = reward.Desc?.En,
                    DescEs = reward.Desc?.Es,
                    DescDe = reward.Desc?.De,
                    Rare = reward.Rare == true
                };
            });
        }

        /// <summary>
        /// Garantit qu'un picto existe en base pour chaque identifiant MyHordes fourni, et renvoie
        /// la correspondance <c>mhId → clé MHO</c> dont les compteurs ont besoin.
        /// </summary>
        /// <remarks>
        /// <para>
        /// La clé appartient à MHO dès la création, jamais celle de MyHordes : c'est un
        /// auto-incrément de fixtures, qui change d'une instance du jeu à l'autre.
        /// </para>
        /// <para>
        /// Les récompenses des joueurs ne portent pas le nom du prototype : ces pictos naissent donc
        /// sans <c>uid</c>. C'est <c>/json/pictos</c> qui le leur donnera, en les rattachant par
        /// leur <c>mhId</c> — voir l'adoption préalable de <c>ImportPictos</c>.
        /// </para>
        /// <para>
        /// Un picto dont le <c>mhId</c> n'est pas encore renseigné est lu sous sa clé : c'est ce
        /// qu'elle signifiait avant le découplage, et la seule lecture possible d'une base que le
        /// remplissage n'aurait pas encore traversée.
        /// </para>
        /// </remarks>
        private async Task<Dictionary<int, int>> ResoudreClesPictosAsync(MhoContext dbContext, IEnumerable<int> mhIds, Func<int, Picto> creer)
        {
            // Verrou du référentiel, partagé avec ImportPictosAsync : les deux créent des pictos sous la clé Max + 1.
            await ReferentialImportLock.WaitAsync();
            try
            {
                var parMhId = (await dbContext.Pictos
                    .Select(picto => new { picto.IdPicto, picto.MhId })
                    .ToListAsync())
                    .ToDictionary(picto => picto.MhId ?? picto.IdPicto, picto => picto.IdPicto);
                var manquants = mhIds.Distinct().Where(mhId => !parMhId.ContainsKey(mhId)).ToList();
                if (manquants.Count == 0)
                {
                    return parMhId;
                }
                var prochaineCle = (await dbContext.Pictos.MaxAsync(picto => (int?)picto.IdPicto) ?? 0) + 1;
                foreach (var mhId in manquants)
                {
                    var picto = creer(mhId);
                    picto.IdPicto = prochaineCle++;
                    picto.MhId = mhId;
                    dbContext.Pictos.Add(picto);
                    parMhId[mhId] = picto.IdPicto;
                }
                await dbContext.SaveChangesAsync();
                return parMhId;
            }
            finally
            {
                ReferentialImportLock.Release();
            }
        }

        // Délai minimal entre deux imports de pictos d'un même joueur. L'appel est le plus lourd de
        // MyHordes (une requête SQL par ville jouée, sans cache de leur côté) et n'importe qui peut
        // le déclencher depuis n'importe quel profil : sans cette garde, la fonctionnalité serait
        // intenable. Les pictos ne bougeant qu'en fin de ville, un jour de fraîcheur suffit.
        private static readonly TimeSpan PictosImportMinimumInterval = TimeSpan.FromHours(24);

        /// <summary>
        /// Vrai si l'import doit attendre la fin des 24 h. Le joueur qui a quitté la ville du dernier
        /// import l'a terminée : MyHordes valide les pictos d'une vie à la confirmation de la mort,
        /// préalable à toute sortie de ville. Ville courante inconnue (null) : 24 h strictes.
        /// </summary>
        public static bool IsPictosImportThrottled(DateTime? importedAt, int? importMapId, int? currentMapId, DateTime utcNow)
        {
            if (!importedAt.HasValue || utcNow - importedAt.Value >= PictosImportMinimumInterval)
            {
                return false;
            }
            return !(importMapId.HasValue && currentMapId.HasValue && importMapId.Value != currentMapId.Value);
        }

        // Le throttle 24h ci-dessous est un check-then-act : sans verrou, deux imports démarrés à
        // quelques secondes d'intervalle (deux requêtes de connexion concurrentes du même joueur) lisent
        // tous les deux "pas encore fait" avant que le premier n'écrive PictosHistoryImportedAt à la
        // toute fin, et appellent MyHordes en double (observé en prod le 2026-09-09). Clé = userId,
        // jamais retirée : même justification que TownSyncLock._townGates.
        private static readonly ConcurrentDictionary<int, SemaphoreSlim> PictosImportGates = new();

        // PictosHistoryImportedAt n'est écrit qu'à la fin d'un import RÉUSSI : un échec (quota MyHordes
        // atteint) ne le touche jamais, et sans mémoire séparée de cet échec, un joueur hors ville
        // (GetSimpleMeAsync le retente à chaque connexion) rappelle MyHordes en boucle sans jamais
        // laisser le quota se libérer (observé en prod le 2026-09-09). Clé = userId, jamais retirée :
        // même justification que PictosImportGates ci-dessus.
        private static readonly ConcurrentDictionary<int, DateTime> LastPictosImportFailureAt = new();
        private static readonly TimeSpan PictosImportFailureCooldown = TimeSpan.FromMinutes(5);

        /// <summary>
        /// Importe le total des pictos d'un joueur et le détail de son historique par ville, en un
        /// seul appel MyHordes. Renvoie false sans rien faire si l'import est déjà récent, ou si une
        /// tentative a échoué il y a moins de <see cref="PictosImportFailureCooldown"/>.
        /// </summary>
        public async Task<bool> ImportUserPictosAsync(int userId, int? currentMapId = null)
        {
            var gate = PictosImportGates.GetOrAdd(userId, _ => new SemaphoreSlim(1, 1));
            await gate.WaitAsync();
            try
            {
                var user = await DbContext.Users.FirstOrDefaultAsync(u => u.IdUser == userId);
                if (user == null)
                {
                    throw new MhoTechnicalException($"Utilisateur introuvable : {userId}");
                }
                if (IsPictosImportThrottled(user.PictosHistoryImportedAt, user.PictosImportMapId, currentMapId, DateTime.UtcNow))
                {
                    Logger.LogDebug("ImportUserPictos: import ignoré pour {UserId}, déjà fait le {Date}", userId, user.PictosHistoryImportedAt);
                    return false;
                }
                if (LastPictosImportFailureAt.TryGetValue(userId, out var lastFailure)
                    && DateTime.UtcNow - lastFailure < PictosImportFailureCooldown)
                {
                    Logger.LogDebug("ImportUserPictos: import ignoré pour {UserId}, échec récent le {Date}", userId, lastFailure);
                    return false;
                }

                MyHordesUserDetailsDto response;
                try
                {
                    response = await MyHordesJsonApiRepository.GetUserPictosAsync(userId);
                }
                catch
                {
                    LastPictosImportFailureAt[userId] = DateTime.UtcNow;
                    throw;
                }

                // L'import crée / met à jour des lignes Town, comme la synchronisation de ville : sans
                // ce verrou, deux écritures concurrentes sur la même ville se marcheraient dessus.
                // L'ensemble des villes touchées (l'historique de CE joueur) est connu à l'avance : un
                // verrou ciblé sur ces villes suffit, pas besoin du verrou global qui bloquerait toutes
                // les autres synchros du serveur pendant l'import. Clé -mapId brut, comme tous les
                // écrivains (synchro, login, expéditions) : verrouiller l'IdTown résolu d'une ville
                // migrée n'excluait personne, et coûtait une requête par ville jouée.
                var townLockKeys = (response.PlayedMaps ?? new List<MyHordesCitizenRankingDto>())
                    .Where(played => played.MapId.HasValue)
                    .Select(played => -played.MapId!.Value)
                    .Distinct()
                    .ToList();
                await using (await TownSyncLock.AcquireTownsAsync(townLockKeys))
                {
                    await PersistUserPictosAsync(response, userId, currentMapId);
                }
                return true;
            }
            finally
            {
                gate.Release();
            }
        }

        private async Task PersistUserPictosAsync(MyHordesUserDetailsDto response, int userId, int? currentMapId)
        {
            // Les villes de l'historique doivent exister avant d'y rattacher des pictos (FK).
            // Attention : UpsertPlayedMaps se termine par un ChangeTracker.Clear(). Toute entité
            // chargée avant lui est détachée, et la modifier ensuite ne partirait jamais en base —
            // sans la moindre erreur. Rien ne doit donc être chargé avant cet appel pour être écrit
            // après (le `user` l'était, et sa date d'import était silencieusement perdue).
            var townIdByPlayedMap = await UpsertPlayedMapsAsync(response.PlayedMaps, userId);

            var lastUpdate = DateTime.UtcNow;
            var rewards = response.Rewards ?? new List<MyHordesReward>();
            var pictosByTown = (response.PlayedMaps ?? new List<MyHordesCitizenRankingDto>())
                .Where(played => played.MapId.HasValue && played.Rewards != null && played.Rewards.Count > 0)
                .ToList();

            // Référentiel : les deux sources décrivent les pictos dans les 4 langues, et doivent être
            // créées avant tout compteur (FK). Aucune ne porte `community`, qui reste à sa valeur par
            // défaut. Le total et l'historique ne se recouvrent pas exactement (le total inclut les
            // imports Twinoid, l'historique peut contenir des villes alpha exclues du total).
            // Les identifiants reçus sont ceux de MyHordes : ils se traduisent en clés MHO. La
            // résolution crée au passage les pictos encore inconnus, sous une clé attribuée par MHO.
            var modelesParMhId = rewards
                .Where(reward => reward.Id.HasValue)
                .GroupBy(reward => reward.Id!.Value)
                .ToDictionary(group => group.Key, group => group.First());
            var describedRewards = pictosByTown
                .SelectMany(played => played.Rewards!.Values)
                .Where(reward => reward.Id.HasValue)
                .GroupBy(reward => reward.Id!.Value)
                .Select(group => group.First())
                .ToList();
            var describedParMhId = describedRewards.ToDictionary(reward => reward.Id!.Value);

            var clesPictoParMhId = await ResoudreClesPictosAsync(DbContext,
                modelesParMhId.Keys.Concat(describedParMhId.Keys),
                mhId =>
                {
                    // Le total et l'historique ne se recouvrent pas exactement : le total inclut les
                    // imports Twinoid, l'historique peut contenir des villes alpha qui en sont
                    // exclues. Les deux décrivent le picto dans les 4 langues, l'un ou l'autre suffit.
                    if (modelesParMhId.TryGetValue(mhId, out var reward))
                    {
                        return new Picto()
                        {
                            Img = MyHordesExtensions.RemoveImageFingerprint(reward.Img) ?? string.Empty,
                            NameFr = reward.Name?.Fr,
                            NameEn = reward.Name?.En,
                            NameEs = reward.Name?.Es,
                            NameDe = reward.Name?.De,
                            DescFr = reward.Desc?.Fr,
                            DescEn = reward.Desc?.En,
                            DescEs = reward.Desc?.Es,
                            DescDe = reward.Desc?.De,
                            Rare = reward.Rare != 0
                        };
                    }
                    var described = describedParMhId[mhId];
                    return new Picto()
                    {
                        Img = MyHordesExtensions.RemoveImageFingerprint(described.Img) ?? string.Empty,
                        NameFr = described.Name?.Fr,
                        NameEn = described.Name?.En,
                        NameEs = described.Name?.Es,
                        NameDe = described.Name?.De,
                        DescFr = described.Desc?.Fr,
                        DescEn = described.Desc?.En,
                        DescEs = described.Desc?.Es,
                        DescDe = described.Desc?.De,
                        Rare = described.Rare == true
                    };
                });

            // Total du joueur
            var existingTotals = await DbContext.UserPictos.Where(picto => picto.IdUser == userId).ToListAsync();
            // Id et compteur sont tous deux indispensables : sans eux la ligne n'est ni créée, ni
            // mise à jour — un total existant ne doit pas être écrasé par une valeur inventée.
            foreach (var reward in rewards.Where(reward => reward.Id.HasValue && reward.Number.HasValue))
            {
                if (!clesPictoParMhId.TryGetValue(reward.Id!.Value, out var clePicto))
                {
                    Logger.LogWarning("ImportUserPictos : picto {MhId} non résolu, total ignoré.", reward.Id.Value);
                    continue;
                }
                var existingTotal = existingTotals.FirstOrDefault(picto => picto.IdPicto == clePicto);
                if (existingTotal == null)
                {
                    DbContext.UserPictos.Add(new UserPicto()
                    {
                        IdUser = userId,
                        IdPicto = clePicto,
                        Count = reward.Number!.Value,
                        LastUpdate = lastUpdate
                    });
                }
                else
                {
                    existingTotal.Count = reward.Number!.Value;
                    existingTotal.LastUpdate = lastUpdate;
                }
            }

            // Détail par ville
            var existingTownPictos = await DbContext.TownCitizenPictos.Where(picto => picto.IdUser == userId).ToListAsync();
            foreach (var played in pictosByTown)
            {
                // Une vie écartée par UpsertPlayedMaps n'a pas de ville sûre : ses pictos ne sont pas rangés.
                if (!townIdByPlayedMap.TryGetValue(played, out var townId))
                {
                    continue;
                }
                foreach (var reward in played.Rewards!.Values.Where(reward => reward.Id.HasValue && reward.Number.HasValue))
                {
                    if (!clesPictoParMhId.TryGetValue(reward.Id!.Value, out var clePicto))
                    {
                        Logger.LogWarning("ImportUserPictos : picto {MhId} non résolu, détail par ville ignoré.", reward.Id.Value);
                        continue;
                    }
                    var existingLine = existingTownPictos.FirstOrDefault(line => line.IdTown == townId && line.IdPicto == clePicto);
                    if (existingLine == null)
                    {
                        DbContext.TownCitizenPictos.Add(new TownCitizenPicto()
                        {
                            IdTown = townId,
                            IdUser = userId,
                            IdPicto = clePicto,
                            Count = reward.Number!.Value,
                            LastUpdate = lastUpdate
                        });
                    }
                    else
                    {
                        existingLine.Count = reward.Number!.Value;
                        existingLine.LastUpdate = lastUpdate;
                    }
                }
            }

            // Rechargé ici, et non réutilisé depuis l'appelant : le ChangeTracker.Clear() de
            // UpsertPlayedMaps aurait détaché l'instance chargée en amont.
            var user = await DbContext.Users.FirstAsync(u => u.IdUser == userId);
            user.PictosHistoryImportedAt = lastUpdate;
            if (currentMapId.HasValue)
            {
                user.PictosImportMapId = currentMapId.Value;
            }
            await DbContext.SaveChangesAsync();
            Logger.LogInformation("ImportUserPictos: {PictoCount} pictos et {TownCount} villes importés pour {UserId}",
                rewards.Count, pictosByTown.Count, userId);
        }

        // Importe / met à jour les villes de l'historique du joueur (playedMaps = vies passées).
        // Ce sont toujours des villes TERMINÉES : on peut donc les marquer IsFinished sans ambiguïté,
        // et on récupère au passage type + score + nom + saison (indisponibles via /json/towns).
        // Seul le mapId est fourni (pas le townId réel) → on clé par ligne provisoire -mapId, qu'un
        // import groupé ultérieur pourra migrer vers le townId stable. Un mapId pouvant être recyclé
        // d'une saison à l'autre, on ne réutilise une ligne existante que si la saison est compatible.
        // `userId` est le joueur À QUI appartient cet historique : ce n'est pas toujours le joueur
        // connecté (l'import de pictos passe l'historique d'un tiers), et s'y tromper rattacherait
        // les villes d'autrui au compte courant.
        private async Task<IReadOnlyDictionary<MyHordesCitizenRankingDto, int>> UpsertPlayedMapsAsync(List<MyHordesCitizenRankingDto>? playedMaps, int userId)
        {
            // Par vie passée et non par mapId : un même mapId peut désigner une ville Twinoid et une
            // ville MyHordes dans le même historique.
            var townIdByPlayedMap = new Dictionary<MyHordesCitizenRankingDto, int>();
            if (playedMaps == null || playedMaps.Count == 0)
            {
                // Rien à importer, mais l'import a bien eu lieu : sans cette marque, un joueur sans
                // historique (premier séjour) le retenterait à chacune de ses connexions.
                await MarkPlayedMapsImportedAsync(userId);
                return townIdByPlayedMap;
            }

            // L'historique peut compter >100 villes (127 observées en réel) : on charge toutes les lignes
            // candidates en UNE requête (par townId réel via MapId, ou par clé provisoire -mapId) plutôt
            // qu'une requête par entrée.
            var mapIds = playedMaps.Where(p => p.MapId.HasValue).Select(p => p.MapId!.Value).Distinct().ToList();
            if (mapIds.Count == 0)
            {
                await MarkPlayedMapsImportedAsync(userId);
                return townIdByPlayedMap;
            }
            var provisionalIds = mapIds.Select(id => -id).ToList();
            var existingTowns = await DbContext.Towns
                .Where(t => (t.MapId.HasValue && mapIds.Contains(t.MapId.Value)) || provisionalIds.Contains(t.IdTown))
                .ToListAsync();

            // IdTown des villes de l'historique effectivement traitées : sert ensuite à rattacher
            // le joueur courant à ces villes via TownCitizen (le profil liste les villes par ce lien).
            var processedTownIds = new HashSet<int>();

            foreach (var played in playedMaps)
            {
                if (!played.MapId.HasValue)
                {
                    continue;
                }
                var mapId = played.MapId.Value;

                var candidates = existingTowns
                    .Where(t => t.MapId == mapId || t.IdTown == -mapId)
                    .ToList();
                var town = candidates.FirstOrDefault(t =>
                    !t.Season.HasValue || !played.Season.HasValue || t.Season.Value == played.Season.Value);

                if (town == null)
                {
                    // Aucune ligne compatible. Si -mapId est déjà occupé par une ville d'une autre saison,
                    // on ne l'écrase pas (même garde-fou que TownCreation.HasTownIdCollision).
                    if (candidates.Any(t => t.IdTown == -mapId))
                    {
                        Logger.LogWarning("UpsertPlayedMaps: mapId {MapId} recyclé (ligne provisoire d'une autre saison) — entrée ignorée.", mapId);
                        continue;
                    }
                    town = new Town { IdTown = -mapId, MapId = mapId };
                    DbContext.Towns.Add(town);
                    existingTowns.Add(town);
                }

                processedTownIds.Add(town.IdTown);
                townIdByPlayedMap[played] = town.IdTown;

                town.IsFinished = true;
                if (!string.IsNullOrEmpty(played.MapName))
                {
                    town.Name = played.MapName;
                }
                if (played.Season.HasValue)
                {
                    town.Season = played.Season;
                }
                if (played.Score.HasValue)
                {
                    town.Score = played.Score;
                }
                if (played.Day.HasValue)
                {
                    town.Day = played.Day.Value;
                }
                var phase = TownExtensions.MapTownPhase(played.Phase);
                if (phase != null)
                {
                    town.PhaseId = (int)phase;
                }
                var type = TownExtensions.MapTownType(played.Type);
                if (type != null)
                {
                    town.TownTypeId = (int)type;
                }
            }

            await DbContext.SaveChangesAsync();

            // Rattache le joueur à chacune de ses villes d'historique. Sans ce lien TownCitizen,
            // ses villes terminées n'apparaîtraient pas dans son profil (qui liste les villes via
            // TownCitizen) : sur une ville terminée, le joueur n'est plus présent dans map.citizens et
            // n'est donc jamais rattaché par la synchro classique. On ne crée que les liens manquants,
            // et seulement si l'utilisateur existe déjà en base (playedMaps peut arriver hors ville).
            if (userId > 0 && processedTownIds.Count > 0 && await DbContext.Users.AnyAsync(u => u.IdUser == userId))
            {
                var townIdList = processedTownIds.ToList();
                var alreadyLinked = await DbContext.TownCitizens
                    .Where(c => c.IdUser == userId && townIdList.Contains(c.IdTown))
                    .Select(c => c.IdTown)
                    .ToHashSetAsync();
                LastUpdateInfo? systemLastUpdate = null;
                foreach (var townId in processedTownIds)
                {
                    if (alreadyLinked.Contains(townId))
                    {
                        continue;
                    }
                    if (systemLastUpdate == null)
                    {
                        // LastUpdateInfo « système » partagé : rattachement non lié à une synchro précise.
                        systemLastUpdate = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
                        DbContext.LastUpdateInfos.Add(systemLastUpdate);
                    }
                    DbContext.TownCitizens.Add(new TownCitizen
                    {
                        IdTown = townId,
                        IdUser = userId,
                        IsImmuneToSoul = false,
                        IdLastUpdateInfoNavigation = systemLastUpdate
                    });
                }
                await DbContext.SaveChangesAsync();

                await UpsertPlayedMapsCadaversAsync(playedMaps, userId, townIdByPlayedMap);
                await DbContext.SaveChangesAsync();
            }

            DbContext.ChangeTracker.Clear();
            await MarkPlayedMapsImportedAsync(userId);
            return townIdByPlayedMap;
        }

        /// <summary>
        /// Enregistre les points d'âme que le joueur a gagnés dans chacune de ses villes passées.
        /// </summary>
        /// <remarks>
        /// <para>
        /// Mesuré le 2026-07-27 contre myhordes.de : <c>playedMaps</c> renvoie <c>sp</c> sur
        /// 127 entrées sur 127. C'est la source la plus large pour un joueur donné, la seule qui
        /// couvre toutes ses villes passées d'un coup. Chaque vie passée est une vie terminée
        /// (<c>getPastLifes()</c> écarte les citoyens encore vivants), la ligne <c>TownCadaver</c>
        /// est donc le bon porteur.
        /// </para>
        /// <para>
        /// À appeler AVANT le <c>ChangeTracker.Clear()</c> qui clôt <c>UpsertPlayedMaps</c> :
        /// après lui, toute entité chargée est détachée et l'écriture serait perdue en silence.
        /// </para>
        /// </remarks>
        private async Task UpsertPlayedMapsCadaversAsync(List<MyHordesCitizenRankingDto> playedMaps, int userId,
            IReadOnlyDictionary<MyHordesCitizenRankingDto, int> townIdByPlayedMap)
        {
            var parTown = new Dictionary<int, MyHordesCitizenRankingDto>();
            foreach (var played in playedMaps)
            {
                // `dtype > 0` est le discriminant du décès déjà employé par l'import de villes. Sur
                // les 127 vies passées du compte de test, toutes le portent : une vie passée est une
                // vie terminée. On le lit tout de même plutôt que de le supposer.
                if (!played.MapId.HasValue || !(played.Dtype > 0))
                {
                    continue;
                }
                if (townIdByPlayedMap.TryGetValue(played, out var townId))
                {
                    parTown[townId] = played;
                }
            }
            if (parTown.Count == 0)
            {
                return;
            }

            var townIds = parTown.Keys.ToList();
            var cadavresExistants = await DbContext.TownCadavers
                .Where(cadaver => cadaver.IdUser == userId && townIds.Contains(cadaver.IdTown))
                .ToListAsync();
            // Le drapeau `Dead` du citoyen conditionne l'affichage : GetCitizens ne rattache le
            // cadavre qu'aux citoyens morts. Sans lui, les points d'âme seraient écrits en base et
            // invisibles — c'est exactement ce qui arrivait avant cette correction.
            var citoyens = await DbContext.TownCitizens
                .Where(citizen => citizen.IdUser == userId && townIds.Contains(citizen.IdTown))
                .ToListAsync();

            foreach (var (townId, played) in parTown)
            {
                var cadaver = cadavresExistants.FirstOrDefault(c => c.IdTown == townId);
                if (cadaver == null)
                {
                    cadaver = new TownCadaver { IdTown = townId, IdUser = userId };
                    DbContext.TownCadavers.Add(cadaver);
                }
                // Écritures gardées : ce DTO sert plusieurs projections aux champs différents.
                if (played.Sp.HasValue)
                {
                    cadaver.SoulPoints = played.Sp;
                }
                if (played.Survival.HasValue)
                {
                    cadaver.SurvivalDay = played.Survival;
                }
                cadaver.CauseOfDeath = played.Dtype;

                var citoyen = citoyens.FirstOrDefault(c => c.IdTown == townId);
                if (citoyen != null)
                {
                    citoyen.Dead = true;
                }
            }
            Logger.LogInformation("UpsertPlayedMaps: {Count} vies passées enregistrées pour {UserId} (points d'âme, survie, cause du décès)",
                parTown.Count, userId);
        }

        /// <summary>
        /// Date le dernier import de l'historique des villes du joueur. C'est elle qui dispense la
        /// synchronisation de connexion de refaire ce travail à chaque getMe.
        /// ExecuteUpdate et non une entité suivie : UpsertPlayedMaps se termine par un
        /// ChangeTracker.Clear() qui détacherait tout User chargé, et l'écriture serait perdue en
        /// silence. Un joueur absent de la table n'est pas mis à jour (0 ligne) : sa date reste nulle
        /// et l'import sera retenté à sa prochaine connexion, une fois son compte créé.
        /// </summary>
        private async Task MarkPlayedMapsImportedAsync(int userId)
        {
            if (userId <= 0)
            {
                return;
            }
            await DbContext.Users
                .Where(u => u.IdUser == userId)
                .ExecuteUpdateAsync(setters => setters.SetProperty(u => u.PlayedMapsImportedAt, DateTime.UtcNow));
        }

        public IEnumerable<HeroSkillDto> GetHeroSkills()
        {
            var models = DbContext.HeroSkills.ToList();
            var dtos = Mapper.Map<List<HeroSkillDto>>(models);
            return dtos;
        }

        public IEnumerable<CauseOfDeathDto> GetCausesOfDeath()
        {
            var models = DbContext.CauseOfDeaths.ToList();
            var dtos = Mapper.Map<List<CauseOfDeathDto>>(models);
            return dtos;
        }

        public IEnumerable<CleanUpTypeDto> GetCleanUpTypes()
        {
            var models = DbContext.TownCadaverCleanUpTypes.ToList();
            var dtos = Mapper.Map<List<CleanUpTypeDto>>(models);
            return dtos;
        }

        public IEnumerable<ItemRecipeDto> GetRecipes()
        {
            var models = DbContext.Recipes
                // Une recette à erreur forcée n'assemble jamais rien : côté jeu, elle affiche
                // seulement un message. L'exposer la ferait apparaître comme un doublon de la
                // vraie recette, à laquelle rien ne la distingue par ailleurs.
                .Where(recipe => recipe.ForcedErrorMessage == null)
                .Include(recipe => recipe.RecipeItemComponents)
                    .ThenInclude(item => item.IdItemNavigation)
                .Include(recipe => recipe.RecipeItemResults)
                    .ThenInclude(item => item.IdItemNavigation)
                .Include(recipe => recipe.ProvokingItemNavigation)
                .ToList();
            var dtos = Mapper.Map<List<ItemRecipeDto>>(models);
            return dtos;
        }

        public async Task<BankLastUpdateDto> GetBankAsync()
        {
            int lastUpdateId = -1;
            try
            {
                var myHordeMeResponse = await MyHordesJsonApiRepository.GetMeAsync();
                // Même clé que le login et le flux ExternalTools (-mapId, jamais le townId résolu) :
                // sans cet alignement, cette écriture et une synchro concurrente de la même ville
                // verrouilleraient deux sémaphores différents et ne s'excluraient pas.
                await using var townLock = await TownSyncLock.AcquireTownAsync(-myHordeMeResponse.MapId!.Value);
                // Enregistrer en base
                await using var transaction = await DbContext.Database.BeginTransactionAsync();
                var newLastUpdate = DbContext.LastUpdateInfos.Update(Mapper.Map<LastUpdateInfo>(UserInfoProvider.GenerateLastUpdateInfo())).Entity;
                await DbContext.SaveChangesAsync();
                var allItems = await DbContext.Items
                    .Include(item => item.IdCategoryNavigation)
                    .AsSplitQuery()
                    .Include(item => item.PropertyNames)
                    .AsSplitQuery()
                    .Include(item => item.ActionNames)
                    .AsSplitQuery()
                    .Include(item => item.RecipeItemComponents)
                        .ThenInclude(recipe => recipe.RecipeNameNavigation)
                        .ThenInclude(recipe => recipe.RecipeItemResults)
                        .AsSplitQuery()
                    .Include(item => item.RecipeItemComponents)
                        .ThenInclude(recipe => recipe.RecipeNameNavigation)
                        .ThenInclude(recipe => recipe.ProvokingItemNavigation)
                        .AsSplitQuery()
                    .Include(item => item.RecipeItemResults)
                    .ToListAsync();
                var newTownlastUpdate = await DbContext.LastUpdateInfos.FirstAsync(x => x.IdLastUpdateInfo == newLastUpdate.IdLastUpdateInfo);
                myHordeMeResponse.Map!.LastUpdateInfo = newTownlastUpdate;
                var town = Mapper.Map<Town>(myHordeMeResponse, opts => { opts.SetDbContext(DbContext); opts.SetAllItems(allItems); });
                TownBankHistory.Record(DbContext, town.IdTown, myHordeMeResponse.Map.Days ?? town.Day, newTownlastUpdate.IdLastUpdateInfo, town.TownBankItems, myHordeMeResponse.Map.City?.Buildings);
                await DbContext.SaveChangesAsync();
                await transaction.CommitAsync();
                lastUpdateId = newTownlastUpdate.IdLastUpdateInfo;
            }
            catch (Exception e)
            {
                Logger.LogError(e, "Erreur lors de l'enregistrement de la banque depuis MyHordes");
            }
            var townDetail = UserInfoProvider.TownDetail;
            var townId = await DbContext.ResolveTownIdAsync(townDetail!.TownId);
            // Toujours la plus récente : un état inchangé n'écrit pas de version pour ce lastUpdateId.
            return GetBankFromDb(townId, -1)!;
        }

        public BankLastUpdateDto? GetBank(int townId, int? lastUpdateId)
        {
            var resolvedTownId = DbContext.ResolveTownId(townId);
            return GetBankFromDb(resolvedTownId, lastUpdateId ?? -1);
        }

        public List<BankVersionDto> GetBankVersions(int townId)
        {
            var resolvedTownId = DbContext.ResolveTownId(townId);
            var visibleIds = TownBankHistory.VisibleVersions(DbContext, resolvedTownId).Select(v => v.IdLastUpdateInfo).ToList();
            var headers = DbContext.TownBankSnapshots.AsNoTracking()
                .Where(s => s.IdTown == resolvedTownId && visibleIds.Contains(s.IdLastUpdateInfo))
                .Select(s => new BankVersionDto
                {
                    Day = s.Day,
                    LastUpdateId = s.IdLastUpdateInfo,
                    UpdateTime = s.IdLastUpdateInfoNavigation.DateUpdate,
                    UserName = s.IdLastUpdateInfoNavigation.IdUserNavigation != null ? s.IdLastUpdateInfoNavigation.IdUserNavigation.Name : null
                })
                .ToList();
            return headers.OrderBy(h => h.LastUpdateId).ToList();
        }

        private BankLastUpdateDto? GetBankFromDb(int townId, int lastUpdateId)
        {
            if (lastUpdateId == -1)
            {
                lastUpdateId = TownBankHistory.LatestSnapshotId(DbContext, townId) ?? -1;
            }
            else if (!TownBankHistory.VisibleVersions(DbContext, townId).Any(v => v.IdLastUpdateInfo == lastUpdateId))
            {
                return null;
            }
            if (lastUpdateId == -1)
            {
                // Aucune banque connue pour cette ville (jamais synchronisée)
                return new BankLastUpdateDto()
                {
                    Bank = new List<StackableItemDto>(),
                    LastUpdateInfo = null
                };
            }
            var townModel = DbContext.Towns
                .Where(town => town.IdTown == townId)
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                  .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                      .ThenInclude(item => item.IdCategoryNavigation)
                      .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                  .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                      .ThenInclude(item => item.PropertyNames)
                      .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                 .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                      .ThenInclude(item => item.ActionNames)
                      .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                  .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                      .ThenInclude(item => item.RecipeItemComponents)
                         .ThenInclude(recipe => recipe.RecipeNameNavigation)
                         .ThenInclude(recipe => recipe.RecipeItemResults)
                         .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                  .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                      .ThenInclude(item => item.RecipeItemComponents)
                         .ThenInclude(recipe => recipe.RecipeNameNavigation)
                         .ThenInclude(recipe => recipe.ProvokingItemNavigation)
                         .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                    .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                        .ThenInclude(item => item.RecipeItemResults)
                        .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                    .ThenInclude(townBankItem => townBankItem.IdItemNavigation)
                        .ThenInclude(item => item.TownWishListItems.Where(wishListItem => wishListItem.IdTown == townId))
                        .AsSplitQuery()
                .Include(town => town.TownBankItems.Where(tbi => tbi.IdLastUpdateInfo == lastUpdateId))
                    .ThenInclude(townBankItem => townBankItem.IdLastUpdateInfoNavigation)
                    .AsSplitQuery()
                .First();

            // Une version de banque vide n'a aucune ligne : l'auteur se lit sur la version elle-même.
            var lastUpdate = DbContext.LastUpdateInfos.AsNoTracking()
                .Include(info => info.IdUserNavigation)
                .First(info => info.IdLastUpdateInfo == lastUpdateId);
            var dtos = Mapper.Map<List<StackableItemDto>>(townModel.TownBankItems.ToList());
            // Catalogue COMPLET en référence, pas seulement le contenu de cette banque : sinon un
            // ouvre-boîte absent de la banque ferait passer une boîte pour « sans outil requis ».
            ItemOpenerResolver.PopulateOpenerRelations(dtos.Select(dto => dto.Item).ToList(), GetItemCatalogForOpenerRelations(), GetActionsByName());
            ItemCatapultEffectResolver.PopulateCatapultEffects(dtos.Select(dto => dto.Item).ToList(), GetItemCatalogForOpenerRelations(), GetItemsCatapultByUid(), GetActionsByName(), GetMetaResultsByName());
            return new BankLastUpdateDto()
            {
                Bank = dtos,
                LastUpdateInfo = Mapper.Map<LastUpdateInfoDto>(lastUpdate)
            };
        }

        public CitizensLastUpdateDto GetCitizens(int townId)
        {
            townId = DbContext.ResolveTownId(townId);
            var models = DbContext.GetTownCitizen(townId)
                .ToList();
            var dtos = Mapper.Map<CitizensLastUpdateDto>(models);
            // Détail des cadavres : TownCadaver n'a pas de navigation depuis TownCitizen
            // (PK (idTown, idUser) partagée mais sans FK), on l'affecte donc à la main.
            var cadaverByUser = DbContext.TownCadavers
                .Where(cadaver => cadaver.IdTown == townId)
                .Include(cadaver => cadaver.CauseOfDeathNavigation)
                .Include(cadaver => cadaver.CleanUpNavigation)
                .Include(cadaver => cadaver.IdUserNavigation)
                .ToList()
                .ToDictionary(cadaver => cadaver.IdUser);
            foreach (var citizen in dtos.Citizens.Where(citizen => citizen.Dead))
            {
                if (cadaverByUser.TryGetValue(citizen.Id, out var cadaverModel))
                {
                    citizen.Cadaver = Mapper.Map<CadaverDto>(cadaverModel);
                }
            }

            // Le demandeur n'est ni citoyen vivant ni citoyen mort (TownCitizen.Dead reste true pour
            // les morts) de cette ville : on ne lui doit que l'identité affichable, pas le contenu
            // (sac, coffre, états, actions, points d'âme...) des autres joueurs.
            if (models.All(citizen => citizen.IdUser != UserInfoProvider.UserId))
            {
                foreach (var citizen in dtos.Citizens)
                {
                    ReduceToMinimalCitizen(citizen);
                }
            }

            return dtos;
        }

        /// <summary>
        /// Retaille un CitizenDto déjà mappé pour un demandeur extérieur à la ville : garde l'identité
        /// affichable (nom, avatar, métier, rôles de ville, niveau de maison) et, pour un mort, la cause
        /// du décès et le message laissé à la ville. Retire tout le reste (sac, coffre, états, actions
        /// quotidiennes/héroïques, chamanique, position, message privé de décès, points d'âme...).
        /// </summary>
        private static void ReduceToMinimalCitizen(CitizenDto citizen)
        {
            citizen.HomeMessage = null;
            citizen.X = 0;
            citizen.Y = 0;
            citizen.HouseDefense = null;
            citizen.NombreJourHero = 0;
            citizen.IsShunned = false;
            citizen.Bag = new BagDto();
            citizen.Chest = null;
            citizen.Status = null;
            citizen.ActionsHeroic = null;
            citizen.ChamanicDetail = null;
            citizen.DailyActions = new List<DailyActionDto>();

            if (citizen.Home?.Content != null)
            {
                citizen.Home.Content = new CitizenHomeValueDto { HouseLevel = citizen.Home.Content.HouseLevel };
            }

            // Survival gardé bien que non affiché en carte légère : c'est le jour de mort (absolu,
            // partagé par toute la ville) sur lequel le front trie les morts (plus récent d'abord).
            citizen.Cadaver = citizen.Dead
                ? new CadaverDto { CauseOfDeath = citizen.Cadaver?.CauseOfDeath, TownMsg = citizen.Cadaver?.TownMsg, Survival = citizen.Cadaver?.Survival ?? 0 }
                : new CadaverDto();
        }

        /// <summary>
        /// Référentiel complet des chantiers, pour la page wiki. Sans ville : c'est le prototype,
        /// pas l'état d'un chantier dans une partie.
        /// </summary>
        /// <remarks>
        /// Porte désormais les trois paliers Pandémonium (0/1/2 plans lus, <see cref="BuildingDto.Tier0Ap"/>
        /// et suivants) et la disponibilité par TownType — extraits depuis les fixtures et
        /// <c>rules.yml</c> du jeu, aucune API MyHordes ne les expose (chantier du 2026-08-06).
        /// </remarks>
        public HomeReferentialDto GetHomeReferential()
        {
            return Citizens.HomeReferentialMapper.Map(MyHordesCodeRepository.GetHomeLevels(), MyHordesCodeRepository.GetHomeUpgrades());
        }

        public NightwatchReferentialDto GetNightwatchReferential()
        {
            var idItemByUid = DbContext.Items.Where(item => item.Uid != null).Select(item => new { item.Uid, item.IdItem })
                .ToDictionary(item => item.Uid!, item => item.IdItem);
            return Nightwatch.NightwatchReferentialMapper.Map(MyHordesCodeRepository.GetNightwatchReferential(), idItemByUid, BuildEmptyUidsByUid());
        }

        /// <summary>Formes vides par uid d'objet rechargé ; vide (et journalisé) si la dérivation échoue.</summary>
        private IReadOnlyDictionary<string, IReadOnlyCollection<string>> BuildEmptyUidsByUid()
        {
            try
            {
                var catalog = GetItems(null).ToList();
                return Nightwatch.NightwatchReferentialMapper.InvertReloadRecipes(
                    ItemReloadRecipesResolver.Build(catalog, GetActionsByName(), GetMetaResultsByName(),
                        _resultGroupsCache ??= MyHordesCodeRepository.GetResultGroups()));
            }
            catch (Exception ex)
            {
                Logger.LogError(ex, "GetNightwatchReferential : échec de la dérivation des formes vides, listes vides");
                return new Dictionary<string, IReadOnlyCollection<string>>();
            }
        }

        public Dictionary<string, BuildingUpgradeCodeModel> GetBuildingUpgrades()
        {
            return MyHordesCodeRepository.GetBuildingUpgrades();
        }

        public Dictionary<string, string> GetItemEmotes()
        {
            return MyHordesCodeRepository.GetItemEmotes();
        }

        public IEnumerable<BuildingDto> GetBuildings()
        {
            var models = DbContext.Buildings
                // Les prototypes retirés du jeu n'ont pas à figurer dans un catalogue.
                .Where(building => !building.IsObsolete)
                .Include(building => building.BuildingRessources)
                    .ThenInclude(resource => resource.IdItemNavigation)
                .Include(building => building.BuildingAvailabilities)
                .ToList();
            return Mapper.Map<List<BuildingDto>>(models);
        }

        public IEnumerable<MyHordesOptimizerRuinDto> GetRuins(int? townId)
        {
            if (townId.HasValue)
            {
                townId = DbContext.ResolveTownId(townId.Value);
                var models = DbContext.MapCells
                     .Where(cell => cell.IdTown == townId)
                     .Where(cell => cell.IdRuin.HasValue)
                     .Include(mapCell => mapCell.IdRuinNavigation)
                      .ThenInclude(ruin => ruin!.RuinItemDrops)
                       .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                          .ThenInclude(item => item.ActionNames)
                          .AsSplitQuery()
                     .Include(mapCell => mapCell.IdRuinNavigation)
                      .ThenInclude(ruin => ruin!.RuinItemDrops)
                       .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                          .ThenInclude(item => item.PropertyNames)
                          .AsSplitQuery()
                     .Include(mapCell => mapCell.IdRuinNavigation)
                      .ThenInclude(ruin => ruin!.RuinItemDrops)
                       .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                          .ThenInclude(item => item.IdCategoryNavigation)
                          .AsSplitQuery()
                     .Select(cell => cell.IdRuinNavigation)
                     .ToList()
                     .DistinctBy(ruin => ruin!.IdRuin);
                ;
                var dtos = Mapper.Map<List<MyHordesOptimizerRuinDto>>(models);
                return dtos;
            }
            else
            {
                var models = DbContext.Ruins
                   // Catalogue seulement. La branche par ville, elle, part des cases de la carte :
                   // c'est un chemin de RÉSOLUTION, et une ruine obsolète encore posée sur une case
                   // doit continuer de s'y afficher — on n'y filtre rien.
                   .Where(ruin => !ruin.IsObsolete)
                   .Include(ruin => ruin.RuinItemDrops)
                     .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                        .ThenInclude(item => item.ActionNames)
                   .Include(ruin => ruin.RuinItemDrops)
                     .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                        .ThenInclude(item => item.PropertyNames)
                   .Include(ruin => ruin.RuinItemDrops)
                     .ThenInclude(itemRuinDrop => itemRuinDrop.IdItemNavigation)
                        .ThenInclude(item => item.IdCategoryNavigation)
                   .ToList();
                var dtos = Mapper.Map<List<MyHordesOptimizerRuinDto>>(models);
                return dtos;
            }
        }

        public List<MapVersionDto> GetMapVersions(int townId)
        {
            var resolvedTownId = DbContext.ResolveTownId(townId);
            var visibleIds = MapHistoryReader.VisibleVersions(DbContext, resolvedTownId).Select(v => v.Id).ToList();
            return DbContext.MapHistoryVersions.AsNoTracking()
                .Where(v => v.IdTown == resolvedTownId && visibleIds.Contains(v.IdMapHistoryVersion))
                .OrderBy(v => v.IdMapHistoryVersion)
                .Select(v => new MapVersionDto
                {
                    Day = v.Day,
                    VersionId = v.IdMapHistoryVersion,
                    UpdateTime = v.DateUpdate,
                    UserName = v.IdUserNavigation != null ? v.IdUserNavigation.Name : null
                })
                .ToList();
        }

        public MyHordesOptimizerMapDto? GetMap(int townId, int? versionId = null)
        {
            townId = DbContext.ResolveTownId(townId);
            if (versionId.HasValue)
            {
                var past = MapHistoryReader.TownAt(DbContext, townId, versionId.Value);
                return past is null ? null : Mapper.Map<MyHordesOptimizerMapDto>(past);
            }
            var model = DbContext.Towns
                .Where(cell => cell.IdTown == townId)
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.MapCellItems)
                        .ThenInclude(mapCellItem => mapCellItem.IdItemNavigation)
                        .AsSplitQuery()
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.IdLastUpdateInfoNavigation)
                        .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                        .AsSplitQuery()
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.IdScoutEstimationLastUpdateInfoNavigation)
                        .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                        .AsSplitQuery()
                .Include(town => town.TownCitizens)
                    .ThenInclude(townCitizen => townCitizen.IdUserNavigation)
                    .AsSplitQuery()
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.MapCellDigs)
                    .AsSplitQuery()
                .AsNoTracking()
                .FirstOrDefault();
            var dto = Mapper.Map<MyHordesOptimizerMapDto>(model);
            if (model is not null)
            {
                dto.SoulZones = SoulZoneService.Read(DbContext, townId);
            }
            return dto;
        }

        public IEnumerable<MyHordesOptimizerMapDigDto>? GetMapDigs(int townId, int? versionId = null)
        {
            townId = DbContext.ResolveTownId(townId);
            if (versionId.HasValue)
            {
                var past = MapHistoryReader.TownAt(DbContext, townId, versionId.Value);
                return past is null ? null : Mapper.Map<List<MyHordesOptimizerMapDigDto>>(past);
            }
            var model = DbContext.Towns
                .Where(town => town.IdTown == townId)
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.MapCellDigs)
                        .ThenInclude(digs => digs.IdUserNavigation)
                        .AsSplitQuery()
                .Include(town => town.MapCells)
                    .ThenInclude(mapCell => mapCell.MapCellDigs)
                        .ThenInclude(digs => digs.IdLastUpdateInfoNavigation)
                            .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                            .AsSplitQuery()
                .AsNoTracking()
                .FirstOrDefault();
            // Ville inconnue : aucune fouille (comme GetMap, qui la sert vide), et non une erreur 500.
            if (model is null)
            {
                return new List<MyHordesOptimizerMapDigDto>();
            }
            var dtos = Mapper.Map<List<MyHordesOptimizerMapDigDto>>(model);
            return dtos;
        }

        public List<MyHordesOptimizerMapDigDto> CreateOrUpdateMapDigs(int townId, int userId, List<MyHordesOptimizerMapDigDto> requests)
        {
            // Verrou tenu avant le check-then-act Any()/AddRange-UpdateRange plus bas (même risque
            // que dans TownService.AddCitizenDailyAction). Clé = mapId brut, jamais le townId résolu.
            using var townLock = TownSyncLock.AcquireTownBlocking(-townId);
            var mapId = townId;
            townId = DbContext.ResolveTownId(townId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            using var transaction = DbContext.Database.BeginTransaction();
            var newLastUpdate = DbContext.LastUpdateInfos.Update(Mapper.Map<LastUpdateInfo>(UserInfoProvider.GenerateLastUpdateInfo(), opt => opt.SetDbContext(DbContext)));
            DbContext.SaveChanges();
            var models = Mapper.Map<List<MapCellDig>>(requests, opt =>
            {
                opt.SetLastUpdateInfoId(newLastUpdate.Entity.IdLastUpdateInfo);
                opt.SetDbContext(DbContext);
                opt.SetTownId(townId);
            });
            // Selon le profil de mapping retenu, la case vient des coordonnées (dans cette ville) ou du
            // CellId envoyé par le client : on vérifie qu'aucune n'appartient à une autre ville.
            var cellIds = models.Select(model => model.IdCell).Distinct().ToList();
            if (DbContext.MapCells.Any(cell => cellIds.Contains(cell.IdCell) && cell.IdTown != townId))
            {
                throw new MhoForbiddenException($"Une des cases [{string.Join(", ", cellIds)}] n'appartient pas à la ville {townId}.");
            }
            var toAdd = new List<MapCellDig>();
            var toUpdate = new List<MapCellDig>();
            // Écart de fouilles réussies par case : les fouilles restantes en sont nettes (voir
            // MapCellDigsExtensions), toute correction doit donc s'y reporter.
            var successDeltaByCell = new Dictionary<int, int>();
            // Fouilles déjà enregistrées, en une requête (sur-ensemble filtré par clé ensuite). Lecture non
            // suivie : l'entité mise à jour est `model`, une autre instance de même clé.
            var userIds = models.Select(model => model.IdUser).Distinct().ToList();
            var days = models.Select(model => model.Day).Distinct().ToList();
            var previousSuccessByKey = DbContext.MapCellDigs.AsNoTracking()
                .Where(x => cellIds.Contains(x.IdCell) && userIds.Contains(x.IdUser) && days.Contains(x.Day))
                .Select(x => new { x.IdCell, x.IdUser, x.Day, NbSucces = x.NbSucces ?? 0 })
                .ToList()
                .ToDictionary(x => (x.IdCell, x.IdUser, x.Day), x => x.NbSucces);
            foreach (var model in models)
            {
                int? previousSuccess = previousSuccessByKey.TryGetValue((model.IdCell, model.IdUser, model.Day), out var success) ? success : null;
                if (previousSuccess.HasValue)
                {
                    toUpdate.Add(model);
                }
                else
                {
                    toAdd.Add(model);
                }
                int delta = (model.NbSucces ?? 0) - (previousSuccess ?? 0);
                successDeltaByCell[model.IdCell] = successDeltaByCell.GetValueOrDefault(model.IdCell) + delta;
            }
            DbContext.AddRange(toAdd);
            DbContext.UpdateRange(toUpdate);
            ApplySuccessDeltas(successDeltaByCell);
            DbContext.SaveChanges();
            transaction.Commit();

            var dtos = Mapper.Map<List<MyHordesOptimizerMapDigDto>>(models);
            return dtos;
        }

        public void DeleteMapDigs(int idCell, int diggerId, int day)
        {
            var cellTown = DbContext.MapCells
                .Where(cell => cell.IdCell == idCell)
                .Select(cell => new { cell.IdTown, MapId = cell.IdTownNavigation != null ? cell.IdTownNavigation.MapId : null })
                .SingleOrDefault();
            if (cellTown?.IdTown is null)
            {
                throw new MhoForbiddenException($"La case {idCell} n'est rattachée à aucune ville.");
            }
            TownAccessService.EnsureCanWriteTown(cellTown.IdTown.Value, cellTown.MapId);
            // Même clé (-mapId) que les autres écrivains de carte.
            using var townLock = TownSyncLock.AcquireTownBlocking(-(cellTown.MapId ?? cellTown.IdTown.Value));
            var models = DbContext.MapCellDigs.Where(x => x.IdCell == idCell && x.IdUser == diggerId && x.Day == day)
                .ToList();
            DbContext.RemoveRange(models);
            // Les fouilles réussies supprimées sont rendues à la case (sauf si elle a été vue épuisée).
            ApplySuccessDeltas(new Dictionary<int, int> { [idCell] = -models.Sum(model => model.NbSucces ?? 0) });
            DbContext.SaveChanges();
        }

        private void ApplySuccessDeltas(IReadOnlyDictionary<int, int> successDeltaByCell)
        {
            var cellIds = successDeltaByCell.Where(entry => entry.Value != 0).Select(entry => entry.Key).ToList();
            if (cellIds.Count == 0)
            {
                return;
            }
            foreach (var cell in DbContext.MapCells.Where(cell => cellIds.Contains(cell.IdCell)).ToList())
            {
                cell.ApplySuccessfulDigsDelta(successDeltaByCell[cell.IdCell]);
            }
        }

        public List<TownGazetteDayDto> GetGazette(int townId)
        {
            townId = DbContext.ResolveTownId(townId);
            var town = DbContext.Towns.Where(x => x.IdTown == townId).Select(x => new { x.Day, x.IsFinished }).FirstOrDefault();
            if (town is null)
            {
                return new List<TownGazetteDayDto>();
            }
            var temporaryUids = DbContext.Buildings.AsNoTracking().Where(x => x.Temporary).Select(x => x.Uid).ToHashSet();
            var captures = DbContext.TownGazettes.AsNoTracking().Where(x => x.IdTown == townId).OrderBy(x => x.Day).ToList()
                .Select(x => new GazetteCaptureRow(x.Day, x.Attack, x.Defense, x.WaterLost,
                    ParseBuildingLevels(townId, x), ParseBuiltUids(townId, x, temporaryUids)))
                .ToList();
            var regens = DbContext.MapCellDigUpdates.AsNoTracking().Where(x => x.IdTown == townId).ToList();
            var deaths = DbContext.TownCadavers.AsNoTracking()
                .Where(x => x.IdTown == townId && x.SurvivalDay != null)
                .Select(x => new
                {
                    x.IdUser,
                    NameInTown = DbContext.TownCitizens.Where(c => c.IdTown == x.IdTown && c.IdUser == x.IdUser).Select(c => c.NameInTown).FirstOrDefault(),
                    UserName = x.IdUserNavigation.Name,
                    SurvivalDay = x.SurvivalDay!.Value,
                    x.CauseOfDeath,
                    x.CauseOfDeathNavigation
                }).ToList()
                .Select(x => new GazetteDeathRow(x.IdUser, x.NameInTown ?? x.UserName ?? "", x.SurvivalDay, x.CauseOfDeath,
                    x.CauseOfDeathNavigation is null ? null : Mapper.Map<CauseOfDeathDto>(x.CauseOfDeathNavigation)))
                .ToList();
            return GazetteTimeline.Build(town.Day, captures, regens, deaths, town.IsFinished);
        }

        /// <summary>Chantiers construits d'une capture, temporaires exclus ; null si non enregistrés ou illisibles.</summary>
        private IReadOnlyList<string>? ParseBuiltUids(int townId, TownGazette capture, IReadOnlySet<string> temporaryUids)
        {
            if (capture.BuiltBuildingUids is null)
            {
                return null;
            }
            try
            {
                return JsonSerializer.Deserialize<List<string>>(capture.BuiltBuildingUids)?.Where(uid => !temporaryUids.Contains(uid)).ToList();
            }
            catch (JsonException ex)
            {
                Logger.LogWarning(ex, "BuiltBuildingUids illisible pour la gazette de la ville {TownId}, jour {Day}", townId, capture.Day);
                return null;
            }
        }

        /// <summary>Niveaux de bâtiments d'une capture ; JSON absent ou illisible : dictionnaire vide et avertissement.</summary>
        private IReadOnlyDictionary<string, int> ParseBuildingLevels(int townId, TownGazette capture)
        {
            try
            {
                return JsonSerializer.Deserialize<Dictionary<string, int>>(capture.BuildingLevels) ?? new Dictionary<string, int>();
            }
            catch (Exception ex) when (ex is JsonException or ArgumentNullException)
            {
                Logger.LogWarning(ex, "BuildingLevels illisible pour la gazette de la ville {TownId}, jour {Day}", townId, capture.Day);
                return new Dictionary<string, int>();
            }
        }
    }
}
