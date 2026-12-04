using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Maps.History
{
    /// <summary>Règles pures de compactage et de visibilité des versions de la carte.</summary>
    public class MapHistoryRulesTests
    {
        private static VersionRef V(int id, int day) => new VersionRef(id, day);

        [Fact]
        public void VersionsToPurge_GardeLaDerniereDeChaqueJourEcoule()
        {
            MapHistoryRules.VersionsToPurge(new[] { V(1, 2), V(2, 2), V(3, 3), V(4, 3), V(5, 4) }, 4)
                .Should().BeEquivalentTo(new[] { 1, 3 });
        }

        [Fact]
        public void VersionsToPurge_NeToucheJamaisUnJourSuperieurOuEgal()
        {
            MapHistoryRules.VersionsToPurge(new[] { V(1, 5), V(2, 5) }, 3).Should().BeEmpty();
        }

        [Fact]
        public void VisibleVersions_JoursEcoulesUneSeule_JourCourantToutes()
        {
            MapHistoryRules.VisibleVersions(new[] { V(1, 2), V(2, 2), V(3, 3), V(4, 3) })
                .Select(v => v.Id).Should().Equal(2, 3, 4);
        }

        [Fact]
        public void VisibleVersions_Vide()
        {
            MapHistoryRules.VisibleVersions(new VersionRef[0]).Should().BeEmpty();
        }
    }
}
