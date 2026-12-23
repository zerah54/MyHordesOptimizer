using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans
{
    public class CampingPlanDto
    {
        public int Id { get; set; }
        /// <summary>Null = nuit passée dont la simulation a été supprimée.</summary>
        public int? SimulationId { get; set; }
        public int Day { get; set; }
        public int Version { get; set; }
        public CampingPlanContentDto Content { get; set; } = new();
        public LastUpdateInfoDto? LastUpdateInfo { get; set; }
    }

    public class CampingPlanAccessDto
    {
        public bool IsCitizen { get; set; }
        /// <summary>Citoyen d'une ville non terminée.</summary>
        public bool CanEdit { get; set; }
    }

    public class CampingPlansDto
    {
        public CampingPlanAccessDto Access { get; set; } = new();
        /// <summary>Jour courant de la ville : les jours précédents ne se modifient plus.</summary>
        public int TownDay { get; set; }
        public List<CampingSimulationDto> Simulations { get; set; } = new();
        /// <summary>Nuits passées retenues, communes à toutes les simulations, puis celles de chaque simulation à partir du jour courant.</summary>
        public List<CampingPlanDto> Plans { get; set; } = new();
    }

    public class CampingSimulationDto
    {
        public int Id { get; set; }
        public string Name { get; set; } = string.Empty;
        /// <summary>Simulation retenue pour la ville.</summary>
        public bool IsRetained { get; set; }
    }

    /// <summary>Nuit supprimée d'une simulation.</summary>
    public class CampingDeletedDayDto
    {
        public int SimulationId { get; set; }
        public int Day { get; set; }
    }

    /// <summary>Plan d'un jour et son calcul, renvoyés après chaque modification.</summary>
    public class CampingDayDto
    {
        public CampingPlanDto Plan { get; set; } = new();
        public CampingNightDto Night { get; set; } = new();
    }
}
