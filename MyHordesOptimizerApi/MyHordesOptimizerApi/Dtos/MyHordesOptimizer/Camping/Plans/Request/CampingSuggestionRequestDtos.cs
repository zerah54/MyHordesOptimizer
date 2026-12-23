using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request
{
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum CampingSuggestionGoal
    {
        /// <summary>Tout le monde à son plafond, pour le moins de PA.</summary>
        Night,
        /// <summary>De même, puis chaque case montée à 10,8 améliorations.</summary>
        NextNights
    }

    /// <summary>Ce qu'il faut proposer, et les limites de toute la nuit, lieux non concernés compris.</summary>
    public class CampingSuggestionRequestDto
    {
        public CampingSuggestionGoal Goal { get; set; }
        /// <summary>Seul lieu concerné ; null = tous ceux qui ne sont pas prêts.</summary>
        public int? SpotId { get; set; }
        /// <summary>Objets de défense à ne pas dépasser.</summary>
        public int DefenseObjects { get; set; }
        /// <summary>Objets de camping à ne pas dépasser.</summary>
        public int CampItems { get; set; }
        /// <summary>Objets de camping qu'un campeur peut porter.</summary>
        public int CampItemsPerCamper { get; set; }
        /// <summary>PA à ne pas dépasser ; null = sans limite.</summary>
        public int? ActionPoints { get; set; }
    }

    /// <summary>Équipement de plusieurs lieux à enregistrer d'un bloc.</summary>
    public class CampingEquipmentRequestDto
    {
        /// <summary>Version du plan attendue.</summary>
        public int Version { get; set; }
        public List<CampingSpotEquipmentRequestDto> Spots { get; set; } = new();
    }

    public class CampingSpotEquipmentRequestDto : CampingSpotEquipmentDto
    {
        /// <summary>Nouvelles consignes du lieu.</summary>
        public string? Instructions { get; set; }
    }
}
