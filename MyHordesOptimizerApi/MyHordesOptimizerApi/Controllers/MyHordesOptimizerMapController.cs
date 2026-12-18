using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using System;

namespace MyHordesOptimizerApi.Controllers
{
    [ApiController]
    [Route("Map")]
    public class MyHordesOptimizerMapController : AbstractMyHordesOptimizerControllerBase
    {
        protected IMyHordesOptimizerMapService _mapService { get; private set; }
        protected ISoulZoneService _soulZoneService { get; private set; }
        public MyHordesOptimizerMapController(ILogger<MyHordesOptimizerMapController> logger,
          IMyHordesOptimizerMapService mapService,
          ISoulZoneService soulZoneService,
          IUserInfoProvider userKeyProvider) : base(logger, userKeyProvider)
        {
            _mapService = mapService;
            _soulZoneService = soulZoneService;
        }

        /// <summary>
        /// Jeton obligatoire : l'auteur est celui du jeton (le userId de query, autrefois recopié dans
        /// UserInfoProvider sans vérification, est ignoré), et le service vérifie qu'il est citoyen de la ville.
        /// </summary>
        [HttpPost]
        [Route("Cell")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> UpdateCell([FromQuery] int? townId, [FromBody] MyHordesOptimizerCellUpdateDto updateRequest)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            var lastUpdateInfo = _mapService.UpdateCell(townId.Value, updateRequest);
            return lastUpdateInfo;
        }

        /// <summary>
        /// Aménagement de la zone pour le camping : améliorations et objets de défense ajoutés aujourd'hui,
        /// ou niveau constaté. Renvoie le niveau enregistré, au jour de la ville.
        /// </summary>
        [HttpPost]
        [Route("Cell/CampImprovement")]
        [Authorize]
        public ActionResult<CampImprovementDto> UpdateCampImprovement([FromQuery] int? townId, [FromBody] CampImprovementUpdateDto request)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            if (request == null)
            {
                return BadRequest($"{nameof(request)} cannot be empty");
            }
            if (Math.Abs(request.Improvements) > CampImprovementUpdateDto.MaxCount
                || Math.Abs(request.DefenseObjects) > CampImprovementUpdateDto.MaxCount
                || request.Level is < 0 or > CampImprovementUpdateDto.MaxLevel)
            {
                return BadRequest("Invalid camp improvement");
            }
            return _mapService.UpdateCampImprovement(townId.Value, request);
        }

        /// <summary>Présence de l'utilisateur du jeton sur la case (x, y) ; villes en chaos ou dévastées seulement.</summary>
        [HttpPost]
        [Route("MyPosition")]
        [Authorize]
        public ActionResult SetMyPosition([FromQuery] int? townId, [FromBody] CitizenPositionDto position)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            if (position == null)
            {
                return BadRequest($"{nameof(position)} cannot be empty");
            }
            _mapService.SetMyPosition(townId.Value, position);
            return Ok();
        }

        /// <summary>Ajoute une zone d'âmes marquée en (x, y), coordonnées absolues ; sans effet si elle existe déjà.</summary>
        [HttpPost]
        [Route("SoulZone")]
        [Authorize]
        public ActionResult AddSoulZone([FromQuery] int? townId, [FromBody] SoulZoneAnchorDto request)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            if (request == null)
            {
                return BadRequest($"{nameof(request)} cannot be empty");
            }
            _soulZoneService.Add(townId.Value, request.X, request.Y);
            return Ok();
        }

        /// <summary>Retire la zone d'âmes marquée en (x, y), coordonnées absolues ; sans effet si elle est inconnue.</summary>
        [HttpDelete]
        [Route("SoulZone")]
        [Authorize]
        public ActionResult RemoveSoulZone([FromQuery] int? townId, [FromQuery] int x, [FromQuery] int y)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            _soulZoneService.Remove(townId.Value, x, y);
            return Ok();
        }
    }
}
