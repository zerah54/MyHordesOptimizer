using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Towns;
using MyHordesOptimizerApi.Services.Interfaces;
using System.Linq;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Ghouls
{
    /// <inheritdoc cref="IGhoulService"/>
    public class GhoulService : IGhoulService
    {
        protected MhoContext DbContext { get; init; }
        protected ITownAccessService TownAccessService { get; init; }

        public GhoulService(MhoContext dbContext, ITownAccessService townAccessService)
        {
            DbContext = dbContext;
            TownAccessService = townAccessService;
        }

        public async Task<GhoulTrackingDto> GetTrackingAsync(int mapId)
        {
            return await ReadAsync(await ResolveAccessibleTownAsync(mapId));
        }

        public async Task<GhoulTrackingDto> SaveSettingsAsync(int mapId, GhoulSettingsDto settings)
        {
            GhoulRequestValidator.ValidateSettings(settings);
            var idTown = await ResolveAccessibleTownAsync(mapId);
            var row = await DbContext.TownGhoulSettings.SingleOrDefaultAsync(setting => setting.IdTown == idTown);
            // Une prévision déjà enregistrée est acceptée telle quelle : l'état réel a pu être connu depuis.
            if (settings.ChaosDay is int chaosDay && chaosDay != row?.ChaosDay && (await ReadStateAsync(idTown)).IsKnown(chaosDay))
            {
                throw new MhoBadRequestException(PlayerMessages.TownStateKnown(chaosDay));
            }
            if (row is null)
            {
                row = new TownGhoulSetting { IdTown = idTown };
                DbContext.TownGhoulSettings.Add(row);
            }
            row.ChaosDay = settings.ChaosDay;
            await DbContext.SaveChangesAsync();
            return await ReadAsync(idTown);
        }

        public async Task<GhoulTrackingDto> SaveGhoulAsync(int mapId, int userId, GhoulRequestDto request)
        {
            GhoulRequestValidator.ValidateGhoul(request);
            var idTown = await ResolveAccessibleTownAsync(mapId);
            var row = await DbContext.TownGhouls.SingleOrDefaultAsync(ghoul => ghoul.IdTown == idTown && ghoul.IdUser == userId);
            if (row is null)
            {
                if (!await DbContext.TownCitizens.AnyAsync(citizen => citizen.IdTown == idTown && citizen.IdUser == userId))
                {
                    throw new MhoBadRequestException($"L'utilisateur {userId} n'est pas citoyen de la ville");
                }
                row = new TownGhoul { IdTown = idTown, IdUser = userId };
                DbContext.TownGhouls.Add(row);
            }
            row.StartDay = request.StartDay;
            row.EndDay = request.EndDay;
            await DbContext.SaveChangesAsync();
            return await ReadAsync(idTown);
        }

        public async Task<GhoulTrackingDto> DeleteGhoulAsync(int mapId, int userId)
        {
            var idTown = await ResolveAccessibleTownAsync(mapId);
            await using (var transaction = await DbContext.Database.BeginTransactionAsync())
            {
                await DbContext.TownGhoulMeals.Where(meal => meal.IdTown == idTown && meal.IdUser == userId).ExecuteDeleteAsync();
                await DbContext.TownGhouls.Where(ghoul => ghoul.IdTown == idTown && ghoul.IdUser == userId).ExecuteDeleteAsync();
                await transaction.CommitAsync();
            }
            return await ReadAsync(idTown);
        }

        public async Task<GhoulTrackingDto> SaveMealsAsync(int mapId, int userId, int day, GhoulMealsRequestDto request)
        {
            GhoulRequestValidator.ValidateDay(day);
            var keys = GhoulRequestValidator.ValidateMeals(request.Meals);
            var idTown = await ResolveAccessibleTownAsync(mapId);
            if (!await DbContext.TownGhouls.AnyAsync(ghoul => ghoul.IdTown == idTown && ghoul.IdUser == userId))
            {
                throw new MhoNotFoundException("Cette goule n'est plus dans le suivi");
            }
            var rows = await DbContext.TownGhoulMeals.Where(meal => meal.IdTown == idTown && meal.IdUser == userId && meal.Day == day).ToListAsync();
            DbContext.TownGhoulMeals.RemoveRange(rows.Where(row => !keys.Contains(row.MealKey)));
            DbContext.TownGhoulMeals.AddRange(keys.Except(rows.Select(row => row.MealKey))
                .Select(key => new TownGhoulMeal { IdTown = idTown, IdUser = userId, Day = day, MealKey = key }));
            await DbContext.SaveChangesAsync();
            return await ReadAsync(idTown);
        }

        /// <summary>Même contrôle en lecture qu'en écriture : le suivi révèle qui est goule.</summary>
        private async Task<int> ResolveAccessibleTownAsync(int mapId)
        {
            await TownAccessService.EnsureCanWriteMapAsync(mapId);
            return await DbContext.ResolveTownIdAsync(mapId);
        }

        private async Task<TownStateHistory> ReadStateAsync(int idTown)
        {
            return TownStateHistory.From(await DbContext.TownDayStates.AsNoTracking().Where(state => state.IdTown == idTown).ToListAsync());
        }

        private async Task<GhoulTrackingDto> ReadAsync(int idTown)
        {
            var state = await ReadStateAsync(idTown);
            var settings = await DbContext.TownGhoulSettings.AsNoTracking().SingleOrDefaultAsync(setting => setting.IdTown == idTown);
            var ghouls = await DbContext.TownGhouls.AsNoTracking().Where(ghoul => ghoul.IdTown == idTown)
                .OrderBy(ghoul => ghoul.StartDay).ThenBy(ghoul => ghoul.IdUser).ToListAsync();
            var meals = (await DbContext.TownGhoulMeals.AsNoTracking().Where(meal => meal.IdTown == idTown).ToListAsync())
                .ToLookup(meal => meal.IdUser);
            return new GhoulTrackingDto
            {
                Settings = new GhoulSettingsDto { ChaosDay = settings?.ChaosDay },
                TownState = new GhoulTownStateDto { LastNormalDay = state.LastNormalDay, ChaosDay = state.ChaosDay },
                Ghouls = ghouls.Select(ghoul => new GhoulDto
                {
                    UserId = ghoul.IdUser,
                    StartDay = ghoul.StartDay,
                    EndDay = ghoul.EndDay,
                    Days = meals[ghoul.IdUser].GroupBy(meal => meal.Day).OrderBy(day => day.Key)
                        .Select(day => new GhoulDayMealsDto { Day = day.Key, Meals = day.Select(meal => meal.MealKey).ToList() }).ToList()
                }).ToList()
            };
        }
    }
}
