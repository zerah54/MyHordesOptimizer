using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Models;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi
{
    public partial class MhoContext : DbContext
    {
        /// <summary>
        /// Sac d'expédition avec ses objets et ses citoyens (et leur expédition), lu en async : les appelants
        /// tiennent un verrou de ville, un <c>Single()</c> synchrone y immobiliserait un thread du pool.
        /// </summary>
        public async Task<ExpeditionBag> GetExpeditionBagAsync(int idExpeditionBag)
        {
            return await ExpeditionBags.Where(bag => bag.IdExpeditionBag == idExpeditionBag)
                         .Include(bag => bag.ExpeditionBagItems)
                             .ThenInclude(bagItem => bagItem.IdItemNavigation)
                         .Include(bag => bag.ExpeditionCitizens)
                             .ThenInclude(citizen => citizen.IdExpeditionPartNavigation)
                                .ThenInclude(part => part!.IdExpeditionNavigation)
                         .SingleAsync();
        }

        public IQueryable<Expedition> GetTownExpeditionsByDay(int townId, int day)
        {
            return Expeditions.Where(expedition => expedition.IdTown == townId && expedition.Day == day)
                 .Include(expedition => expedition.ExpeditionParts)
                     .ThenInclude(part => part.IdExpeditionOrders)
                 .Include(expedition => expedition.ExpeditionParts)
                     .ThenInclude(part => part.ExpeditionCitizens)
                        .ThenInclude(expeditionCitizen => expeditionCitizen.IdExpeditionBagNavigation)
                          .ThenInclude(bag => bag!.ExpeditionBagItems)
                              .ThenInclude(bagItem => bagItem.IdItemNavigation)
                 .Include(expedition => expedition.ExpeditionParts)
                     .ThenInclude(part => part.ExpeditionCitizens)
                         .ThenInclude(expeditionCitizen => expeditionCitizen.ExpeditionOrders);
        }
    }
}
