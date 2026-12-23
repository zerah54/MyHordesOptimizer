using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    /// <summary>
    /// Suivi déclaratif des goules d'une ville. Lecture et écriture réservées aux citoyens de la ville : l'état goule est caché dans le jeu.
    /// Chaque écriture renvoie le suivi à jour, saisies des autres citoyens comprises.
    /// </summary>
    public interface IGhoulService
    {
        Task<GhoulTrackingDto> GetTrackingAsync(int mapId);

        Task<GhoulTrackingDto> SaveSettingsAsync(int mapId, GhoulSettingsDto settings);

        Task<GhoulTrackingDto> SaveGhoulAsync(int mapId, int userId, GhoulRequestDto request);

        Task<GhoulTrackingDto> DeleteGhoulAsync(int mapId, int userId);

        /// <summary>Remplace les repas d'une goule pour un jour.</summary>
        Task<GhoulTrackingDto> SaveMealsAsync(int mapId, int userId, int day, GhoulMealsRequestDto request);
    }
}
