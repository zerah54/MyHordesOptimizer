using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Chest;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.GestHordes;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.HeroicAction;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Home;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models.ExternalTools;
using MyHordesOptimizerApi.Models.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    [ApiController]
    [Route("[controller]")]
    public class ExternalToolsController : AbstractMyHordesOptimizerControllerBase
    {
        protected IExternalToolsService ExternalToolsService { get; private set; }
        protected ExternalToolsUpdateJobRunner UpdateJobRunner { get; private set; }
        protected IMhoHeadersProvider MhoHeadersProvider { get; private set; }
        protected IMyHordesFetcherService MyHordesFetcherService { get; private set; }

        public ExternalToolsController(ILogger<ExternalToolsController> logger,
            IUserInfoProvider userKeyProvider,
            IExternalToolsService externalToolsService,
            ExternalToolsUpdateJobRunner externalToolsUpdateJobRunner,
            IMhoHeadersProvider mhoHeadersProvider,
            IMyHordesFetcherService myHordesFetcherService) : base(logger, userKeyProvider)
        {
            ExternalToolsService = externalToolsService;
            UpdateJobRunner = externalToolsUpdateJobRunner;
            MhoHeadersProvider = mhoHeadersProvider;
            MyHordesFetcherService = myHordesFetcherService;
        }

        /// <summary>
        /// 403 si le userId de la query ne correspond pas au claim JWT courant (UserInfoProvider.UserId,
        /// peuplé par JwtActionFilter sur toute requête portant un Bearer valide), ou si aucun Bearer
        /// n'est présent. Réservée à Update/Status et Update/Start : Update (sans JWT, scripts tiers)
        /// utilise VerifyUserKeyOwnershipAsync à la place — voir docs/superpowers/specs/2026-09-08-
        /// externaltools-update-userkey-ownership-design.md.
        /// Sans cette garde, connaître le userId d'un tiers (public, annuaire) suffisait
        /// à lire l'avancement de sa mise à jour — et le JWT 14 jours qu'elle peut porter.
        /// <para>
        /// Vérifie aussi que le userKey de la query correspond au claim JWT courant
        /// (UserInfoProvider.UserKey, même origine). Sans ça, un attaquant avec SON PROPRE JWT valide
        /// pouvait soumettre le userKey d'un tiers : la synchro tournerait avec les données du tiers
        /// mais écrites sous l'identité de l'attaquant (IdUser), une salissure de données.
        /// </para>
        /// </summary>
        private ActionResult? ValidateAuthenticatedUser(int userId, string userKey)
        {
            if (UserInfoProvider.UserId == 0 || UserInfoProvider.UserId != userId)
            {
                return Forbid();
            }
            if (UserInfoProvider.UserKey != userKey)
            {
                return Forbid();
            }
            return null;
        }

        /// <summary>Contrôles communs aux deux routes de mise à jour. Null si la requête est valide.</summary>
        private ActionResult? ValidateUpdateRequest(string userKey, UpdateRequestDto updateRequestDto)
        {
            if (string.IsNullOrWhiteSpace(userKey))
            {
                return BadRequest($"{nameof(userKey)} cannot be empty");
            }
            if (updateRequestDto == null)
            {
                return BadRequest($"{nameof(updateRequestDto)} cannot be null");
            }
            if (updateRequestDto.TownDetails == null || updateRequestDto.TownDetails.TownId == 0)
            {
                return BadRequest($"{nameof(updateRequestDto.TownDetails)} cannot be empty");
            }
            if (UpdateRequestMapToolsToUpdateDetailsDto.IsCell(updateRequestDto.Map!.ToolsToUpdate.IsBigBrothHordes))
            {
                return BadRequest($"IsBigBrothHordes ne peut pas avoir une valeur autre que \"api\" ou \"none\"");
            }
            return null;
        }

        [HttpPost]
        [Route("Update")]
        public async Task<ActionResult<UpdateResponseDto>> UpdateExternalsTools(string userKey, int userId, [FromBody] UpdateRequestDto updateRequestDto)
        {
            var invalid = ValidateUpdateRequest(userKey, updateRequestDto);
            if (invalid != null)
            {
                return invalid;
            }

            UserInfoProvider.UserKey = userKey;
            if (!await MyHordesFetcherService.VerifyUserKeyOwnershipAsync(userKey, userId))
            {
                return Forbid();
            }

            UserInfoProvider.UserId = userId;
            var response = await ExternalToolsService.UpdateExternalsTools(updateRequestDto);
            return Ok(response);
        }

        [HttpPost]
        [Route("Update/Start")]
        public ActionResult<ExternalToolsUpdateJobState> StartUpdateExternalsTools(string userKey, int userId, [FromBody] UpdateRequestDto updateRequestDto)
        {
            var forbidden = ValidateAuthenticatedUser(userId, userKey);
            if (forbidden != null)
            {
                return forbidden;
            }

            var invalid = ValidateUpdateRequest(userKey, updateRequestDto);
            if (invalid != null)
            {
                return invalid;
            }

            UserInfoProvider.UserKey = userKey;
            UserInfoProvider.UserId = userId;

            var state = UpdateJobRunner.TryStart(userId, userKey, UserInfoProvider.UserName, UserInfoProvider.TownDetail, updateRequestDto,
                MhoHeadersProvider.MhoOrigin, MhoHeadersProvider.MhoAddonVersion, HttpContext.TraceIdentifier);
            return Accepted(state);
        }

        [HttpGet]
        [Route("Update/Status")]
        public ActionResult<ExternalToolsUpdateJobState> GetUpdateExternalsToolsStatus(string userKey, int userId, Guid jobId)
        {
            var forbidden = ValidateAuthenticatedUser(userId, userKey);
            if (forbidden != null)
            {
                return forbidden;
            }

            if (string.IsNullOrWhiteSpace(userKey))
            {
                return BadRequest($"{nameof(userKey)} cannot be empty");
            }
            return Ok(UpdateJobRunner.GetState(jobId, userId));
        }

        [HttpPost]
        [Route("UpdateGHZoneRegen")]
        public async Task<ActionResult<List<CaseGH>>> UpdateGHZoneRegen([FromBody] UpdateZoneRegenDto requestDto)
        {
            if (requestDto == null)
            {
                return BadRequest($"{nameof(requestDto)} cannot be null");
            }
            requestDto.DynamicsCells = new List<dynamic>();
            foreach (var cell in requestDto.Cells)
            {
                requestDto.DynamicsCells.Add(JObject.Parse(cell.ToString()));
            }
            var cases = await ExternalToolsService.UpdateGHZoneRegenAsync(requestDto);
            if (Logger.IsEnabled(LogLevel.Trace))
            {
                Logger.LogTrace("[ExternalToolsController][UpdateGHZoneRegen] {Request} {Cases}", requestDto.ToJson(), cases.ToJson());
            }
            return cases;
        }

        // Routes citoyen (/Bag, /Chest, /Status, /HeroicActions, /Home, /Ghoul) : jeton obligatoire, et
        // l'appelant doit être citoyen de la ville (vérifié par ExternalToolsService via ITownAccessService).
        [HttpPost]
        [Route("Bag")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCitizenBag([FromQuery] int townId, [FromBody] UpdateSingleBagDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateCitizenBag(townId, request.UserId, request.Objects);
            return Ok(lastUpdateInfo);
        }

        [HttpPost]
        [Route("Chest")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCitizenChest([FromQuery] int townId, [FromBody] UpdateSingleChestDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateCitizenChest(townId, request.UserId, request.Objects);
            return Ok(lastUpdateInfo);
        }

        [HttpPost]
        [Route("Status")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCitizenStatus([FromQuery] int townId, [FromBody] UpdateSingleStatusDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateCitizenStatus(townId, request.UserId, request.Status);
            return Ok(lastUpdateInfo);
        }

        [HttpPost]
        [Route("HeroicActions")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCitizenHeroicActions([FromQuery] int townId, [FromBody] UpdateSingleHeroicActionsDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateCitizenHeroicActions(townId, request.UserId, request.HeroicActions);
            return Ok(lastUpdateInfo);
        }

        [HttpPost]
        [Route("Home")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCitizenHome([FromQuery] int townId, [FromBody] UpdateSingleHomeDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateCitizenHome(townId, request.UserId, request.Home);
            return Ok(lastUpdateInfo);
        }

        [HttpPost]
        [Route("Ghoul")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateGhoulStatus([FromQuery] int townId, [FromBody] UpdateGhoulStatusDto request)
        {
            var lastUpdateInfo = ExternalToolsService.UpdateGhoulStatus(townId, request.UserId ?? UserInfoProvider.UserId, request);
            return Ok(lastUpdateInfo);
        }
    }
}
