using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request
{
    public class CampingSimulationRequestDto
    {
        public string? Name { get; set; }
    }

    /// <summary>Hypothèses de la nuit.</summary>
    public class CampingSettingsRequestDto
    {
        /// <inheritdoc cref="CampingPlanContentDto.Phare"/>
        public bool? Phare { get; set; }
        /// <inheritdoc cref="CampingPlanContentDto.Devastated"/>
        public bool? Devastated { get; set; }
        public bool Night { get; set; }
    }

    /// <summary>Lieu sans ses campeurs, qui se placent un par un.</summary>
    public class CampingSpotRequestDto
    {
        /// <summary>Null = ajout.</summary>
        public int? Id { get; set; }
        public int X { get; set; }
        public int Y { get; set; }
        public string? Label { get; set; }
        public bool IsDone { get; set; }
        public int? PreviousImprovement { get; set; }
        public int Improvements { get; set; }
        public int DefenseObjects { get; set; }
        public int? Zombies { get; set; }
        public string? Instructions { get; set; }
    }

    /// <summary>Place et réglages d'un campeur.</summary>
    public class CampingCamperRequestDto
    {
        public int SpotId { get; set; }
        /// <summary>Rang dans le lieu, à partir de 0 ; null = garder sa place, ou se cacher en dernier dans un nouveau lieu.</summary>
        public int? Rank { get; set; }
        public bool Tomb { get; set; }
        public int? Objects { get; set; }
        public bool? Vest { get; set; }
        public string? Instructions { get; set; }
    }

    public class CampingOrderRequestDto
    {
        /// <summary>Tous les campeurs du lieu, du premier caché au dernier.</summary>
        public List<int> UserIds { get; set; } = new();
    }
}
