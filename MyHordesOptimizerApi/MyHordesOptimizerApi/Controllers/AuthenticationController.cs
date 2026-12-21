using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Attributes;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Authentication;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using System.Net;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Controllers
{
    [ApiController]
    [Route("Authentication")]
    public class AuthenticationController : AbstractMyHordesOptimizerControllerBase
    {
        private readonly IAuthenticationService _authenticationService;
        private readonly IMyHordesFetcherService _myHordesFetcherService;
        private readonly ITokenRateLimiter _tokenRateLimiter;
        private readonly IAuthenticationConfiguration _authenticationConfiguration;

        public AuthenticationController(ILogger<AuthenticationController> logger,
            IAuthenticationService authenticationService,
            IMyHordesFetcherService myHordesFetcherService,
            ITokenRateLimiter tokenRateLimiter,
            IAuthenticationConfiguration authenticationConfiguration,
            IUserInfoProvider userKeyProvider) : base(logger, userKeyProvider)
        {
            _authenticationService = authenticationService;
            _myHordesFetcherService = myHordesFetcherService;
            _tokenRateLimiter = tokenRateLimiter;
            _authenticationConfiguration = authenticationConfiguration;
        }

        /// <summary>
        /// POST équivalent de <see cref="GetToken"/> : le GET expose userKey en clair dans la query
        /// string (logs d'accès, historique navigateur, Referer), un anti-pattern pour un secret. Le
        /// GET reste disponible pour compat avec les scripts tiers déjà en place.
        /// </summary>
        [HttpPost]
        [Route("Token")]
        public Task<ActionResult<AuthenticationResponseDto>> PostToken([FromBody] TokenRequestDto request)
        {
            return GetToken(request?.UserKey ?? string.Empty);
        }

        [HttpGet]
        [Route("Token")]
        public async Task<ActionResult<AuthenticationResponseDto>> GetToken(string userKey)
        {
            if (string.IsNullOrWhiteSpace(userKey))
            {
                return BadRequest($"{nameof(userKey)} cannot be empty");
            }
            // Retiré temporairement (incident prod 2026-09-09) : l'addon appelle cette route à chaque
            // chargement de page, sans throttle client (voir token.ts, authenticateOnScriptLoad) — un
            // quota par userKey de 10/60min y était systématiquement atteint en quelques minutes de jeu
            // et bloquait tout le monde sans retour possible avant la fin de la fenêtre. À refaire
            // partitionné autrement (IP, ou échecs seulement) avant de le remettre.
            // if (!_tokenRateLimiter.TryAcquire(userKey))
            // {
            //     return StatusCode((int)HttpStatusCode.TooManyRequests);
            // }
            UserInfoProvider.UserKey = userKey;
            SimpleMeDto? simpleMe;
            try
            {
                simpleMe = await _myHordesFetcherService.GetSimpleMeAsync();
            }
            catch (MyHordesApiException e) when (e.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.ServiceUnavailable)
            {
                // Résolution SERVEUR uniquement, depuis le userKey SOUMIS dans cette requête (jamais
                // une valeur fournie par le client — voir C2, revue finale du chantier). Rien en cache
                // pour ce userKey (premier appel de la session, ou clé jamais vue) : rien à servir.
                simpleMe = _myHordesFetcherService.BuildSimpleMeFromDbByUserKey(userKey);
                if (simpleMe == null)
                {
                    throw;
                }
            }
            var token = _authenticationService.CreateToken(simpleMe, userKey);
            return new AuthenticationResponseDto()
            {
                SimpleMe = simpleMe,
                Token = token
            };
        }

        [HttpPost]
        [Route("ExternalLogin")]
        [AllowExternalAccess]
        public async Task<ActionResult<AuthenticationResponseDto>> PostExternalLogin([FromForm] string key)
        {
            if (string.IsNullOrWhiteSpace(key))
            {
                return BadRequest($"{nameof(key)} cannot be empty");
            }
            
            return Redirect($"{_authenticationConfiguration.FrontendUrl}/login?token={System.Uri.EscapeDataString(key)}");
        }
    }
}
