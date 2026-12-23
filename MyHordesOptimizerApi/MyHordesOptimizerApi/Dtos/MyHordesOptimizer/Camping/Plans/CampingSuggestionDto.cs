using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans
{
    /// <summary>Équipement proposé pour une nuit ; rien n'est enregistré.</summary>
    public class CampingSuggestionDto
    {
        /// <summary>Version du plan dont part la proposition.</summary>
        public int Version { get; set; }
        /// <summary>Lieux concernés.</summary>
        public List<CampingSpotEquipmentDto> Spots { get; set; } = new();
        /// <summary>Calcul de la nuit avec la proposition.</summary>
        public CampingNightDto Night { get; set; } = new();
    }

    /// <summary>Aménagements d'un lieu, tombes et objets de camping de ses campeurs.</summary>
    public class CampingSpotEquipmentDto
    {
        public int SpotId { get; set; }
        /// <inheritdoc cref="CampingSpotDto.Improvements"/>
        public int Improvements { get; set; }
        /// <inheritdoc cref="CampingSpotDto.DefenseObjects"/>
        public int DefenseObjects { get; set; }
        public List<CampingCamperEquipmentDto> Campers { get; set; } = new();
    }

    public class CampingCamperEquipmentDto
    {
        public int UserId { get; set; }
        public bool Tomb { get; set; }
        /// <inheritdoc cref="CampingSpotCamperDto.Objects"/>
        public int? Objects { get; set; }
    }
}
