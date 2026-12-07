using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map
{
    /// <summary>Zones d'âmes réduites par les observations du sol, et cases où une âme a été observée.</summary>
    public class SoulZonesDto
    {
        public List<SoulZoneDto> Zones { get; set; } = new();
        public List<SoulZoneAnchorDto> FoundCells { get; set; } = new();
    }
}
