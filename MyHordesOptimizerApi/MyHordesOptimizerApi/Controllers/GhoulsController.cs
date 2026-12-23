using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    /// <summary>Suivi déclaratif des goules d'une ville, réservé à ses citoyens.</summary>
    [ApiController]
    [Route("[controller]")]
    [Authorize]
    public class GhoulsController : AbstractMyHordesOptimizerControllerBase
    {
        protected IGhoulService GhoulService { get; init; }

        public GhoulsController(ILogger<AbstractMyHordesOptimizerControllerBase> logger, IUserInfoProvider userInfoProvider, IGhoulService ghoulService) : base(logger, userInfoProvider)
        {
            GhoulService = ghoulService;
        }

        [HttpGet("{mapId:int}")]
        public async Task<ActionResult<GhoulTrackingDto>> GetTracking([FromRoute] int mapId)
        {
            return Ok(await GhoulService.GetTrackingAsync(mapId));
        }

        [HttpPut("{mapId:int}/settings")]
        public async Task<ActionResult<GhoulTrackingDto>> SaveSettings([FromRoute] int mapId, [FromBody] GhoulSettingsDto settings)
        {
            return Ok(await GhoulService.SaveSettingsAsync(mapId, settings));
        }

        [HttpPut("{mapId:int}/citizens/{userId:int}")]
        public async Task<ActionResult<GhoulTrackingDto>> SaveGhoul([FromRoute] int mapId, [FromRoute] int userId, [FromBody] GhoulRequestDto request)
        {
            return Ok(await GhoulService.SaveGhoulAsync(mapId, userId, request));
        }

        [HttpDelete("{mapId:int}/citizens/{userId:int}")]
        public async Task<ActionResult<GhoulTrackingDto>> DeleteGhoul([FromRoute] int mapId, [FromRoute] int userId)
        {
            return Ok(await GhoulService.DeleteGhoulAsync(mapId, userId));
        }

        [HttpPut("{mapId:int}/citizens/{userId:int}/meals/{day:int}")]
        public async Task<ActionResult<GhoulTrackingDto>> SaveMeals([FromRoute] int mapId, [FromRoute] int userId, [FromRoute] int day, [FromBody] GhoulMealsRequestDto request)
        {
            return Ok(await GhoulService.SaveMealsAsync(mapId, userId, day, request));
        }
    }
}
