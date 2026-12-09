using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Gazette;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Gazette
{
    public class GazetteTimelineTests
    {
        private static readonly List<GazetteCaptureRow> NoCaptures = new();
        private static readonly List<MapCellDigUpdate> NoRegens = new();
        private static readonly List<GazetteDeathRow> NoDeaths = new();

        private static GazetteCaptureRow Capture(int day, params (string uid, int level)[] levels)
            => new(day, null, null, null, levels.ToDictionary(l => l.uid, l => l.level));

        private static GazetteCaptureRow Built(int day, params string[] uids)
            => new(day, null, null, null, new Dictionary<string, int>(), uids);

        [Fact]
        public void Build_chantiers_construits_et_detruits_depuis_la_capture_precedente()
        {
            var captures = new List<GazetteCaptureRow> { Built(2, "wall", "pump"), Built(3, "wall", "tower") };

            var day3 = GazetteTimeline.Build(3, captures, NoRegens, NoDeaths, false).Single(d => d.Day == 3);

            day3.Built.Should().Equal("tower");
            day3.Destroyed.Should().Equal("pump");
        }

        [Fact]
        public void Build_liste_absente_d_un_cote_chantiers_inconnus()
        {
            var captures = new List<GazetteCaptureRow> { Capture(2), Built(3, "wall"), Built(4, "wall") };

            var days = GazetteTimeline.Build(4, captures, NoRegens, NoDeaths, false);

            days.Single(d => d.Day == 3).Built.Should().BeNull();
            days.Single(d => d.Day == 3).Destroyed.Should().BeNull();
            days.Single(d => d.Day == 4).Built.Should().BeEmpty();
        }

        [Theory]
        [InlineData(5, 6, 6)]
        [InlineData(5, 19, 6)]
        [InlineData(5, 1, 7)]
        [InlineData(0, 1, 2)]
        [InlineData(4, null, 6)]
        public void GazetteDayOfDeath_suit_la_regle_du_jeu(int survival, int? cause, int expected)
            => GazetteTimeline.GazetteDayOfDeath(survival, cause).Should().Be(expected);

        [Fact]
        public void Build_sans_donnee_liste_les_jours_2_au_jour_de_la_ville()
        {
            var days = GazetteTimeline.Build(4, NoCaptures, NoRegens, NoDeaths, false);

            days.Select(d => d.Day).Should().Equal(2, 3, 4);
            days.Should().OnlyContain(d => !d.Captured && d.Evolutions.Count == 0 && d.Deaths.Count == 0);
            GazetteTimeline.Build(1, NoCaptures, NoRegens, NoDeaths, false).Should().BeEmpty();
        }

        [Fact]
        public void Build_nuit_fatale_ajoute_le_jour_deduit_des_morts()
        {
            var cause = new CauseOfDeathDto { Dtype = 6 };
            var deaths = new List<GazetteDeathRow> { new(7, "Zed", 4, 6, cause) };

            var days = GazetteTimeline.Build(4, NoCaptures, NoRegens, deaths, false);

            days.Select(d => d.Day).Should().Equal(2, 3, 4, 5);
            var death = days.Last().Deaths.Should().ContainSingle().Subject;
            death.UserId.Should().Be(7);
            death.Name.Should().Be("Zed");
            death.CauseOfDeath.Should().BeSameAs(cause);
        }

        [Fact]
        public void Build_mort_en_journee_sans_nuit_ne_cree_pas_le_jour_suivant()
        {
            var deaths = new List<GazetteDeathRow> { new(7, "Zed", 4, 1, null) };

            var days = GazetteTimeline.Build(5, NoCaptures, NoRegens, deaths, false);

            days.Select(d => d.Day).Should().Equal(2, 3, 4, 5);
            days.SelectMany(d => d.Deaths).Should().BeEmpty();
        }

        [Fact]
        public void Build_ville_terminee_affiche_le_jour_de_la_mort()
        {
            var deaths = new List<GazetteDeathRow> { new(7, "Zed", 4, 1, null) };

            var days = GazetteTimeline.Build(5, NoCaptures, NoRegens, deaths, true);

            days.Select(d => d.Day).Should().Equal(2, 3, 4, 5, 6);
            days.Last().Deaths.Should().ContainSingle().Which.Name.Should().Be("Zed");
        }

        [Fact]
        public void Build_trie_les_morts_d_un_meme_jour_par_nom()
        {
            var deaths = new List<GazetteDeathRow> { new(1, "Zed", 4, 6, null), new(2, "Alice", 4, 6, null), new(3, "Bob", 4, 6, null) };

            var days = GazetteTimeline.Build(4, NoCaptures, NoRegens, deaths, false);

            days.Last().Deaths.Select(d => d.Name).Should().Equal("Alice", "Bob", "Zed");
        }

        [Fact]
        public void Build_evolution_par_difference_avec_la_capture_precedente()
        {
            var captures = new List<GazetteCaptureRow> { Capture(3, ("pump", 1)), Capture(4, ("workshop", 1), ("pump", 2)) };

            var days = GazetteTimeline.Build(4, captures, NoRegens, NoDeaths, false);

            var j4 = days.Single(d => d.Day == 4);
            j4.Evolutions.Select(e => (e.BuildingUid, e.Level)).Should().Equal(("pump", 2), ("workshop", 1));
            j4.EvolutionsSinceDay.Should().BeNull();
            days.Single(d => d.Day == 3).Evolutions.Should().BeEmpty();
        }

        [Fact]
        public void Build_evolution_apres_un_trou_indique_le_jour_de_depart()
        {
            var captures = new List<GazetteCaptureRow> { Capture(3, ("a", 1)), Capture(6, ("a", 2)) };

            var days = GazetteTimeline.Build(6, captures, NoRegens, NoDeaths, false);

            var j6 = days.Single(d => d.Day == 6);
            j6.Evolutions.Select(e => (e.BuildingUid, e.Level)).Should().Equal(("a", 2));
            j6.EvolutionsSinceDay.Should().Be(3);
            days.Where(d => d.Day is 4 or 5).Should().OnlyContain(d => !d.Captured);
        }

        [Fact]
        public void Build_ignore_les_baisses_de_niveau()
        {
            var captures = new List<GazetteCaptureRow> { Capture(3, ("a", 2)), Capture(4) };

            GazetteTimeline.Build(4, captures, NoRegens, NoDeaths, false).Single(d => d.Day == 4).Evolutions.Should().BeEmpty();
        }

        [Fact]
        public void Build_reprend_attaque_defense_eau_de_la_capture()
        {
            var captures = new List<GazetteCaptureRow> { new(5, 412, 455, 3, new Dictionary<string, int>()) };

            var j5 = GazetteTimeline.Build(5, captures, NoRegens, NoDeaths, false).Single(d => d.Day == 5);

            j5.Attack.Should().Be(412);
            j5.Defense.Should().Be(455);
            j5.WaterLost.Should().Be(3);
            j5.Captured.Should().BeTrue();
        }

        [Fact]
        public void Build_regeneration_direction_niveau_taux()
        {
            var regens = new List<MapCellDigUpdate>
            {
                new() { Day = 3, DirectionRegen = (int)DirectionEnum.NorthEst, LevelRegen = 2, TauxRegen = 25 },
                new() { Day = 4, DirectionRegen = (int)DirectionEnum.All }
            };

            var days = GazetteTimeline.Build(4, NoCaptures, regens, NoDeaths, false);

            var j3 = days.Single(d => d.Day == 3);
            j3.RegenDirection.Should().Be("Nordosten");
            j3.RegenLevel.Should().Be(2);
            j3.RegenRate.Should().Be(25);
            days.Single(d => d.Day == 4).RegenDirection.Should().BeNull();
        }
    }
}
