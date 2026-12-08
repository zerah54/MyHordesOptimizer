using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch.Request;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    /// <summary>Propositions de plan de veille par ville et par jour.</summary>
    public interface INightwatchPlanService
    {
        /// <summary>Propositions ; rien (Access.IsCitizen=false) pour qui n'est pas citoyen de la ville.</summary>
        /// <param name="mapId">MapId envoyé par le client (résolu ici).</param>
        Task<NightwatchPlansDto> GetPlansAsync(int mapId);

        /// <summary>
        /// Crée (sans Id) ou modifie une proposition. Lève <see cref="Exceptions.MhoForbiddenException"/> sans les droits ou
        /// pour une proposition d'une autre ville, <see cref="Exceptions.MhoConflictException"/> si la version est périmée,
        /// <see cref="Exceptions.MhoTechnicalException"/> si la requête est invalide.
        /// </summary>
        Task<NightwatchPlanDto> SavePlanAsync(int mapId, NightwatchPlanRequestDto request);

        /// <summary>Inscrit (vierge) ou retire un veilleur d'une proposition ; sans changement, rien n'est écrit. Refusé pour un jour passé.</summary>
        Task<NightwatchPlanDto> SetWatcherAsync(int mapId, int planId, int userId, bool enrolled);

        /// <summary>État réel de la ville (lecture BDD seule) pour planifier la veille du jour <paramref name="day"/> ; vide pour un non-citoyen.</summary>
        Task<NightwatchStateDto> GetStateAsync(int mapId, int day);

        /// <summary>Supprime une proposition, sauf la dernière de son jour dans son scénario ou une effective d'un jour passé ; si elle était retenue, la plus ancienne restante le devient.</summary>
        Task DeletePlanAsync(int mapId, int planId);

        /// <summary>Retient un scénario pour la ville : ses propositions retenues deviennent effectives à partir du jour courant.</summary>
        Task<NightwatchSimulationDto> RetainSimulationAsync(int mapId, int simulationId);

        /// <summary>
        /// Crée (sans Id) un scénario et une proposition retenue par jour, du jour courant au dernier jour (retenu pour la ville s'il est le premier) ;
        /// ou le modifie (version obligatoire) : allonger crée les jours manquants, raccourcir supprime les propositions au-delà.
        /// </summary>
        Task<NightwatchSimulationDto> SaveSimulationAsync(int mapId, NightwatchSimulationRequestDto request);

        /// <summary>Copie un scénario, ses propositions des jours non passés et leurs étoiles ; la copie n'est pas retenue pour la ville.</summary>
        Task<NightwatchSimulationDto> DuplicateSimulationAsync(int mapId, int simulationId, string name);

        /// <summary>Supprime un scénario et ses propositions ; refusé s'il est retenu ou porte une proposition effective d'un jour passé.</summary>
        Task DeleteSimulationAsync(int mapId, int simulationId);
    }
}
