using System;
using System.Collections.Generic;
using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.Services.Impl.Maps.SoulZones;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Maps
{
    /// <summary>Réduction des zones d'âmes (carrés 2x2) par les observations du sol.</summary>
    public class SoulZoneResolverTests
    {
        private static readonly DateTime Created = new(2026, 12, 5, 10, 0, 0);

        private static Dictionary<(int X, int Y), SoulCellState> Map(int x, int y, SoulCellState state)
        {
            var map = new Dictionary<(int X, int Y), SoulCellState>();
            foreach (var cell in SoulZoneResolver.Square(x, y))
            {
                map[cell] = state;
            }
            return map;
        }

        private static SoulCellState Seen(DateTime? at, bool soul = false) => new(at, soul);

        [Fact]
        public void Square_IsMarkedCellLeftTopAndTopLeft()
        {
            SoulZoneResolver.Square(5, 7).Should().BeEquivalentTo(new[] { (4, 6), (5, 6), (4, 7), (5, 7) });
        }

        [Fact]
        public void CellUpdatedBeforeZone_IsKept()
        {
            var map = Map(5, 7, Seen(Created.AddMinutes(-1)));

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Single().Cells.Should().HaveCount(4);
        }

        [Fact]
        public void CellUpdatedAfterZone_WithoutSoul_IsEliminated()
        {
            var map = Map(5, 7, Seen(Created.AddMinutes(-1)));
            map[(4, 6)] = Seen(Created.AddMinutes(1));

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Single().Cells.Should().BeEquivalentTo(new[] { (5, 6), (4, 7), (5, 7) });
        }

        [Fact]
        public void CellWithoutFloorDate_IsKept()
        {
            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, Map(5, 7, Seen(null)));

            result.Zones.Single().Cells.Should().HaveCount(4);
        }

        [Fact]
        public void EliminatedCell_LeavesAllCoveringZones()
        {
            var map = Map(5, 7, Seen(null));
            foreach (var c in SoulZoneResolver.Square(6, 7))
            {
                map[c] = Seen(null);
            }
            map[(5, 7)] = Seen(Created.AddMinutes(1));

            var result = SoulZoneResolver.Resolve(
                new[] { new SoulZoneAnchor(5, 7, Created), new SoulZoneAnchor(6, 7, Created) }, map);

            result.Zones.Should().HaveCount(2);
            result.Zones.Should().OnlyContain(z => !z.Cells.Any(c => c.X == 5 && c.Y == 7));
        }

        [Fact]
        public void CellWithSoul_IsFoundAndKeptInAllCoveringZones()
        {
            var map = Map(5, 7, Seen(null));
            foreach (var c in SoulZoneResolver.Square(6, 7))
            {
                map[c] = Seen(null);
            }
            map[(5, 7)] = Seen(Created.AddMinutes(1), soul: true);

            var result = SoulZoneResolver.Resolve(
                new[] { new SoulZoneAnchor(5, 7, Created), new SoulZoneAnchor(6, 7, Created) }, map);

            result.FoundCells.Should().BeEquivalentTo(new[] { (5, 7) });
            result.Zones.Should().HaveCount(2);
            result.Zones.Should().OnlyContain(z => z.Cells.Any(c => c.X == 5 && c.Y == 7) && z.Cells.Count == 4);
        }

        [Fact]
        public void CellWithSoul_CoveredByOneZone_LocalizesZone()
        {
            var map = Map(5, 7, Seen(null));
            map[(4, 6)] = Seen(Created.AddMinutes(1), soul: true);

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.FoundCells.Should().BeEquivalentTo(new[] { (4, 6) });
            result.Zones.Single().Cells.Should().BeEquivalentTo(new[] { (4, 6) });
        }

        [Fact]
        public void ZoneCoveringTwoFoundCellsEachCoveredOnlyByIt_LocalizesToBoth()
        {
            var map = Map(5, 7, Seen(null));
            map[(4, 6)] = Seen(null, soul: true);
            map[(5, 7)] = Seen(null, soul: true);

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Single().Cells.Should().BeEquivalentTo(new[] { (4, 6), (5, 7) });
        }

        [Fact]
        public void ZoneWithNoCell_IsOmitted()
        {
            var map = Map(5, 7, Seen(Created.AddMinutes(1)));

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Should().BeEmpty();
        }

        [Fact]
        public void CellOutsideMap_IsNotInZone()
        {
            var map = Map(5, 7, Seen(null));
            map.Remove((4, 6));

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Single().Cells.Should().BeEquivalentTo(new[] { (5, 6), (4, 7), (5, 7) });
        }

        [Fact]
        public void CellUpdatedAtSameTimeAsZone_IsKept()
        {
            var map = Map(5, 7, Seen(Created));

            var result = SoulZoneResolver.Resolve(new[] { new SoulZoneAnchor(5, 7, Created) }, map);

            result.Zones.Single().Cells.Should().HaveCount(4);
        }

        [Fact]
        public void PartialOverlap_ZoneWithOwnFoundCell_LocalizesOnlyThatZone()
        {
            var map = Map(5, 7, Seen(null));
            foreach (var c in SoulZoneResolver.Square(6, 7))
            {
                map[c] = Seen(null);
            }
            map[(4, 6)] = Seen(null, soul: true);
            map[(5, 6)] = Seen(null, soul: true);

            var result = SoulZoneResolver.Resolve(
                new[] { new SoulZoneAnchor(5, 7, Created), new SoulZoneAnchor(6, 7, Created) }, map);

            result.Zones.Single(z => z.X == 5).Cells.Should().BeEquivalentTo(new[] { (4, 6) });
            result.Zones.Single(z => z.X == 6).Cells.Should().HaveCount(4);
        }
    }
}
