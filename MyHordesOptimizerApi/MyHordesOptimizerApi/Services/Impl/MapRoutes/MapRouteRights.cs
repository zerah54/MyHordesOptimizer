using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Models.Expeditions;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.MapRoutes
{
    /// <summary>Droits d'un utilisateur sur un tracé, hors règles de ville et de jour (cf. MapRouteService.CanEdit).</summary>
    public static class MapRouteRights
    {
        /// <summary>Prêt : une des expéditions liées l'est (parties et expéditions chargées), sinon l'état propre du tracé.</summary>
        public static bool IsReady(MapRoute route)
        {
            return route.ExpeditionParts.Count > 0
                ? route.ExpeditionParts.Any(part => part.IdExpeditionNavigation?.State == ExpeditionConstants.ExpeditionStateReady)
                : route.IsReady;
        }

        /// <summary>Auteur, tracé lié à une expédition, ou tracé prêt de toute la ville ou dont l'utilisateur est un citoyen autorisé (MapRouteShares chargées).</summary>
        public static bool IsVisible(MapRoute route, int userId)
        {
            return route.IdAuthor == userId
                || route.ExpeditionParts.Count > 0
                || (route.IsReady && (!route.IsPrivate || route.MapRouteShares.Any(share => share.IdUser == userId)));
        }

        /// <summary>L'utilisateur peut changer le tracé : il en est l'auteur, ou le tracé est modifiable par tous ceux qui le voient.</summary>
        public static bool IsAuthorOrEditableByAll(MapRoute route, int userId)
        {
            return route.IsEditableByAll || route.IdAuthor == userId;
        }
    }
}
