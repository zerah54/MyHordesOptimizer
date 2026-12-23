using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    /// <summary>Diffuse aux clients de la ville les changements des plans de camping ; <c>exceptConnectionId</c> exclut l'auteur.</summary>
    public interface ICampingPlanBroadcaster
    {
        Task DaySavedAsync(int mapId, CampingDayDto day, string? exceptConnectionId);
        Task DayDeletedAsync(int mapId, CampingDeletedDayDto day, string? exceptConnectionId);
        /// <summary>Simulation créée, renommée, retenue ou supprimée : les plans sont à relire.</summary>
        Task SimulationsChangedAsync(int mapId, string? exceptConnectionId);
    }
}
