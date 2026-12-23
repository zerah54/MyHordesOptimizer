using FluentAssertions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Towns;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Towns
{
    public class TownStateHistoryTests
    {
        /// <summary>N : normal, C : chaos, D : dévasté.</summary>
        private static List<TownDayState> States(params string[] states) => states.Select(state => new TownDayState
        {
            Day = int.Parse(state[1..]),
            IsChaos = state[0] != 'N',
            IsDevasted = state[0] == 'D'
        }).ToList();

        private static TownStateHistory History(params string[] states) => TownStateHistory.From(States(states));

        [Fact]
        public void Le_premier_jour_de_chaos_ou_de_devastation_est_date()
        {
            History("N9", "N10", "C11", "C12", "D13").Should().Be(new TownStateHistory(10, 11));
            History("N10", "D11").Should().Be(new TownStateHistory(10, 11));
        }

        [Fact]
        public void Seuls_les_jours_entre_deux_etats_differents_restent_inconnus()
        {
            var history = History("N10", "D14");

            Enumerable.Range(9, 7).Where(day => !history.IsKnown(day)).Should().Equal(11, 12, 13);
        }

        [Fact]
        public void Sans_chaos_les_jours_suivants_sont_inconnus()
        {
            var history = History("N10");

            history.Should().Be(new TownStateHistory(10, null));
            history.IsKnown(10).Should().BeTrue();
            history.IsKnown(11).Should().BeFalse();
        }

        [Fact]
        public void La_devastation_vaut_pour_les_jours_suivants_et_le_chaos_ne_suffit_pas()
        {
            var states = States("N37", "C38", "D41");

            Enumerable.Range(36, 7).Select(day => TownStateHistory.WasDevasted(states, day))
                .Should().Equal(false, false, false, null, null, true, true);
        }

        [Fact]
        public void Sans_releve_tout_est_inconnu()
        {
            History().Should().Be(new TownStateHistory(null, null));
            History().IsKnown(1).Should().BeFalse();
            TownStateHistory.WasDevasted(States(), 1).Should().BeNull();
        }
    }
}
