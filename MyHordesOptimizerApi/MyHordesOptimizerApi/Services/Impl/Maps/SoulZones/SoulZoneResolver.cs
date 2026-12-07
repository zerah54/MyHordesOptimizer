using System;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Maps.SoulZones
{
    /// <summary>Zone d'âmes vue par le chaman : carré dont la case marquée est (X, Y), créée à CreatedAt.</summary>
    public record SoulZoneAnchor(int X, int Y, DateTime CreatedAt);

    /// <summary>Observation du sol d'une case : date de dernière mise à jour et présence d'une âme.</summary>
    public record SoulCellState(DateTime? FloorUpdatedAt, bool HasSoul);

    /// <summary>Zone réduite : cases restantes, la case marquée étant (X, Y).</summary>
    public record ResolvedSoulZone(int X, int Y, IReadOnlyList<(int X, int Y)> Cells);

    /// <summary>Zones restantes et cases où une âme a été observée.</summary>
    public record ResolvedSoulZones(IReadOnlyList<ResolvedSoulZone> Zones, IReadOnlyList<(int X, int Y)> FoundCells);

    /// <summary>Réduit les zones d'âmes avec les observations du sol des cases.</summary>
    public static class SoulZoneResolver
    {
        /// <summary>Cases du carré d'une zone marquée en (x, y) : {x-1, x} x {y-1, y}.</summary>
        public static IReadOnlyList<(int X, int Y)> Square(int x, int y)
            => new[] { (x - 1, y - 1), (x, y - 1), (x - 1, y), (x, y) };

        /// <summary>
        /// Écarte les cases mises à jour après la création de la zone sans âme, repère les âmes trouvées
        /// et localise une zone sur ses cases trouvées couvertes par elle seule. Les zones vides sont omises.
        /// </summary>
        public static ResolvedSoulZones Resolve(
            IReadOnlyList<SoulZoneAnchor> zones,
            IReadOnlyDictionary<(int X, int Y), SoulCellState> cells)
        {
            var remaining = zones
                .Select(z => (Zone: z, Cells: Square(z.X, z.Y)
                    .Where(c => cells.TryGetValue(c, out var s) && !(s.FloorUpdatedAt > z.CreatedAt && !s.HasSoul))
                    .ToList()))
                .Where(z => z.Cells.Count > 0)
                .ToList();

            var coverage = remaining.SelectMany(z => z.Cells).GroupBy(c => c).ToDictionary(g => g.Key, g => g.Count());
            var found = coverage.Keys.Where(c => cells[c].HasSoul).OrderBy(c => c.Y).ThenBy(c => c.X).ToList();

            var resolved = remaining.Select(z =>
            {
                var alone = z.Cells.Where(c => cells[c].HasSoul && coverage[c] == 1).ToList();
                return new ResolvedSoulZone(z.Zone.X, z.Zone.Y, alone.Count > 0 ? alone : z.Cells);
            }).ToList();

            return new ResolvedSoulZones(resolved, found);
        }
    }
}
