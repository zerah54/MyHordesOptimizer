using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map
{
    /// <summary>Zone d'âmes marquée en (X, Y) et cases qui lui restent possibles (coordonnées absolues).</summary>
    public class SoulZoneDto
    {
        public int X { get; set; }
        public int Y { get; set; }
        public List<SoulZoneAnchorDto> Cells { get; set; } = new();
    }
}
