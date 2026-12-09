using FluentAssertions;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Nightwatch
{
    /// <summary>Chantiers d'un jour passé relus dans la gazette du lendemain.</summary>
    public class NightwatchPastBuildingsTests
    {
        [Fact]
        public void ListeEnregistree_ChantiersEtNiveauDuCheminDeRonde()
        {
            var past = NightwatchPastBuildings.FromGazette("[\"small_round_path_#00\",\"small_watchmen_#00\"]", "{\"small_round_path_#00\":2}");

            past!.BuiltUids.Should().Equal("small_round_path_#00", "small_watchmen_#00");
            past.RoundPathLevel.Should().Be(2);
        }

        [Fact]
        public void CheminDeRondeSansEvolution_Niveau0()
        {
            NightwatchPastBuildings.FromGazette("[\"small_round_path_#00\"]", "{}")!.RoundPathLevel.Should().Be(0);
        }

        [Fact]
        public void GazetteSansListe_Null() => NightwatchPastBuildings.FromGazette(null, "{}").Should().BeNull();
    }
}
