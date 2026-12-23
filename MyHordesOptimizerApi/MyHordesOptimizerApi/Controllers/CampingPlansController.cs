using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    /// <summary>Simulations de camping massif d'une ville, un plan par jour. Chaque modification d'un plan renvoie celui du jour et son calcul.</summary>
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class CampingPlansController : AbstractMyHordesOptimizerControllerBase
    {
        protected ICampingPlanService CampingPlanService { get; init; }
        protected ICampingPlanBroadcaster Broadcaster { get; init; }

        public CampingPlansController(ILogger<AbstractMyHordesOptimizerControllerBase> logger, IUserInfoProvider userInfoProvider, ICampingPlanService campingPlanService,
            ICampingPlanBroadcaster broadcaster) : base(logger, userInfoProvider)
        {
            CampingPlanService = campingPlanService;
            Broadcaster = broadcaster;
        }

        [HttpGet("{mapId}")]
        public async Task<ActionResult<CampingPlansDto>> GetPlans([FromRoute] int mapId)
        {
            return Ok(await CampingPlanService.GetPlansAsync(mapId));
        }

        [HttpPost("{mapId}/simulations")]
        public Task<ActionResult<CampingSimulationDto>> CreateSimulation([FromRoute] int mapId, [FromBody] CampingSimulationRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveSimulationAsync(mapId, connectionId, () => CampingPlanService.CreateSimulationAsync(mapId, request));
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}")]
        public Task<ActionResult<CampingSimulationDto>> RenameSimulation([FromRoute] int mapId, [FromRoute] int simulationId, [FromBody] CampingSimulationRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveSimulationAsync(mapId, connectionId, () => CampingPlanService.RenameSimulationAsync(mapId, simulationId, request));
        }

        [HttpPost("{mapId}/simulations/{simulationId:int}/duplicate")]
        public Task<ActionResult<CampingSimulationDto>> DuplicateSimulation([FromRoute] int mapId, [FromRoute] int simulationId, [FromBody] CampingSimulationRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveSimulationAsync(mapId, connectionId, () => CampingPlanService.DuplicateSimulationAsync(mapId, simulationId, request));
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/retained")]
        public Task<ActionResult<CampingSimulationDto>> RetainSimulation([FromRoute] int mapId, [FromRoute] int simulationId,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveSimulationAsync(mapId, connectionId, () => CampingPlanService.RetainSimulationAsync(mapId, simulationId));
        }

        [HttpDelete("{mapId}/simulations/{simulationId:int}")]
        public async Task<IActionResult> DeleteSimulation([FromRoute] int mapId, [FromRoute] int simulationId,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            try
            {
                await CampingPlanService.DeleteSimulationAsync(mapId, simulationId);
            }
            catch (MhoTechnicalException exception)
            {
                return InvalidRequest(exception);
            }
            await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            return NoContent();
        }

        [HttpGet("{mapId}/simulations/{simulationId:int}/days/{day:int}/night")]
        public async Task<ActionResult<CampingNightDto>> GetNight([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day)
        {
            return Ok(await CampingPlanService.GetNightAsync(mapId, simulationId, day));
        }

        /// <summary>Équipement proposé pour la nuit ; rien n'est enregistré.</summary>
        [HttpPost("{mapId}/simulations/{simulationId:int}/days/{day:int}/suggestion")]
        public async Task<ActionResult<CampingSuggestionDto>> Suggest([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromBody] CampingSuggestionRequestDto request)
        {
            try
            {
                return Ok(await CampingPlanService.SuggestAsync(mapId, simulationId, day, request));
            }
            catch (MhoTechnicalException exception)
            {
                return InvalidRequest(exception);
            }
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/days/{day:int}/equipment")]
        public Task<ActionResult<CampingDayDto>> SaveEquipment([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromBody] CampingEquipmentRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.SaveEquipmentAsync(mapId, simulationId, day, request));
        }

        /// <param name="mapId">Ville.</param>
        /// <param name="simulationId">Simulation.</param>
        /// <param name="day">Jour du nouveau plan.</param>
        /// <param name="sourceDay">Jour du plan à reprendre ; absent = plan vide.</param>
        /// <param name="connectionId">Connexion au hub de l'appelant, exclue de la diffusion.</param>
        [HttpPost("{mapId}/simulations/{simulationId:int}/days/{day:int}")]
        public Task<ActionResult<CampingDayDto>> CreatePlan([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromQuery] int? sourceDay,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.CreatePlanAsync(mapId, simulationId, day, sourceDay));
        }

        [HttpDelete("{mapId}/simulations/{simulationId:int}/days/{day:int}")]
        public async Task<IActionResult> DeletePlan([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            try
            {
                await CampingPlanService.DeletePlanAsync(mapId, simulationId, day);
            }
            catch (MhoTechnicalException exception)
            {
                return InvalidRequest(exception);
            }
            await Broadcaster.DayDeletedAsync(mapId, new CampingDeletedDayDto { SimulationId = simulationId, Day = day }, connectionId);
            return NoContent();
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/days/{day:int}/settings")]
        public Task<ActionResult<CampingDayDto>> SaveSettings([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromBody] CampingSettingsRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.SaveSettingsAsync(mapId, simulationId, day, request));
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/days/{day:int}/spots")]
        public Task<ActionResult<CampingDayDto>> SaveSpot([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromBody] CampingSpotRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.SaveSpotAsync(mapId, simulationId, day, request));
        }

        [HttpDelete("{mapId}/simulations/{simulationId:int}/days/{day:int}/spots/{spotId:int}")]
        public Task<ActionResult<CampingDayDto>> DeleteSpot([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromRoute] int spotId,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.DeleteSpotAsync(mapId, simulationId, day, spotId));
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/days/{day:int}/spots/{spotId:int}/order")]
        public Task<ActionResult<CampingDayDto>> SaveOrder([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromRoute] int spotId, [FromBody] CampingOrderRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.SaveOrderAsync(mapId, simulationId, day, spotId, request));
        }

        [HttpPut("{mapId}/simulations/{simulationId:int}/days/{day:int}/campers/{userId:int}")]
        public Task<ActionResult<CampingDayDto>> SaveCamper([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromRoute] int userId, [FromBody] CampingCamperRequestDto request,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.SaveCamperAsync(mapId, simulationId, day, userId, request));
        }

        [HttpDelete("{mapId}/simulations/{simulationId:int}/days/{day:int}/campers/{userId:int}")]
        public Task<ActionResult<CampingDayDto>> DeleteCamper([FromRoute] int mapId, [FromRoute] int simulationId, [FromRoute] int day, [FromRoute] int userId,
            [FromHeader(Name = NightwatchPlansController.HubConnectionHeader)] string? connectionId)
        {
            return SaveAsync(mapId, connectionId, () => CampingPlanService.DeleteCamperAsync(mapId, simulationId, day, userId));
        }

        /// <summary>Enregistre une simulation puis prévient les autres clients ; 400 avec le message pour une requête invalide.</summary>
        private async Task<ActionResult<CampingSimulationDto>> SaveSimulationAsync(int mapId, string? connectionId, Func<Task<CampingSimulationDto>> save)
        {
            CampingSimulationDto simulation;
            try
            {
                simulation = await save();
            }
            catch (MhoTechnicalException exception)
            {
                return InvalidRequest(exception);
            }
            await Broadcaster.SimulationsChangedAsync(mapId, connectionId);
            return Ok(simulation);
        }

        /// <summary>
        /// Enregistre puis diffuse le jour modifié. 400 avec le message pour une requête invalide ; ApiExceptionFilter ne traduit
        /// pas <see cref="MhoTechnicalException"/> (500).
        /// </summary>
        private async Task<ActionResult<CampingDayDto>> SaveAsync(int mapId, string? connectionId, Func<Task<CampingDayDto>> save)
        {
            CampingDayDto day;
            try
            {
                day = await save();
            }
            catch (MhoTechnicalException exception)
            {
                return InvalidRequest(exception);
            }
            await Broadcaster.DaySavedAsync(mapId, day, connectionId);
            return Ok(day);
        }
    }
}
