using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using MyHordesOptimizerApi.Services.Impl.Locks;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    /// <summary>Plans de veille d'une ville : propositions par jour.</summary>
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class NightwatchPlansController : AbstractMyHordesOptimizerControllerBase
    {
        /// <summary>Identifiant de la connexion SignalR de l'appelant, qui sert à vérifier le verrou et à l'exclure de la diffusion.</summary>
        public const string HubConnectionHeader = "Mho-Hub-Connection";

        protected INightwatchPlanService NightwatchPlanService { get; init; }
        protected NightwatchPlanLockRegistry LockRegistry { get; init; }
        protected INightwatchPlanBroadcaster Broadcaster { get; init; }
        protected ITownAccessService TownAccessService { get; init; }

        public NightwatchPlansController(ILogger<AbstractMyHordesOptimizerControllerBase> logger, IUserInfoProvider userInfoProvider, INightwatchPlanService nightwatchPlanService,
            NightwatchPlanLockRegistry lockRegistry, INightwatchPlanBroadcaster broadcaster, ITownAccessService townAccessService) : base(logger, userInfoProvider)
        {
            NightwatchPlanService = nightwatchPlanService;
            LockRegistry = lockRegistry;
            Broadcaster = broadcaster;
            TownAccessService = townAccessService;
        }

        [HttpGet("{mapId}")]
        public async Task<ActionResult<NightwatchPlansDto>> GetPlans([FromRoute] int mapId)
        {
            return Ok(await NightwatchPlanService.GetPlansAsync(mapId));
        }

        [HttpGet("{mapId}/state")]
        public async Task<ActionResult<NightwatchStateDto>> GetState([FromRoute] int mapId, [FromQuery] int day)
        {
            return Ok(await NightwatchPlanService.GetStateAsync(mapId, day));
        }

        [HttpPut("{mapId}/plans")]
        public async Task<ActionResult<NightwatchPlanDto>> SavePlan([FromRoute] int mapId, [FromBody] NightwatchPlanRequestDto request, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            if (request.Id is int existingId)
            {
                await EnsureNotLockedByAnotherAsync(mapId, existingId, connectionId, requireHolder: true);
            }
            var result = await BadRequestOnInvalid(() => NightwatchPlanService.SavePlanAsync(mapId, request));
            if (result.Result is not OkObjectResult { Value: NightwatchPlanDto plan })
            {
                return result;
            }
            var key = new NightwatchPlanLockKey(mapId, plan.Id);
            if (request.Id is null)
            {
                if (connectionId is not null && LockRegistry.TryAcquire(key, new LockHolder(connectionId, UserInfoProvider.UserId)) is null)
                {
                    await Broadcaster.PlanSavedAsync(mapId, plan, connectionId);
                    await Broadcaster.PlanLockChangedAsync(mapId, new PlanLockDto { PlanId = plan.Id, HolderUserId = UserInfoProvider.UserId, HolderConnectionId = connectionId });
                    return result;
                }
            }
            else
            {
                LockRegistry.Touch(key, connectionId!);
            }
            await Broadcaster.PlanSavedAsync(mapId, plan, connectionId);
            return result;
        }

        [HttpDelete("{mapId}/plans/{planId:int}")]
        public async Task<IActionResult> DeletePlan([FromRoute] int mapId, [FromRoute] int planId, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            await EnsureNotLockedByAnotherAsync(mapId, planId, connectionId, requireHolder: false);
            try
            {
                await NightwatchPlanService.DeletePlanAsync(mapId, planId);
            }
            catch (MhoTechnicalException exception)
            {
                return BadRequest(exception.Message);
            }
            if (connectionId is not null)
            {
                LockRegistry.Release(new NightwatchPlanLockKey(mapId, planId), connectionId);
            }
            await Broadcaster.PlanDeletedAsync(mapId, planId, connectionId);
            // L'étoile a pu passer à une autre proposition du jour : les clients rechargent tout.
            await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            return NoContent();
        }

        [HttpPut("{mapId}/plans/{planId:int}/watchers/{userId:int}")]
        public Task<ActionResult<NightwatchPlanDto>> EnrollWatcher([FromRoute] int mapId, [FromRoute] int planId, [FromRoute] int userId, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            return SetWatcher(mapId, planId, userId, true, connectionId);
        }

        [HttpDelete("{mapId}/plans/{planId:int}/watchers/{userId:int}")]
        public Task<ActionResult<NightwatchPlanDto>> UnenrollWatcher([FromRoute] int mapId, [FromRoute] int planId, [FromRoute] int userId, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            return SetWatcher(mapId, planId, userId, false, connectionId);
        }

        /// <summary>Inscrit ou retire un veilleur sans prendre la main : refuse seulement si une autre connexion la détient.</summary>
        private async Task<ActionResult<NightwatchPlanDto>> SetWatcher(int mapId, int planId, int userId, bool enrolled, string? connectionId)
        {
            await EnsureNotLockedByAnotherAsync(mapId, planId, connectionId, requireHolder: false);
            var result = await BadRequestOnInvalid(() => NightwatchPlanService.SetWatcherAsync(mapId, planId, userId, enrolled));
            if (result.Result is OkObjectResult { Value: NightwatchPlanDto plan })
            {
                await Broadcaster.PlanSavedAsync(mapId, plan, connectionId);
            }
            return result;
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/retained")]
        public async Task<ActionResult<NightwatchSimulationDto>> RetainSimulation([FromRoute] int mapId, [FromRoute] int simulationId, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            var result = await BadRequestOnInvalid(() => NightwatchPlanService.RetainSimulationAsync(mapId, simulationId));
            if (result.Result is OkObjectResult)
            {
                await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            }
            return result;
        }

        [HttpPut("{mapId}/simulations")]
        public async Task<ActionResult<NightwatchSimulationDto>> SaveSimulation([FromRoute] int mapId, [FromBody] NightwatchSimulationRequestDto request, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            var result = await BadRequestOnInvalid(() => NightwatchPlanService.SaveSimulationAsync(mapId, request));
            if (result.Result is OkObjectResult)
            {
                await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            }
            return result;
        }

        [HttpPost("{mapId}/simulations/{simulationId:int}/duplicate")]
        public async Task<ActionResult<NightwatchSimulationDto>> DuplicateSimulation([FromRoute] int mapId, [FromRoute] int simulationId, [FromQuery] string name, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            var result = await BadRequestOnInvalid(() => NightwatchPlanService.DuplicateSimulationAsync(mapId, simulationId, name));
            if (result.Result is OkObjectResult)
            {
                await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            }
            return result;
        }

        [HttpDelete("{mapId}/simulations/{simulationId:int}")]
        public async Task<IActionResult> DeleteSimulation([FromRoute] int mapId, [FromRoute] int simulationId, [FromHeader(Name = HubConnectionHeader)] string? connectionId)
        {
            try
            {
                await NightwatchPlanService.DeleteSimulationAsync(mapId, simulationId);
            }
            catch (MhoTechnicalException exception)
            {
                return BadRequest(exception.Message);
            }
            await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            return NoContent();
        }

        /// <summary>
        /// Lève 423 si une autre connexion détient la proposition ; sans en-tête, refuse aussi quand <paramref name="requireHolder"/> impose d'être le détenteur.
        /// Dans ce cas, une main libre (jamais prise, ou expirée avant le balayage) est prise pour l'appelant et diffusée.
        /// </summary>
        private async Task EnsureNotLockedByAnotherAsync(int mapId, int planId, string? connectionId, bool requireHolder)
        {
            var key = new NightwatchPlanLockKey(mapId, planId);
            var holder = LockRegistry.HolderOf(key);
            if (requireHolder && holder is null && connectionId is not null)
            {
                // Droit d'écriture vérifié avant : un non-citoyen ne doit pas bloquer la proposition.
                await TownAccessService.EnsureCanWriteMapAsync(mapId);
                holder = LockRegistry.TryAcquire(key, new LockHolder(connectionId, UserInfoProvider.UserId));
                if (holder is null)
                {
                    await Broadcaster.PlanLockChangedAsync(mapId, new PlanLockDto { PlanId = planId, HolderUserId = UserInfoProvider.UserId, HolderConnectionId = connectionId });
                    return;
                }
            }
            if (requireHolder ? holder?.ConnectionId != connectionId || connectionId is null : holder is not null && holder.ConnectionId != connectionId)
            {
                Logger.LogInformation("NightwatchPlanLock {Event} map {MapId} plan {PlanId} user {UserId} holder {HolderUserId}",
                    "Refused", mapId, planId, UserInfoProvider.UserId, holder?.UserId);
                throw new MhoLockedException("La proposition est verrouillée par une autre connexion");
            }
        }

        /// <summary>400 avec le message pour une requête invalide ; ApiExceptionFilter ne traduit pas <see cref="MhoTechnicalException"/> (500).</summary>
        private async Task<ActionResult<T>> BadRequestOnInvalid<T>(Func<Task<T>> action)
        {
            try
            {
                return Ok(await action());
            }
            catch (MhoTechnicalException exception)
            {
                return BadRequest(exception.Message);
            }
        }
    }
}
