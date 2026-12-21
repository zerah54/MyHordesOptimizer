using Microsoft.AspNetCore.Mvc.Filters;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Controllers.ActionFillters
{
    /// <summary>
    /// <see cref="ETagCacheFilter"/> d'une action qui refuse un userId de requête différent de celui du jeton :
    /// la version n'est pas calculée pour une requête que l'action va rejeter (anonyme ou userId usurpé).
    /// </summary>
    public sealed class OwnUserETagCacheFilter : ETagCacheFilter
    {
        private readonly string _userIdParamName;

        public OwnUserETagCacheFilter(ETagResource resource, string idParamName, string userIdParamName,
            IETagVersionService versionService, IUserInfoProvider userInfoProvider)
            : base(resource, idParamName, versionService, userInfoProvider)
        {
            _userIdParamName = userIdParamName;
        }

        protected override bool IsRequestRefused(ActionExecutingContext context)
        {
            return UserInfoProvider.UserId == 0
                || !context.ActionArguments.TryGetValue(_userIdParamName, out var raw)
                || raw is not int userId
                || userId != UserInfoProvider.UserId;
        }
    }
}
