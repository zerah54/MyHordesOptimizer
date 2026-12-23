using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Providers.Interfaces;

namespace MyHordesOptimizerApi.Controllers.Abstract
{
    [ApiController]
    [Route("[controller]")]
    public class AbstractMyHordesOptimizerControllerBase : ControllerBase
    {
        protected readonly IUserInfoProvider UserInfoProvider;
        protected readonly ILogger<AbstractMyHordesOptimizerControllerBase> Logger;

        public AbstractMyHordesOptimizerControllerBase(ILogger<AbstractMyHordesOptimizerControllerBase> logger,
            IUserInfoProvider userInfoProvider)
        {
            UserInfoProvider = userInfoProvider;
            Logger = logger;
        }

        /// <summary>400 d'une requête invalide : détail au log, message traduit au joueur.</summary>
        protected BadRequestObjectResult InvalidRequest(MhoTechnicalException exception)
        {
            Logger.LogInformation("{Message}", exception.Message);
            return BadRequest((exception.PlayerMessage ?? PlayerMessages.InvalidRequest).For(Request));
        }

    }
}
