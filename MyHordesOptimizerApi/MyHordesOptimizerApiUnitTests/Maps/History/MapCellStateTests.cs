using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Maps.History
{
    /// <summary>État d'une case de carte : instantané, JSON canonique, comparaison.</summary>
    public class MapCellStateTests
    {
        private static MapCellState S(MapCell? cell = null, MapCellItem[]? items = null, MapCellDig[]? digs = null, int day = 4)
            => MapCellState.From(cell ?? new MapCell { IdCell = 1, IdTown = 2, X = 3, Y = 4 }, items ?? new MapCellItem[0], digs ?? new MapCellDig[0], day);

        [Fact]
        public void From_ToutesLesProprietesScalairesSaufCles()
        {
            var s = S(new MapCell { IdCell = 1, IdTown = 2, X = 3, Y = 4, NbZombie = 2, Note = "n", CampImprovementLevel = 5, IdLastUpdateInfo = 9 });

            s.Fields.Keys.Should().Contain(new[] { "NbZombie", "Note", "CampImprovementLevel", "IdLastUpdateInfo" });
            s.Fields.Keys.Should().NotContain(new[] { "IdCell", "IdTown", "X", "Y" });
            s.Fields.Keys.Should().NotContain(k => k.EndsWith("Navigation") || k.StartsWith("MapCell"));
        }

        [Fact]
        public void From_FouillesFiltreesSurLeJour()
        {
            var s = S(digs: new[] { new MapCellDig { IdUser = 1, Day = 3 }, new MapCellDig { IdUser = 1, Day = 4 } });

            s.Digs.Should().HaveCount(1);
            s.Digs[0].Day.Should().Be(4);
        }

        [Fact]
        public void From_ObjetsDedoublonnesEtNullRemplaces()
        {
            var s = S(items: new[] { new MapCellItem { IdItem = 5 }, new MapCellItem { IdItem = 5, IsBroken = false, Count = 9 } });

            s.Items.Should().Equal(new CellItemState(5, false, 0));
        }

        [Fact]
        public void Json_AllerRetour_MemeContenu()
        {
            var s = S(new MapCell { AveragePotentialRemainingDig = 8f / 3f, Note = "é", IsDryed = true }, new[] { new MapCellItem { IdItem = 1, Count = 2 } }, new[] { new MapCellDig { IdUser = 1, Day = 4, NbSucces = 1 } });

            var back = MapCellState.FromJson(s.ToJson());

            back.SameContentAs(s, 4).Should().BeTrue();
            s.SameContentAs(back, 4).Should().BeTrue();
        }

        [Fact]
        public void SameContentAs_FauxSiNull()
        {
            S().SameContentAs(null, 4).Should().BeFalse();
        }

        [Fact]
        public void SameContentAs_IgnoreLaFraicheur()
        {
            var a = S(new MapCell { NbZombie = 1, IdLastUpdateInfo = 1, IdScoutEstimationLastUpdateInfo = 1 }, digs: new[] { new MapCellDig { IdUser = 1, Day = 4, NbSucces = 1, IdLastUpdateInfo = 1 } });
            var b = S(new MapCell { NbZombie = 1, IdLastUpdateInfo = 2, IdScoutEstimationLastUpdateInfo = 3 }, digs: new[] { new MapCellDig { IdUser = 1, Day = 4, NbSucces = 1, IdLastUpdateInfo = 2 } });

            a.SameContentAs(b, 4).Should().BeTrue();
        }

        [Fact]
        public void SameContentAs_FouillesDUnAutreJourIgnorees()
        {
            var last = S(digs: new[] { new MapCellDig { IdUser = 1, Day = 3, NbSucces = 1 } }, day: 3);
            var current = S(day: 4);

            last.SameContentAs(current, 4).Should().BeTrue();
        }

        [Fact]
        public void SameContentAs_DetecteZombiesObjetsFouilles()
        {
            S(new MapCell { NbZombie = 2 }).SameContentAs(S(new MapCell { NbZombie = 3 }), 4).Should().BeFalse();
            S(items: new[] { new MapCellItem { IdItem = 1, Count = 1 } }).SameContentAs(S(items: new[] { new MapCellItem { IdItem = 1, Count = 2 } }), 4).Should().BeFalse();
            S(digs: new[] { new MapCellDig { IdUser = 1, Day = 4, NbSucces = 0 } }).SameContentAs(S(digs: new[] { new MapCellDig { IdUser = 1, Day = 4, NbSucces = 1 } }), 4).Should().BeFalse();
        }

        [Fact]
        public void SameContentAs_OrdreDesObjetsSansEffet()
        {
            var a = S(items: new[] { new MapCellItem { IdItem = 1, Count = 1 }, new MapCellItem { IdItem = 2, Count = 1 } });
            var b = S(items: new[] { new MapCellItem { IdItem = 2, Count = 1 }, new MapCellItem { IdItem = 1, Count = 1 } });

            a.SameContentAs(b, 4).Should().BeTrue();
        }

        [Fact]
        public void ApplyTo_RecopieLesChampsApresAllerRetourJson()
        {
            var s = S(new MapCell { NbZombie = 2, Note = "x", IsDryed = true, AveragePotentialRemainingDig = 1.5f });
            var target = new MapCell { IdCell = 7, X = 1, NbZombie = 9 };

            MapCellState.FromJson(s.ToJson()).ApplyTo(target);

            target.NbZombie.Should().Be(2);
            target.Note.Should().Be("x");
            target.IsDryed.Should().BeTrue();
            target.AveragePotentialRemainingDig.Should().Be(1.5f);
            target.IdCell.Should().Be(7);
            target.X.Should().Be(1);
            target.IdTown.Should().BeNull();
        }
    }
}
