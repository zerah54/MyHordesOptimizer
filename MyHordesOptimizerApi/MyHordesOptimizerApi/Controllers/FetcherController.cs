using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Controllers.ActionFillters;
using MyHordesOptimizerApi.Data.Buildings;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Gazette;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Caching;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Buildings;

namespace MyHordesOptimizerApi.Controllers
{
    [ApiController]
    [Route("Fetcher")]
    public class FetcherController : AbstractMyHordesOptimizerControllerBase
    {
        private readonly IMyHordesFetcherService _myHordesFetcherService;
        private readonly IMemoryCache _cache;

        // Filet de sécurité en plus de l'invalidation manuelle (import/admin) : si un snapshot
        // mauvais est mis en cache, il s'auto-corrige sans attendre un réimport ou un redémarrage.
        private static readonly TimeSpan ItemsCacheTtl = TimeSpan.FromHours(4);

        public FetcherController(ILogger<FetcherController> logger,
            IMyHordesFetcherService myHordesFetcherService,
            IUserInfoProvider userKeyProvider,
            IMemoryCache cache) : base(logger, userKeyProvider)
        {
            _myHordesFetcherService = myHordesFetcherService;
            _cache = cache;
        }


        [HttpGet]
        [Route("Items")]
        public ActionResult<IEnumerable<ItemDto>> GetItems(int? townId)
        {
            // Le catalogue statique n'est mis en cache que sans townId : avec townId, la réponse
            // mélange le catalogue avec la banque/wishlist de la ville, volatiles.
            if (!townId.HasValue)
            {
                return _cache.GetOrCreate(ReferentialCacheKeys.Items, entry =>
                {
                    entry.SetAbsoluteExpiration(ItemsCacheTtl);
                    return _myHordesFetcherService.GetItems(null).ToList();
                })!;
            }

            var items = _myHordesFetcherService.GetItems(townId).ToList();
            return items;
        }

        [HttpGet]
        [Route("HeroSkills")]
        public ActionResult<IEnumerable<HeroSkillDto>> GetHeroSkills()
        {
            var heroSkills = _cache.GetOrCreate(ReferentialCacheKeys.HeroSkills,
                _ => _myHordesFetcherService.GetHeroSkills().ToList());
            return heroSkills!;
        }

        [HttpGet]
        [Route("CausesOfDeath")]
        public ActionResult<IEnumerable<CauseOfDeathDto>> GetCausesOfDeath()
        {
            var causesOfDeath = _cache.GetOrCreate(ReferentialCacheKeys.CausesOfDeath,
                _ => _myHordesFetcherService.GetCausesOfDeath().ToList());
            return causesOfDeath!;
        }

        [HttpGet]
        [Route("CleanUpTypes")]
        public ActionResult<IEnumerable<CleanUpTypeDto>> GetCleanUpTypes()
        {
            var cleanUpTypes = _cache.GetOrCreate(ReferentialCacheKeys.CleanUpTypes,
                _ => _myHordesFetcherService.GetCleanUpTypes().ToList());
            return cleanUpTypes!;
        }

        [HttpGet]
        [Route("Recipes")]
        public ActionResult<IEnumerable<ItemRecipeDto>> GetRecipes()
        {
            var recipes = _cache.GetOrCreate(ReferentialCacheKeys.Recipes,
                _ => _myHordesFetcherService.GetRecipes().ToList());
            return recipes!;
        }

        [HttpGet]
        [Route("Bank")]
        [Authorize]
        [TypeFilter(typeof(ETagCacheFilter), Arguments = new object[] { ETagResource.Bank, "townId" })]
        public async Task<ActionResult<BankLastUpdateDto>> GetBank(int? townId, int? lastUpdateId)
        {
            if (lastUpdateId.HasValue && !townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty when {nameof(lastUpdateId)} is set");
            }
            // Avec townId : lecture pure en base (mode observateur), sans synchro MyHordes
            if (!townId.HasValue)
            {
                return await _myHordesFetcherService.GetBankAsync();
            }
            var bank = _myHordesFetcherService.GetBank(townId.Value, lastUpdateId);
            return bank is null ? NotFound() : bank;
        }

        [HttpGet]
        [Route("Bank/Versions")]
        [Authorize]
        [TypeFilter(typeof(ETagCacheFilter), Arguments = new object[] { ETagResource.Bank, "townId" })]
        public ActionResult<List<BankVersionDto>> GetBankVersions(int? townId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            return _myHordesFetcherService.GetBankVersions(townId.Value);
        }


        [HttpGet]
        [Route("Citizens")]
        [TypeFilter(typeof(OwnUserETagCacheFilter), Arguments = new object[] { ETagResource.Citizens, "townId", "userId" })]
        public ActionResult<CitizensLastUpdateDto> GetCitizens(int? townId, int? userId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }

            if (!userId.HasValue)
            {
                return BadRequest($"{nameof(userId)} cannot be empty");
            }

            // userId de query non écrasé sur UserInfoProvider.UserId (posé par le JWT via JwtActionFilter,
            // global sur tous les contrôleurs) : sans ce garde, un userId de query usurpé faisait passer
            // pour "membre de la ville" (voir MyHordesFetcherService.GetCitizens) un demandeur qui ne l'est pas.
            if (UserInfoProvider.UserId == 0 || UserInfoProvider.UserId != userId.Value)
            {
                return Forbid();
            }

            var citizens = _myHordesFetcherService.GetCitizens(townId.Value);
            return citizens;
        }

        [HttpGet]
        [Route("Ruins")]
        public ActionResult<IEnumerable<MyHordesOptimizerRuinDto>> GetRuins(int? townId)
        {
            // Comme GetItems : avec townId, la réponse inclut les cases de carte de la ville, volatiles.
            if (!townId.HasValue)
            {
                return _cache.GetOrCreate(ReferentialCacheKeys.Ruins,
                    _ => _myHordesFetcherService.GetRuins(null).ToList())!;
            }

            var ruins = _myHordesFetcherService.GetRuins(townId).ToList();
            return ruins;
        }

        /// <summary>
        /// Référentiel des chantiers de ville. Aucun paramètre de ville : ce sont les prototypes.
        /// Les coûts sont ceux du jeu de ressources par défaut — voir <c>GetBuildings</c>.
        /// </summary>
        [HttpGet]
        [Route("Buildings")]
        public ActionResult<IEnumerable<BuildingDto>> GetBuildings()
        {
            return _cache.GetOrCreate(ReferentialCacheKeys.Buildings,
                _ => _myHordesFetcherService.GetBuildings().ToList())!;
        }

        /// <summary>Niveaux de maison et améliorations, statiques (fichiers de l'extracteur).</summary>
        [HttpGet]
        [Route("HomeReferential")]
        public ActionResult<HomeReferentialDto> GetHomeReferential()
        {
            return _cache.GetOrCreate(ReferentialCacheKeys.HomeReferential,
                _ => _myHordesFetcherService.GetHomeReferential())!;
        }

        /// <summary>Paramètres du modèle de veille (défense, risque, coûts), statiques ; objets clés par IdItem.</summary>
        [HttpGet]
        [Route("NightwatchReferential")]
        public ActionResult<NightwatchReferentialDto> GetNightwatchReferential()
        {
            return _cache.GetOrCreate(ReferentialCacheKeys.NightwatchReferential,
                _ => _myHordesFetcherService.GetNightwatchReferential())!;
        }

        /// <summary>Évolutions des chantiers (niveaux, textes, valeurs par niveau), statiques (fichier de l'extracteur).</summary>
        [HttpGet]
        [Route("BuildingUpgrades")]
        public ActionResult<Dictionary<string, BuildingUpgradeCodeModel>> GetBuildingUpgrades()
        {
            return _cache.GetOrCreate(ReferentialCacheKeys.BuildingUpgrades,
                _ => _myHordesFetcherService.GetBuildingUpgrades())!;
        }

        /// <summary>Balise forum des objets qui en ont une, par uid, statique (fichier de l'extracteur).</summary>
        [HttpGet]
        [Route("ItemEmotes")]
        public ActionResult<Dictionary<string, string>> GetItemEmotes()
        {
            return _cache.GetOrCreate(ReferentialCacheKeys.ItemEmotes,
                _ => _myHordesFetcherService.GetItemEmotes())!;
        }

        [HttpGet]
        [Route("Map")]
        [TypeFilter(typeof(ETagCacheFilter), Arguments = new object[] { ETagResource.Map, "townId" })]
        public ActionResult<MyHordesOptimizerMapDto> GetMap(int? townId, int? versionId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }

            var map = _myHordesFetcherService.GetMap(townId.Value, versionId);
            // Sans version, une ville inconnue reste servie en 204 (null), comme avant l'historique.
            return map is null && versionId.HasValue ? NotFound() : map!;
        }

        [HttpGet]
        [Route("Map/Versions")]
        [Authorize]
        [TypeFilter(typeof(ETagCacheFilter), Arguments = new object[] { ETagResource.Map, "townId" })]
        public ActionResult<List<MapVersionDto>> GetMapVersions(int? townId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            return _myHordesFetcherService.GetMapVersions(townId.Value);
        }

        [HttpGet]
        [Route("MapDigs")]
        [TypeFilter(typeof(ETagCacheFilter), Arguments = new object[] { ETagResource.MapDigs, "townId" })]
        public ActionResult<IEnumerable<MyHordesOptimizerMapDigDto>> GetMapDigs(int? townId, int? versionId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }

            var digs = _myHordesFetcherService.GetMapDigs(townId.Value, versionId);
            return digs is null ? NotFound() : digs.ToList();
        }


        /// <summary>
        /// Jeton obligatoire : l'auteur est celui du jeton (le userId de query, autrefois recopié dans
        /// UserInfoProvider sans vérification, est ignoré), et le service vérifie qu'il est citoyen de la
        /// ville et que les cases en font partie.
        /// </summary>
        [HttpPost]
        [Route("MapDigs")]
        [Authorize]
        public ActionResult<List<MyHordesOptimizerMapDigDto>> CreaterOrUpdateMapDig([FromQuery] int? townId,
            [FromBody] List<MyHordesOptimizerMapDigDto> requests)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }

            if (requests == null || !requests.Any())
            {
                return BadRequest($"{nameof(requests)} cannot be empty");
            }

            var dto = _myHordesFetcherService.CreateOrUpdateMapDigs(townId.Value, UserInfoProvider.UserId, requests);
            return Ok(dto);
        }

        [HttpDelete]
        [Route("MapDigs")]
        [Authorize]
        public ActionResult<LastUpdateInfoDto> CreaterOrUpdateMapDig([FromQuery] int? idCell, [FromQuery] int? diggerId,
            [FromQuery] int? day)
        {
            if (!idCell.HasValue)
            {
                return BadRequest($"{nameof(idCell)} cannot be empty");
            }

            if (!diggerId.HasValue)
            {
                return BadRequest($"{nameof(diggerId)} cannot be empty");
            }

            if (!day.HasValue)
            {
                return BadRequest($"{nameof(day)} cannot be empty");
            }

            _myHordesFetcherService.DeleteMapDigs(idCell.Value, diggerId.Value, day.Value);
            return Ok();
        }

        [HttpGet]
        [Route("Gazette")]
        [Authorize]
        public ActionResult<List<TownGazetteDayDto>> GetGazette(int? townId)
        {
            if (!townId.HasValue)
            {
                return BadRequest($"{nameof(townId)} cannot be empty");
            }
            return _myHordesFetcherService.GetGazette(townId.Value);
        }
    }
}
