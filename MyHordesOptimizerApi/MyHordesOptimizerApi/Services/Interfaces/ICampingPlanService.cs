using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    /// <summary>
    /// Simulations de camping massif d'une ville, chacune avec un plan par jour ; une seule est retenue. Les nuits passées, figées,
    /// sont celles de la simulation retenue ce jour-là : elles comptent pour toutes. Chaque modification ne porte que sur ce qu'elle
    /// change (un lieu, un campeur) : plusieurs personnes préparent le même plan sans s'écraser. Toutes lèvent
    /// <see cref="Exceptions.MhoForbiddenException"/> sans les droits, <see cref="Exceptions.MhoNotFoundException"/> si leur cible
    /// n'existe plus et <see cref="Exceptions.MhoTechnicalException"/> si la requête est invalide ou porte sur un jour passé.
    /// </summary>
    public interface ICampingPlanService
    {
        /// <summary>Simulations et plans de la ville ; rien (Access.IsCitizen=false) pour qui n'est pas citoyen.</summary>
        /// <param name="mapId">MapId envoyé par le client (résolu ici).</param>
        Task<CampingPlansDto> GetPlansAsync(int mapId);

        /// <summary>Crée une simulation sans nuit, retenue si la ville n'en a pas d'autre.</summary>
        Task<CampingSimulationDto> CreateSimulationAsync(int mapId, CampingSimulationRequestDto request);

        Task<CampingSimulationDto> RenameSimulationAsync(int mapId, int simulationId, CampingSimulationRequestDto request);

        /// <summary>Copie une simulation et ses nuits à partir du jour courant ; la copie n'est pas retenue.</summary>
        Task<CampingSimulationDto> DuplicateSimulationAsync(int mapId, int simulationId, CampingSimulationRequestDto request);

        /// <summary>Retient une simulation pour la ville à partir du jour courant ; les nuits passées ne changent pas.</summary>
        Task<CampingSimulationDto> RetainSimulationAsync(int mapId, int simulationId);

        /// <summary>Supprime une simulation et ses nuits, sauf les nuits passées retenues ; refusé si elle est retenue.</summary>
        Task DeleteSimulationAsync(int mapId, int simulationId);

        /// <summary>Calcul d'une nuit (lecture BDD seule).</summary>
        Task<CampingNightDto> GetNightAsync(int mapId, int simulationId, int day);

        /// <summary>Propose améliorations, objets de défense, tombes et objets de camping pour la nuit, sans rien enregistrer.</summary>
        Task<CampingSuggestionDto> SuggestAsync(int mapId, int simulationId, int day, CampingSuggestionRequestDto request);

        /// <summary>
        /// Enregistre d'un bloc l'équipement de plusieurs lieux ; lève <see cref="Exceptions.MhoConflictException"/> si le plan n'est plus
        /// à la version donnée.
        /// </summary>
        Task<CampingDayDto> SaveEquipmentAsync(int mapId, int simulationId, int day, CampingEquipmentRequestDto request);

        /// <summary>
        /// Crée le plan d'un jour, vide ou d'après celui de <paramref name="sourceDay"/> : lieux, campeurs vivants, ordre et tombes
        /// sont repris, pas les aménagements ni les consignes. Lève <see cref="Exceptions.MhoConflictException"/> si le jour a déjà son plan.
        /// </summary>
        Task<CampingDayDto> CreatePlanAsync(int mapId, int simulationId, int day, int? sourceDay);

        Task DeletePlanAsync(int mapId, int simulationId, int day);

        Task<CampingDayDto> SaveSettingsAsync(int mapId, int simulationId, int day, CampingSettingsRequestDto request);

        /// <summary>Ajoute (sans Id) ou modifie un lieu ; ses campeurs sont gardés, même si la case change.</summary>
        Task<CampingDayDto> SaveSpotAsync(int mapId, int simulationId, int day, CampingSpotRequestDto request);

        Task<CampingDayDto> DeleteSpotAsync(int mapId, int simulationId, int day, int spotId);

        /// <summary>Place un citoyen dans un lieu (il quitte celui où il était) et enregistre ses réglages.</summary>
        Task<CampingDayDto> SaveCamperAsync(int mapId, int simulationId, int day, int userId, CampingCamperRequestDto request);

        Task<CampingDayDto> DeleteCamperAsync(int mapId, int simulationId, int day, int userId);

        /// <summary>Range les campeurs d'un lieu ; lève <see cref="Exceptions.MhoConflictException"/> si la liste n'est plus celle du lieu.</summary>
        Task<CampingDayDto> SaveOrderAsync(int mapId, int simulationId, int day, int spotId, CampingOrderRequestDto request);
    }
}
