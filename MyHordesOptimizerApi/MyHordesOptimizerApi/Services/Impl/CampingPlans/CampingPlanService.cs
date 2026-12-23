using AutoMapper;
using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Bank;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Towns;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>
    /// Règles : lecture et écriture réservées aux citoyens de la ville, vivants ou morts
    /// (<see cref="ITownAccessService"/>) ; un non-citoyen ne reçoit rien. Écriture refusée si la ville est terminée ou le jour passé.
    /// Les nuits passées sont celles de la simulation retenue ce jour-là, pour toutes les simulations.
    /// </summary>
    public class CampingPlanService : ICampingPlanService
    {
        private const string LighthouseUid = "small_lighthouse_#00";
        private const string CampBonusProperty = "camp_bonus";
        /// <summary>Tenue de camouflage portée, la seule qui protège au camping.</summary>
        private const string ScoutVestUid = "vest_on_#00";
        private const string InhabitantJobUid = "basic";
        /// <summary>Id du « bâtiment non déterré » créé par MHO.</summary>
        private const int BuriedRuinId = -1;
        /// <summary>Objets portant l'action <c>improve</c> dans MyHordes (<c>ActionDataService</c>).</summary>
        private static readonly string[] DefenseObjectUids =
        {
            "door_#00", "plate_#00", "trestle_#00", "bed_#00", "wood_plate_#00", "out_def_#00", "table_#00"
        };

        protected MhoContext DbContext { get; init; }
        protected IUserInfoProvider UserInfoProvider { get; init; }
        protected ITownAccessService TownAccessService { get; init; }
        protected TownSyncLock TownSyncLock { get; init; }
        protected IMapper Mapper { get; init; }
        private readonly CampingNightCalculator _calculator;
        private readonly CampingSuggestionCalculator _suggestionCalculator;

        public CampingPlanService(MhoContext dbContext, IUserInfoProvider userInfoProvider, ITownAccessService townAccessService, TownSyncLock townSyncLock, IMapper mapper,
            ICampingService campingService, IMyHordesCodeRepository codeRepository)
        {
            DbContext = dbContext;
            UserInfoProvider = userInfoProvider;
            TownAccessService = townAccessService;
            TownSyncLock = townSyncLock;
            Mapper = mapper;
            _calculator = new CampingNightCalculator(campingService, codeRepository);
            _suggestionCalculator = new CampingSuggestionCalculator(_calculator, codeRepository);
        }

        private sealed record TownInfo(int IdTown, bool IsFinished, int Day, int? TownTypeId, bool IsDevasted);

        /// <summary>Tout ce que lit le calcul d'une nuit ; les stocks n'ont pas encore leur part prévue.</summary>
        private sealed record NightData(int Version, IReadOnlyDictionary<int, CampingPlanContentDto> PlansByDay, CampingTownState Town, CampingStockDto CampItems, CampingStockDto DefenseObjects);

        public async Task<CampingPlansDto> GetPlansAsync(int mapId)
        {
            var town = await LoadTownAsync(mapId);
            if (town is null || !await TownAccessService.CanWriteTownAsync(town.IdTown, mapId))
            {
                return new CampingPlansDto();
            }
            var simulations = await DbContext.TownCampingSimulations.AsNoTracking()
                .Where(simulation => simulation.IdTown == town.IdTown).OrderBy(simulation => simulation.IdTownCampingSimulation).ToListAsync();
            var plans = await PlansQuery()
                .Where(plan => plan.IdTown == town.IdTown && (plan.Day >= town.Day || plan.IsEffective))
                .OrderBy(plan => plan.Day).ThenBy(plan => plan.IdTownCampingPlan).ToListAsync();
            return new CampingPlansDto
            {
                Access = new CampingPlanAccessDto { IsCitizen = true, CanEdit = !town.IsFinished },
                TownDay = town.Day,
                Simulations = simulations.Select(ToDto).ToList(),
                Plans = plans.Select(ToDto).ToList()
            };
        }

        public async Task<CampingSimulationDto> CreateSimulationAsync(int mapId, CampingSimulationRequestDto request)
        {
            var name = CampingPlanEditor.NormalizeSimulationName(request.Name);
            return await ChangeSimulationsAsync(mapId, async (town, lastUpdate) =>
            {
                var isRetained = !await DbContext.TownCampingSimulations.AnyAsync(row => row.IdTown == town.IdTown && row.IsRetained);
                var simulation = NewSimulation(town, name, isRetained, lastUpdate);
                await DbContext.SaveChangesAsync();
                return simulation;
            });
        }

        public async Task<CampingSimulationDto> RenameSimulationAsync(int mapId, int simulationId, CampingSimulationRequestDto request)
        {
            var name = CampingPlanEditor.NormalizeSimulationName(request.Name);
            return await ChangeSimulationsAsync(mapId, async (town, lastUpdate) =>
            {
                var simulation = await FindSimulationAsync(town, simulationId);
                simulation.Name = name;
                simulation.IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo;
                await DbContext.SaveChangesAsync();
                return simulation;
            });
        }

        public async Task<CampingSimulationDto> DuplicateSimulationAsync(int mapId, int simulationId, CampingSimulationRequestDto request)
        {
            var name = CampingPlanEditor.NormalizeSimulationName(request.Name);
            return await ChangeSimulationsAsync(mapId, async (town, lastUpdate) =>
            {
                await FindSimulationAsync(town, simulationId);
                var nights = await DbContext.TownCampingPlans.AsNoTracking()
                    .Where(row => row.IdTownCampingSimulation == simulationId && row.Day >= town.Day)
                    .Select(row => new { row.Day, row.Content }).ToListAsync();
                var copy = NewSimulation(town, name, false, lastUpdate);
                await DbContext.SaveChangesAsync();
                DbContext.TownCampingPlans.AddRange(nights.Select(night => NewPlan(copy, night.Day, night.Content, lastUpdate)));
                await DbContext.SaveChangesAsync();
                return copy;
            });
        }

        public Task<CampingSimulationDto> RetainSimulationAsync(int mapId, int simulationId)
        {
            return ChangeSimulationsAsync(mapId, async (town, lastUpdate) =>
            {
                var retained = await FindSimulationAsync(town, simulationId);
                var changed = await DbContext.TownCampingSimulations
                    .Where(row => row.IdTown == town.IdTown && row.IsRetained != (row.IdTownCampingSimulation == simulationId)).ToListAsync();
                foreach (var simulation in changed)
                {
                    simulation.IsRetained = simulation == retained;
                    simulation.IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo;
                }
                await DbContext.SaveChangesAsync();
                await DbContext.TownCampingPlans.Where(row => row.IdTown == town.IdTown && row.Day >= town.Day)
                    .ExecuteUpdateAsync(set => set.SetProperty(row => row.IsEffective, row => row.IdTownCampingSimulation == simulationId));
                return retained;
            });
        }

        public async Task DeleteSimulationAsync(int mapId, int simulationId)
        {
            await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditTownAsync(town, mapId);
            var simulation = await FindSimulationAsync(town, simulationId);
            if (simulation.IsRetained)
            {
                throw new MhoTechnicalException(PlayerMessages.ChosenScenarioNotDeletable);
            }
            await using var transaction = await DbContext.Database.BeginTransactionAsync();
            var plans = DbContext.TownCampingPlans.Where(row => row.IdTownCampingSimulation == simulationId);
            await plans.Where(row => row.IsEffective && row.Day < town.Day)
                .ExecuteUpdateAsync(set => set.SetProperty(row => row.IdTownCampingSimulation, (int?)null));
            await plans.ExecuteDeleteAsync();
            DbContext.TownCampingSimulations.Remove(simulation);
            await DbContext.SaveChangesAsync();
            await transaction.CommitAsync();
        }

        /// <summary>Modifie les simulations d'une ville sous son verrou, dans une transaction.</summary>
        private async Task<CampingSimulationDto> ChangeSimulationsAsync(int mapId, Func<TownInfo, LastUpdateInfo, Task<TownCampingSimulation>> change)
        {
            await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditTownAsync(town, mapId);
            await using var transaction = await DbContext.Database.BeginTransactionAsync();
            var simulation = await change(town, await NewLastUpdateAsync());
            await transaction.CommitAsync();
            return ToDto(simulation);
        }

        private TownCampingSimulation NewSimulation(TownInfo town, string name, bool isRetained, LastUpdateInfo lastUpdate)
        {
            return DbContext.TownCampingSimulations.Add(new TownCampingSimulation
            {
                IdTown = town.IdTown, Name = name, IsRetained = isRetained, IdAuthor = UserInfoProvider.UserId, IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo
            }).Entity;
        }

        private TownCampingPlan NewPlan(TownCampingSimulation simulation, int day, string content, LastUpdateInfo lastUpdate) => new()
        {
            IdTown = simulation.IdTown, IdTownCampingSimulation = simulation.IdTownCampingSimulation, Day = day, IsEffective = simulation.IsRetained,
            Content = content, IdAuthor = UserInfoProvider.UserId, IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo
        };

        private async Task<TownCampingSimulation> FindSimulationAsync(TownInfo town, int simulationId)
        {
            return await DbContext.TownCampingSimulations.SingleOrDefaultAsync(row => row.IdTownCampingSimulation == simulationId && row.IdTown == town.IdTown)
                ?? throw new MhoNotFoundException($"Le scénario {simulationId} n'existe plus.");
        }

        public async Task<CampingNightDto> GetNightAsync(int mapId, int simulationId, int day)
        {
            var town = await LoadTownOrThrowAsync(mapId);
            await TownAccessService.EnsureCanWriteTownAsync(town.IdTown, mapId);
            return await CalculateNightAsync(town, simulationId, day);
        }

        public async Task<CampingSuggestionDto> SuggestAsync(int mapId, int simulationId, int day, CampingSuggestionRequestDto request)
        {
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditAsync(town, mapId, day);
            var data = await LoadNightDataAsync(town, simulationId, day);
            CampingPlanEditor.CheckSuggestion(data.PlansByDay[day], request);
            var suggestion = _suggestionCalculator.Suggest(day, data.PlansByDay, data.Town, request);
            suggestion.Version = data.Version;
            SetStocks(suggestion.Night, data);
            return suggestion;
        }

        public Task<CampingDayDto> SaveEquipmentAsync(int mapId, int simulationId, int day, CampingEquipmentRequestDto request)
        {
            return EditAsync(mapId, simulationId, day, (content, _) =>
            {
                CampingPlanEditor.ApplyEquipment(content, request.Spots);
                return Task.CompletedTask;
            }, request.Version);
        }

        public async Task<CampingDayDto> CreatePlanAsync(int mapId, int simulationId, int day, int? sourceDay)
        {
            await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditAsync(town, mapId, day);
            var simulation = await FindSimulationAsync(town, simulationId);
            if (await DbContext.TownCampingPlans.AnyAsync(row => row.IdTownCampingSimulation == simulationId && row.Day == day))
            {
                throw new MhoConflictException($"Le jour {day} a déjà son plan de camping.", PlayerMessages.DayAlreadyPlanned(day));
            }

            var content = new CampingPlanContentDto();
            if (sourceDay is int source)
            {
                var sourceContent = await NightsOf(town, simulationId).Where(row => row.Day == source).Select(row => row.Content).SingleOrDefaultAsync()
                    ?? throw new MhoNotFoundException($"Le jour {source} n'a pas de plan de camping.", PlayerMessages.DayNotPlanned(source));
                var living = (await DbContext.TownCitizens.AsNoTracking()
                    .Where(row => row.IdTown == town.IdTown && row.Dead != true).Select(row => row.IdUser).ToListAsync()).ToHashSet();
                content = CampingPlanEditor.CopyForNextNight(CampingPlanEditor.Deserialize(sourceContent), living.Contains);
            }

            await using var transaction = await DbContext.Database.BeginTransactionAsync();
            var lastUpdate = await NewLastUpdateAsync();
            DbContext.TownCampingPlans.Add(NewPlan(simulation, day, CampingPlanEditor.Serialize(content), lastUpdate));
            await DbContext.SaveChangesAsync();
            await transaction.CommitAsync();
            return await LoadDayAsync(town, simulationId, day);
        }

        public async Task DeletePlanAsync(int mapId, int simulationId, int day)
        {
            await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditAsync(town, mapId, day);
            await DbContext.TownCampingPlans.Where(row => row.IdTown == town.IdTown && row.IdTownCampingSimulation == simulationId && row.Day == day).ExecuteDeleteAsync();
        }

        public Task<CampingDayDto> SaveSettingsAsync(int mapId, int simulationId, int day, CampingSettingsRequestDto request)
        {
            return EditAsync(mapId, simulationId, day, (content, _) =>
            {
                CampingPlanEditor.ApplySettings(content, request);
                return Task.CompletedTask;
            });
        }

        public Task<CampingDayDto> SaveSpotAsync(int mapId, int simulationId, int day, CampingSpotRequestDto request)
        {
            return EditAsync(mapId, simulationId, day, async (content, town) =>
            {
                if (!await DbContext.MapCells.AnyAsync(cell => cell.IdTown == town.IdTown && cell.X == request.X && cell.Y == request.Y && cell.IsTown != true))
                {
                    throw new MhoTechnicalException($"On ne campe pas en [{request.X};{request.Y}] : case inconnue, ou ville.", PlayerMessages.CampingCellInvalid);
                }
                CampingPlanEditor.SaveSpot(content, request);
            });
        }

        public Task<CampingDayDto> DeleteSpotAsync(int mapId, int simulationId, int day, int spotId)
        {
            return EditAsync(mapId, simulationId, day, (content, _) =>
            {
                CampingPlanEditor.DeleteSpot(content, spotId);
                return Task.CompletedTask;
            });
        }

        public Task<CampingDayDto> SaveCamperAsync(int mapId, int simulationId, int day, int userId, CampingCamperRequestDto request)
        {
            return EditAsync(mapId, simulationId, day, async (content, town) =>
            {
                if (!await DbContext.TownCitizens.AnyAsync(citizen => citizen.IdTown == town.IdTown && citizen.IdUser == userId))
                {
                    throw new MhoTechnicalException($"Le joueur {userId} n'est pas citoyen de la ville {mapId}.");
                }
                CampingPlanEditor.SaveCamper(content, userId, request);
            });
        }

        public Task<CampingDayDto> DeleteCamperAsync(int mapId, int simulationId, int day, int userId)
        {
            return EditAsync(mapId, simulationId, day, (content, _) =>
            {
                CampingPlanEditor.DeleteCamper(content, userId);
                return Task.CompletedTask;
            });
        }

        public Task<CampingDayDto> SaveOrderAsync(int mapId, int simulationId, int day, int spotId, CampingOrderRequestDto request)
        {
            return EditAsync(mapId, simulationId, day, (content, _) =>
            {
                CampingPlanEditor.SaveOrder(content, spotId, request.UserIds);
                return Task.CompletedTask;
            });
        }

        /// <summary>
        /// Relit le plan du jour, lui applique <paramref name="edit"/> et l'enregistre, le tout sous le verrou de la ville. Refusé si le
        /// plan n'est plus à la version <paramref name="expectedVersion"/>.
        /// </summary>
        private async Task<CampingDayDto> EditAsync(int mapId, int simulationId, int day, Func<CampingPlanContentDto, TownInfo, Task> edit, int? expectedVersion = null)
        {
            await using var townLock = await TownSyncLock.AcquireTownAsync(-mapId);
            var town = await LoadTownOrThrowAsync(mapId);
            await EnsureCanEditAsync(town, mapId, day);
            var plan = await DbContext.TownCampingPlans.SingleOrDefaultAsync(row => row.IdTown == town.IdTown && row.IdTownCampingSimulation == simulationId && row.Day == day)
                ?? throw new MhoNotFoundException($"Le jour {day} n'a pas de plan de camping.", PlayerMessages.DayNotPlanned(day));
            if (expectedVersion is int version && version != plan.Version)
            {
                throw new MhoConflictException($"Le plan de camping du jour {day} a été modifié entre-temps.");
            }
            var content = CampingPlanEditor.Deserialize(plan.Content);
            await edit(content, town);

            await using var transaction = await DbContext.Database.BeginTransactionAsync();
            var lastUpdate = await NewLastUpdateAsync();
            plan.Content = CampingPlanEditor.Serialize(content);
            plan.Version++;
            plan.IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo;
            try
            {
                await DbContext.SaveChangesAsync();
            }
            catch (DbUpdateConcurrencyException)
            {
                // Autre instance de l'API : le verrou par ville n'est que local au processus.
                throw new MhoConflictException($"Le plan de camping du jour {day} a été modifié entre-temps.");
            }
            await transaction.CommitAsync();
            return await LoadDayAsync(town, simulationId, day);
        }

        private async Task<CampingDayDto> LoadDayAsync(TownInfo town, int simulationId, int day)
        {
            var plan = await PlansQuery().SingleAsync(row => row.IdTownCampingSimulation == simulationId && row.Day == day);
            return new CampingDayDto { Plan = ToDto(plan), Night = await CalculateNightAsync(town, simulationId, day) };
        }

        private async Task<CampingNightDto> CalculateNightAsync(TownInfo town, int simulationId, int day)
        {
            var data = await LoadNightDataAsync(town, simulationId, day);
            var night = _calculator.Calculate(day, data.PlansByDay, data.Town);
            SetStocks(night, data);
            return night;
        }

        private static void SetStocks(CampingNightDto night, NightData data)
        {
            data.CampItems.Planned = night.CampItems.Planned;
            data.DefenseObjects.Planned = night.DefenseObjects.Planned;
            (night.CampItems, night.DefenseObjects) = (data.CampItems, data.DefenseObjects);
        }

        private async Task<NightData> LoadNightDataAsync(TownInfo town, int simulationId, int day)
        {
            var plans = await NightsOf(town, simulationId).Where(row => row.Day <= day)
                .Select(row => new { row.Day, row.Content, row.Version }).ToListAsync();
            var plansByDay = plans.ToDictionary(plan => plan.Day, plan => CampingPlanEditor.Deserialize(plan.Content));
            if (!plansByDay.TryGetValue(day, out var content))
            {
                throw new MhoNotFoundException($"Le jour {day} n'a pas de plan de camping.", PlayerMessages.DayNotPlanned(day));
            }

            var campItemIds = await DbContext.Items.AsNoTracking().Where(item => item.PropertyNames.Any(property => property.Name == CampBonusProperty)).Select(item => item.IdItem).ToListAsync();
            var defenseItemIds = await DbContext.Items.AsNoTracking().Where(item => DefenseObjectUids.Contains(item.Uid)).Select(item => item.IdItem).ToListAsync();
            var vestItemIds = await DbContext.Items.AsNoTracking().Where(item => item.Uid == ScoutVestUid).Select(item => item.IdItem).ToListAsync();
            var watchedItemIds = campItemIds.Concat(defenseItemIds).Concat(vestItemIds).ToList();

            var citizens = await DbContext.TownCitizens.AsNoTracking().Where(row => row.IdTown == town.IdTown)
                .Select(row => new { row.IdUser, row.JobUid, IsDead = row.Dead == true, row.CampingCount, row.HeroSkillLevelR, row.IdBag, row.IdChest }).ToListAsync();
            var bagIds = citizens.Where(row => row.IdBag.HasValue).Select(row => row.IdBag!.Value).ToList();
            var bagItems = (await DbContext.BagItems.AsNoTracking()
                    .Where(row => bagIds.Contains(row.IdBag) && row.IsBroken != true && watchedItemIds.Contains(row.IdItem))
                    .Select(row => new { row.IdBag, row.IdItem, Count = row.Count ?? 0 }).ToListAsync())
                .ToLookup(row => row.IdBag, row => (row.IdItem, row.Count));

            var state = new CampingTownState(
                (TownType)(town.TownTypeId ?? (int)TownType.RE), town.Day, await ReadDevastationAsync(town, day),
                await DbContext.TownBuildings.AsNoTracking().Where(row => row.IdTown == town.IdTown && row.IsBuilt)
                    .Join(DbContext.Buildings, row => row.IdBuilding, building => building.IdBuilding, (row, building) => building.Uid)
                    .AnyAsync(uid => uid == LighthouseUid),
                await LoadCellsAsync(town.IdTown, content),
                citizens.ToDictionary(row => row.IdUser, row => new CampingCitizenState(
                    row.JobUid, row.IsDead, row.CampingCount ?? 0,
                    row.JobUid == InhabitantJobUid ? 0 : row.HeroSkillLevelR,
                    row.IdBag is int bagId ? CountItems(bagItems[bagId], campItemIds) : 0,
                    row.IdBag is int vestBagId && CountItems(bagItems[vestBagId], vestItemIds) > 0)));

            var livingBags = citizens.Where(row => !row.IsDead && row.IdBag.HasValue).SelectMany(row => bagItems[row.IdBag!.Value]).ToList();
            var chestIds = citizens.Where(row => !row.IsDead && row.IdChest.HasValue).Select(row => row.IdChest!.Value).ToList();
            var chestItems = await DbContext.ChestItems.AsNoTracking()
                .Where(row => chestIds.Contains(row.IdChest) && row.IsBroken != true && watchedItemIds.Contains(row.IdItem))
                .Select(row => new { row.IdItem, Count = row.Count ?? 0 }).ToListAsync();
            var latestBankId = TownBankHistory.LatestSnapshotId(DbContext, town.IdTown);
            var bankItems = await DbContext.TownBankItems.AsNoTracking()
                .Where(row => row.IdTown == town.IdTown && row.IdLastUpdateInfo == latestBankId && row.IsBroken != true && watchedItemIds.Contains(row.IdItem))
                .Select(row => new { row.IdItem, Count = row.Count ?? 0 }).ToListAsync();
            var mapItems = await DbContext.MapCellItems.AsNoTracking()
                .Where(row => row.IdCellNavigation.IdTown == town.IdTown && row.IdCellNavigation.IsTown != true && row.IsBroken != true && watchedItemIds.Contains(row.IdItem))
                .Select(row => new { row.IdItem, Count = row.Count ?? 0 }).ToListAsync();
            CampingStockDto StockOf(List<int> itemIds) => new()
            {
                Bags = CountItems(livingBags, itemIds),
                Chests = CountItems(chestItems.Select(row => (row.IdItem, row.Count)), itemIds),
                Bank = CountItems(bankItems.Select(row => (row.IdItem, row.Count)), itemIds),
                Map = CountItems(mapItems.Select(row => (row.IdItem, row.Count)), itemIds)
            };
            return new NightData(plans.Single(plan => plan.Day == day).Version, plansByDay, state, StockOf(campItemIds), StockOf(defenseItemIds));
        }

        private static int CountItems(IEnumerable<(int IdItem, int Count)> rows, List<int> itemIds)
        {
            return rows.Where(row => itemIds.Contains(row.IdItem)).Sum(row => row.Count);
        }

        /// <summary>Dévastation réelle ce jour-là ; null = inconnue, ou encore à prévoir.</summary>
        private async Task<bool?> ReadDevastationAsync(TownInfo town, int day)
        {
            if (day >= town.Day)
            {
                return town.IsDevasted ? true : null;
            }
            var states = await DbContext.TownDayStates.AsNoTracking().Where(state => state.IdTown == town.IdTown).ToListAsync();
            states.Add(new TownDayState { IdTown = town.IdTown, Day = town.Day, IsDevasted = town.IsDevasted });
            return TownStateHistory.WasDevasted(states, day);
        }

        /// <summary>Cases des lieux du plan.</summary>
        private async Task<Dictionary<(int X, int Y), CampingCellState>> LoadCellsAsync(int idTown, CampingPlanContentDto content)
        {
            var positions = content.Spots.Select(spot => (spot.X, spot.Y)).ToHashSet();
            var columns = positions.Select(position => position.X).Distinct().ToList();
            var cells = await DbContext.MapCells.AsNoTracking()
                .Where(cell => cell.IdTown == idTown && columns.Contains(cell.X))
                .Select(cell => new { cell.X, cell.Y, cell.NbKm, cell.NbZombie, cell.IdRuin, cell.NbRuinDig, cell.CampImprovementLevel, cell.CampImprovementDay })
                .ToListAsync();
            cells.RemoveAll(cell => !positions.Contains((cell.X, cell.Y)));
            var ruinIds = cells.Where(cell => cell.IdRuin.HasValue).Select(cell => cell.IdRuin!.Value).Distinct().ToList();
            var ruins = await DbContext.Ruins.AsNoTracking().Where(ruin => ruinIds.Contains(ruin.IdRuin))
                .Select(ruin => new { ruin.IdRuin, ruin.Camping, ruin.Capacity }).ToDictionaryAsync(ruin => ruin.IdRuin);
            return cells.ToDictionary(cell => (cell.X, cell.Y), cell =>
            {
                CampingBuildingState? building = null;
                if (cell.IdRuin == BuriedRuinId)
                {
                    // Tas inconnus : compté comme un bâtiment où personne ne tient encore, le cas le moins favorable.
                    building = new CampingBuildingState(0, -1, Math.Max(1, cell.NbRuinDig ?? 0));
                }
                else if (cell.IdRuin is int ruinId && ruins.TryGetValue(ruinId, out var ruin))
                {
                    building = new CampingBuildingState(ruin.Camping ?? 0, ruin.Capacity ?? -1, 0);
                }
                return new CampingCellState(cell.NbKm ?? 0, Math.Max(0, cell.NbZombie ?? 0), building, cell.CampImprovementLevel, cell.CampImprovementDay);
            });
        }

        /// <summary>Nuits qui comptent pour une simulation : les siennes à partir du jour courant, et avant, celles retenues.</summary>
        private IQueryable<TownCampingPlan> NightsOf(TownInfo town, int simulationId)
        {
            return DbContext.TownCampingPlans.AsNoTracking()
                .Where(row => row.IdTown == town.IdTown && (row.Day < town.Day ? row.IsEffective : row.IdTownCampingSimulation == simulationId));
        }

        private IQueryable<TownCampingPlan> PlansQuery()
        {
            return DbContext.TownCampingPlans.AsNoTracking()
                .Include(plan => plan.IdLastUpdateInfoNavigation)
                    .ThenInclude(lastUpdateInfo => lastUpdateInfo!.IdUserNavigation);
        }

        private CampingPlanDto ToDto(TownCampingPlan plan) => new()
        {
            Id = plan.IdTownCampingPlan,
            SimulationId = plan.IdTownCampingSimulation,
            Day = plan.Day,
            Version = plan.Version,
            Content = CampingPlanEditor.Deserialize(plan.Content),
            LastUpdateInfo = plan.IdLastUpdateInfoNavigation is null ? null : Mapper.Map<LastUpdateInfoDto>(plan.IdLastUpdateInfoNavigation)
        };

        private static CampingSimulationDto ToDto(TownCampingSimulation simulation) => new()
        {
            Id = simulation.IdTownCampingSimulation, Name = simulation.Name, IsRetained = simulation.IsRetained
        };

        private async Task<TownInfo?> LoadTownAsync(int mapId)
        {
            var idTown = await DbContext.ResolveTownIdAsync(mapId);
            return await DbContext.Towns.AsNoTracking()
                .Where(town => town.IdTown == idTown)
                .Select(town => new TownInfo(town.IdTown, town.IsFinished, town.Day, town.TownTypeId, town.IsDevasted))
                .SingleOrDefaultAsync();
        }

        private async Task<TownInfo> LoadTownOrThrowAsync(int mapId)
        {
            return await LoadTownAsync(mapId) ?? throw new MhoTechnicalException($"Ville {mapId} inconnue.");
        }

        private async Task EnsureCanEditTownAsync(TownInfo town, int mapId)
        {
            await TownAccessService.EnsureCanWriteTownAsync(town.IdTown, mapId);
            if (town.IsFinished)
            {
                throw new MhoForbiddenException($"La ville {mapId} est terminée : ses plans ne sont plus modifiables.", PlayerMessages.TownFinished);
            }
        }

        private async Task EnsureCanEditAsync(TownInfo town, int mapId, int day)
        {
            await EnsureCanEditTownAsync(town, mapId);
            if (day < town.Day)
            {
                throw new MhoTechnicalException($"Un jour passé ne se modifie plus : la nuit du jour {day} est figée.", PlayerMessages.PastDay);
            }
        }

        private async Task<LastUpdateInfo> NewLastUpdateAsync()
        {
            LastUpdateInfoDto dto = UserInfoProvider.GenerateLastUpdateInfo();
            var entity = DbContext.LastUpdateInfos.Update(Mapper.Map<LastUpdateInfo>(dto, opt => opt.SetDbContext(DbContext))).Entity;
            await DbContext.SaveChangesAsync();
            return entity;
        }
    }
}
