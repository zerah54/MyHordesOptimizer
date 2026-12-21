using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi.Attributes;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models.Import;
using MyHordesOptimizerApi.Models.Logs;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Caching;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.Bank;
using MyHordesOptimizerApi.Services.Impl.Import;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.Import;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    public class AdminController : ControllerBase
    {
        private readonly AdminService _adminService;
        private readonly IUserInfoProvider _userInfoProvider;
        private readonly IMyHordesImportService _importService;
        private readonly ITownService _townService;
        private readonly ImportJobRunner _importJobRunner;
        private readonly IMemoryCache _cache;
        private readonly int[] _adminUserIds;

        public AdminController(
            AdminService adminService,
            IUserInfoProvider userInfoProvider,
            IMyHordesImportService importService,
            ITownService townService,
            ImportJobRunner importJobRunner,
            IConfiguration configuration,
            IMemoryCache cache)
        {
            _adminService = adminService;
            _userInfoProvider = userInfoProvider;
            _importService = importService;
            _townService = townService;
            _importJobRunner = importJobRunner;
            _cache = cache;
            _adminUserIds = configuration.GetSection("Admin:UserIds").Get<int[]>() ?? [];
        }

        /// <summary>
        /// Returns whether the current authenticated user is an admin.
        /// 401 if no valid token, false if not admin, true if admin.
        /// </summary>
        [HttpGet("is-admin")]
        [Authorize]
        public ActionResult<bool> IsAdmin()
        {
            return Ok(_adminUserIds.Contains(_userInfoProvider.UserId));
        }

        /// <summary>
        /// Returns all dates for which log files exist.
        /// </summary>
        [HttpGet("dates")]
        [Authorize]
        [AdminOnly]
        public ActionResult<List<DateOnly>> GetAvailableDates()
        {
            return Ok(_adminService.GetAvailableDates());
        }

        // L'import global dure plusieurs minutes : il est lancé en tâche de fond et la réponse est
        // immédiate, sinon le reverse proxy coupe la requête (504) avant la fin du traitement.
        // Le client suit l'avancement via import/{job}/status.
        [HttpPost("import/all")]
        [Authorize]
        [AdminOnly]
        public ActionResult<ImportJobState> ImportAll()
        {
            // ImportAllAsync ré-exécute chaque import individuel au niveau service, en contournant les
            // actions ci-dessous : le groupe A doit être invalidé en bloc une fois le job terminé, y
            // compris s'il a échoué en cours de route (finally, pas seulement en cas de succès).
            return StartImportJob(ImportJobKeys.All, async (service, onStep) =>
            {
                try
                {
                    await service.ImportAllAsync(onStep);
                }
                finally
                {
                    InvalidateAllReferentialCaches();
                }
            });
        }

        [HttpGet("import/{job}/status")]
        [Authorize]
        [AdminOnly]
        public ActionResult<ImportJobState> GetImportStatus([FromRoute] string job)
        {
            return Ok(_importJobRunner.GetState(job));
        }

        [HttpPost("import/hero-skills")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportHeroSkills()
        {
            try
            {
                await _importService.ImportHeroSkill();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.HeroSkills);
            }
            return Ok();
        }

        [HttpPost("import/causes-of-death")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportCausesOfDeath()
        {
            try
            {
                await _importService.ImportCauseOfDeath();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.CausesOfDeath);
            }
            return Ok();
        }

        [HttpPost("import/cleanup-types")]
        [Authorize]
        [AdminOnly]
        public ActionResult ImportCleanupTypes()
        {
            try
            {
                _importService.ImportCleanUpTypes();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.CleanUpTypes);
            }
            return Ok();
        }

        [HttpPost("import/items")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportItems()
        {
            try
            {
                await _importService.ImportItemsAsync();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.Items);
                _cache.Remove(ReferentialCacheKeys.NightwatchReferential);
                // Les recettes sont importées avec les items (même méthode de service).
                _cache.Remove(ReferentialCacheKeys.Recipes);
            }
            return Ok();
        }

        [HttpPost("import/ruins")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportRuins()
        {
            try
            {
                await _importService.ImportRuinsAsync();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.Ruins);
            }
            return Ok();
        }

        [HttpPost("import/pictos")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportPictos()
        {
            await _importService.ImportPictosAsync();
            return Ok();
        }

        [HttpPost("import/categories")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportCategories()
        {
            await _importService.ImportCategoriesAsync();
            return Ok();
        }

        [HttpPost("import/buildings")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportBuildings()
        {
            try
            {
                await _importService.ImportBuildingAsync();
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.Buildings);
            }
            return Ok();
        }

        [HttpPost("import/jobs")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportJobs()
        {
            await _importService.ImportJobsAsync();
            return Ok();
        }

        // Comme l'import global : lancé en tâche de fond, l'import de toutes les villes d'une saison
        // dépasse largement le temps de réponse toléré par le reverse proxy.
        // `resume` ignore les villes déjà importées depuis le classement : une saison ancienne ne
        // s'importe qu'en plusieurs passes, le quota MyHordes tombant bien avant la fin de la liste.
        // Faux par défaut, pour que le rafraîchissement de villes déjà connues reste possible.
        [HttpPost("import/towns")]
        [Authorize]
        [AdminOnly]
        public ActionResult<ImportJobState> ImportTowns([FromQuery] int? season = null, [FromQuery] bool resume = false)
        {
            return StartImportJob(ImportJobKeys.Towns, (service, onStep) => service.ImportTownsAsync(season, resume, onStep));
        }

        // Capture, en tâche de fond, la réponse brute de MyHordes sur les villes suspectes (~86 appels).
        // `refresh` réinterroge aussi les villes déjà capturées. Ne modifie que les tables d'instantané.
        [HttpPost("import/town-snapshot")]
        [Authorize]
        [AdminOnly]
        public ActionResult<ImportJobState> CaptureTownSnapshot([FromQuery] bool refresh = false)
        {
            var started = _importJobRunner.TryStartScoped(ImportJobKeys.TownSnapshot,
                _userInfoProvider.UserId,
                _userInfoProvider.UserKey!,
                _userInfoProvider.UserName!,
                (services, onStep) => services.GetRequiredService<ITownSnapshotService>().CaptureAsync(refresh, null, onStep));
            var state = _importJobRunner.GetState(ImportJobKeys.TownSnapshot);
            return started ? Accepted(state) : Conflict(state);
        }

        // Reprise unique, à lancer après déploiement : date les photos de banque existantes et supprime celles que la règle ne garde pas. Relançable sans effet.
        [HttpPost("bank-history/backfill")]
        [Authorize]
        [AdminOnly]
        public ActionResult<ImportJobState> BackfillBankHistory()
        {
            var started = _importJobRunner.TryStartScoped(ImportJobKeys.BankHistory,
                _userInfoProvider.UserId,
                _userInfoProvider.UserKey!,
                _userInfoProvider.UserName!,
                (services, onStep) => services.GetRequiredService<BankHistoryBackfillService>().RunAsync(onStep));
            var state = _importJobRunner.GetState(ImportJobKeys.BankHistory);
            return started ? Accepted(state) : Conflict(state);
        }

        /// <summary>
        /// Invalide tout le groupe A (référentiels à invalidation manuelle, voir
        /// <see cref="ReferentialCacheKeys"/>) après un import global lancé depuis l'admin.
        /// </summary>
        private void InvalidateAllReferentialCaches()
        {
            _cache.Remove(ReferentialCacheKeys.Items);
            _cache.Remove(ReferentialCacheKeys.NightwatchReferential);
            _cache.Remove(ReferentialCacheKeys.Recipes);
            _cache.Remove(ReferentialCacheKeys.Ruins);
            _cache.Remove(ReferentialCacheKeys.Buildings);
            _cache.Remove(ReferentialCacheKeys.HeroSkills);
            _cache.Remove(ReferentialCacheKeys.CausesOfDeath);
            _cache.Remove(ReferentialCacheKeys.CleanUpTypes);
        }

        private ActionResult<ImportJobState> StartImportJob(string job, Func<IMyHordesImportService, Action<ImportStepProgress>, Task> work)
        {
            var started = _importJobRunner.TryStart(job,
                _userInfoProvider.UserId,
                _userInfoProvider.UserKey!,
                _userInfoProvider.UserName!,
                work);
            var state = _importJobRunner.GetState(job);
            return started ? Accepted(state) : Conflict(state);
        }

        // Déjà appelé en fin d'import des villes ; exposé à part pour rattraper les statistiques
        // après une modification directe en base ou un import partiel.
        [HttpPost("users/recompute-stats")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> RecomputeUserStats()
        {
            try
            {
                await _importService.RecomputeUserDirectoryStatsAsync();
                return Ok();
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message, detail = ex.InnerException?.Message });
            }
        }

        // `limit` borne le nombre de joueurs traités (les jamais rafraîchis d'abord) : le refresh
        // complet se fait ainsi en plusieurs passes plutôt qu'en un appel interminable.
        [HttpPost("users/refresh-names")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> RefreshUserNames([FromQuery] int? limit = null)
        {
            try
            {
                await _importService.RefreshUserNamesAsync(limit);
                return Ok();
            }
            catch (MyHordesApiException ex)
            {
                return StatusCode((int)ex.StatusCode, new { error = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message, detail = ex.InnerException?.Message });
            }
        }

        /// <summary>
        /// Reprise unique des identifiants de référentiel, à jouer après le script
        /// <c>2026_07_28_chantier_dto_myhordes.sql</c>. Renvoie un constat détaillé plutôt
        /// qu'un simple OK : les lignes restées sans correspondance sont l'information utile.
        /// </summary>
        [HttpPost("referentials/backfill")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult<ReferentialBackfillReport>> BackfillReferentialIds()
        {
            try
            {
                return Ok(await _importService.BackfillReferentialIdsAsync());
            }
            catch (MyHordesApiException ex)
            {
                return StatusCode((int)ex.StatusCode, new { error = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message, detail = ex.InnerException?.Message });
            }
        }

        [HttpPost("towns/{townId}/import")]
        [Authorize]
        [AdminOnly]
        public async Task<ActionResult> ImportSingleTown([FromRoute] int townId)
        {
            try
            {
                await _importService.ImportSingleTownAsync(townId);
                return Ok();
            }
            catch (MyHordesApiException ex)
            {
                return StatusCode((int)ex.StatusCode, new { error = ex.Message });
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message, detail = ex.InnerException?.Message });
            }
        }

        [HttpDelete("towns/{townId}")]
        [Authorize]
        [AdminOnly]
        public ActionResult DeleteTown([FromRoute] int townId)
        {
            try
            {
                _townService.DeleteTown(townId);
                return Ok();
            }
            catch (Exception ex)
            {
                return StatusCode(500, new { error = ex.Message, detail = ex.InnerException?.Message });
            }
        }

        [HttpPost("seasons/{season}/finish")]
        [Authorize]
        [AdminOnly]
        public ActionResult FinishSeason([FromRoute] int season)
        {
            // Contrairement au reste du groupe B (dérivé de Towns, sans point d'écriture unique),
            // IsFinished (Season(Dto|Phase)Dto) a ici un point d'écriture identifiable : autant
            // l'invalider précisément plutôt que de laisser jusqu'à 4h de TTL s'écouler.
            try
            {
                _townService.FinishSeason(season);
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.Seasons);
                _cache.Remove(ReferentialCacheKeys.SeasonPhases);
            }
            return Ok();
        }

        [HttpPost("seasons/{season}/unfinish")]
        [Authorize]
        [AdminOnly]
        public ActionResult UnfinishSeason([FromRoute] int season)
        {
            try
            {
                _townService.UnfinishSeason(season);
            }
            finally
            {
                _cache.Remove(ReferentialCacheKeys.Seasons);
                _cache.Remove(ReferentialCacheKeys.SeasonPhases);
            }
            return Ok();
        }

        /// <summary>
        /// Returns paginated log entries for a given date.
        /// </summary>
        [HttpGet("logs")]
        [Authorize]
        [AdminOnly]
        public ActionResult<LogPageResult> GetLogs(
            [FromQuery] DateOnly date,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 200,
            [FromQuery] string? level = null,
            [FromQuery] string? correlationId = null,
            [FromQuery] string? search = null)
        {
            if (page < 1) page = 1;
            if (pageSize is < 1 or > 1000) pageSize = 200;

            return Ok(_adminService.GetLogs(date, page, pageSize, level, correlationId, search));
        }
    }
}
