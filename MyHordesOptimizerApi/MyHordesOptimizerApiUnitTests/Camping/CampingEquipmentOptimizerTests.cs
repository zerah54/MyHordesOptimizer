using FluentAssertions;
using MyHordesOptimizerApi.Services.Impl.CampingPlans;
using System;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Camping
{
    /// <summary>Répartition des améliorations, objets de défense, tombes et objets de camping d'une nuit.</summary>
    public class CampingEquipmentOptimizerTests
    {
        private const int Unlimited = 1000;
        private static readonly CampingEquipmentValues Values = new(Improvement: 5, DefenseObject: 9, Tomb: 8, CampItem: 5);

        private static CampingEquipmentSpot Spot(int startLevel, params int[] points)
        {
            return new CampingEquipmentSpot(startLevel, startLevel, points.Select(value => new CampingEquipmentCamper(value, 99)).ToList());
        }

        private static IReadOnlyList<CampingEquipmentChoice> Optimize(CampingEquipmentLimits limits, bool raiseToTarget, params CampingEquipmentSpot[] spots)
        {
            return new CampingEquipmentOptimizer(Values, limits, raiseToTarget).Optimize(spots);
        }

        private static CampingEquipmentLimits Limits(int defenseObjects = 0, int campItems = 0, int? actionPoints = null) => new(defenseObjects, campItems, 3, actionPoints);

        [Fact]
        public void ToutLeMondeAuPlafond_RienAFaire()
        {
            var choice = Optimize(Limits(Unlimited, Unlimited), false, Spot(39, 60, 75)).Single();

            choice.Improvements.Should().Be(0);
            choice.DefenseObjects.Should().Be(0);
            choice.Campers.Should().OnlyContain(camper => !camper.Tomb && camper.CampItems == 0);
        }

        [Fact]
        public void UnSeulCampeurEnRetard_UneTombePlutotQueDeuxAmeliorations()
        {
            var choice = Optimize(Limits(), false, Spot(0, 99, 91)).Single();

            choice.Improvements.Should().Be(0);
            choice.Campers.Should().Equal((false, 0), (true, 0));
        }

        [Fact]
        public void TousEnRetard_AmeliorationsCommunes_LeDernierPrendLaTombe()
        {
            // 10 points manquent à tous, 8 de plus au dernier
            var choice = Optimize(Limits(), false, Spot(0, 89, 89, 81)).Single();

            choice.Improvements.Should().Be(2);
            choice.Campers.Should().Equal((false, 0), (false, 0), (true, 0));
        }

        [Fact]
        public void ObjetsDeDefense_SeulementSIlsEconomisentUnPA()
        {
            Optimize(Limits(defenseObjects: 5), false, Spot(0, 89, 89, 89)).Single().DefenseObjects.Should().Be(0);

            var choice = Optimize(Limits(defenseObjects: 5), false, Spot(0, 81, 81, 81)).Single();
            (choice.Improvements, choice.DefenseObjects).Should().Be((0, 2));
        }

        [Fact]
        public void ObjetsDeCampingComptes_VontAuxLieuxOuIlsEconomisentLePlus()
        {
            // Le dernier du premier lieu manque de 10 points : deux objets évitent deux PA. Dans le second, un seul campeur manque de 5 points.
            var choices = Optimize(Limits(campItems: 2), false, Spot(0, 99, 89), Spot(0, 94));

            choices[0].Campers.Sum(camper => camper.CampItems).Should().Be(2);
            choices[1].Campers.Single().Should().Be((true, 0));
        }

        [Fact]
        public void PreparerLaSuite_MonteChaqueCaseA10Virgule8()
        {
            var choices = Optimize(Limits(), true, Spot(39, 99), Spot(0, 99));

            choices[0].Improvements.Should().Be(3);
            // Sans objet de défense, une case partie de 0 ne dépasse pas 10 améliorations
            choices[1].Improvements.Should().Be(10);
            Optimize(Limits(defenseObjects: 1), true, Spot(0, 99)).Single().Should().BeEquivalentTo(new { Improvements = 9, DefenseObjects = 1 });
        }

        [Fact]
        public void ObjetDeDefenseEnDernier_CompteJusquA11Virgule6()
        {
            // 19 points manquent à tous : 39 + 5 + 5, puis l'objet de défense
            Optimize(Limits(defenseObjects: 1), false, Spot(39, 41, 41, 41, 41)).Single().Should().BeEquivalentTo(new { Improvements = 2, DefenseObjects = 1 });
        }

        [Fact]
        public void AmenagementDejaAtteintDansLaJournee_EstCompte()
        {
            // 24 ce matin, 39 déjà relevés
            CampingEquipmentSpot SpotMissing(int points) => new(24, 39, Enumerable.Repeat(new CampingEquipmentCamper(60 - points, 99), 5).ToList());

            Optimize(Limits(), false, SpotMissing(0)).Single().Improvements.Should().Be(0);
            // Le prévu compte toute la journée : 4 améliorations depuis 24, dont 3 déjà faites
            Optimize(Limits(), false, SpotMissing(5)).Single().Improvements.Should().Be(4);
        }

        [Fact]
        public void PAInsuffisants_VontAuxLieuxQuiSauventLePlusDeMonde()
        {
            var choices = Optimize(Limits(actionPoints: 2), false, Spot(0, 50), Spot(0, 50, 50, 50, 50));

            choices[0].Improvements.Should().Be(0);
            choices[1].Improvements.Should().Be(2);
        }

        /// <summary>Comparaison à l'énumération de tous les équipements possibles, sur de petites nuits tirées au hasard.</summary>
        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public void SansLimiteDePA_AutantQueLaMeilleureRepartition(bool raiseToTarget)
        {
            var random = new Random(20261221);
            for (var draw = 0; draw < 60; draw++)
            {
                var spots = RandomSpots(random);
                var limits = new CampingEquipmentLimits(random.Next(0, 5), random.Next(0, 5), random.Next(0, 3), null);

                var result = Rank(spots, Optimize(limits, raiseToTarget, spots), raiseToTarget);

                result.Should().Be(BestRank(spots, limits, raiseToTarget), $"tirage {draw}");
            }
        }

        [Fact]
        public void LimiteDePA_RespecteeEtPresqueToujoursAuMieux()
        {
            var random = new Random(20261221);
            var lost = 0;
            var total = 0;
            for (var draw = 0; draw < 60; draw++)
            {
                var spots = RandomSpots(random);
                var limits = new CampingEquipmentLimits(random.Next(0, 5), random.Next(0, 5), random.Next(0, 3), random.Next(0, 10));

                var result = Rank(spots, Optimize(limits, false, spots), false);
                var best = BestRank(spots, limits, false);

                result.ActionPoints.Should().BeLessThanOrEqualTo(limits.ActionPoints!.Value);
                lost += best.Chances - result.Chances;
                total += best.Chances;
            }
            ((double)lost / total).Should().BeLessThan(0.005);
        }

        private static CampingEquipmentSpot[] RandomSpots(Random random)
        {
            return Enumerable.Range(0, 2).Select(_ =>
            {
                var start = random.Next(0, 50);
                return new CampingEquipmentSpot(start, start + (5 * random.Next(0, 2)),
                    Enumerable.Range(0, random.Next(1, 4)).Select(_ => new CampingEquipmentCamper(random.Next(-20, 90), random.Next(0, 2) == 0 ? 90 : 99)).ToList());
            }).ToArray();
        }

        /// <summary>Critères de l'optimisation, les coûts en négatif : le plus grand est le meilleur.</summary>
        private readonly record struct NightRank(int Chances, int Levels, int ActionPoints, int DefenseObjects, int CampItems)
        {
            public (int, int, int, int, int) Order => (Chances, Levels, -ActionPoints, -DefenseObjects, -CampItems);

            public static NightRank operator +(NightRank left, NightRank right) => new(left.Chances + right.Chances, left.Levels + right.Levels,
                left.ActionPoints + right.ActionPoints, left.DefenseObjects + right.DefenseObjects, left.CampItems + right.CampItems);
        }

        private static NightRank Rank(CampingEquipmentSpot[] spots, IReadOnlyList<CampingEquipmentChoice> choices, bool raiseToTarget)
        {
            return spots.Zip(choices, (spot, choice) => Rank(spot, choice, raiseToTarget)).Aggregate((left, right) => left + right);
        }

        private static NightRank Rank(CampingEquipmentSpot spot, CampingEquipmentChoice choice, bool raiseToTarget)
        {
            var level = Math.Max(spot.ReachedLevel, spot.StartLevel + (9 * choice.DefenseObjects) + (5 * choice.Improvements));
            var chances = spot.Campers.Zip(choice.Campers, (camper, equipment) =>
                Math.Clamp(camper.Points + level + (equipment.Tomb ? 8 : 0) + (5 * equipment.CampItems), 0, camper.Cap)).Sum();
            return new NightRank(chances, raiseToTarget ? Math.Min(level, CampingEquipmentOptimizer.TargetLevel) : 0,
                choice.Improvements + choice.DefenseObjects + choice.Campers.Count(camper => camper.Tomb), choice.DefenseObjects, choice.Campers.Sum(camper => camper.CampItems));
        }

        private static NightRank BestRank(CampingEquipmentSpot[] spots, CampingEquipmentLimits limits, bool raiseToTarget)
        {
            var ranks = spots.Select(spot => AllChoices(spot, limits).Select(choice => Rank(spot, choice, raiseToTarget)).Distinct().ToList()).ToList();
            return (from first in ranks[0]
                    from second in ranks[1]
                    let night = first + second
                    where night.DefenseObjects <= limits.DefenseObjects && night.CampItems <= limits.CampItems && night.ActionPoints <= (limits.ActionPoints ?? int.MaxValue)
                    select night).MaxBy(night => night.Order);
        }

        private static IEnumerable<CampingEquipmentChoice> AllChoices(CampingEquipmentSpot spot, CampingEquipmentLimits limits)
        {
            IEnumerable<List<(bool, int)>> equipments = new[] { new List<(bool, int)>() };
            foreach (var _ in spot.Campers)
            {
                equipments = equipments.SelectMany(equipment => from tomb in new[] { false, true }
                                                                from items in Enumerable.Range(0, limits.CampItemsPerCamper + 1)
                                                                select equipment.Append((tomb, items)).ToList()).ToList();
            }
            var campers = equipments.ToList();
            for (var defenseObjects = 0; defenseObjects <= limits.DefenseObjects && (defenseObjects == 0 || spot.StartLevel + (9 * (defenseObjects - 1)) < 50); defenseObjects++)
            {
                // Tout passe si le niveau est sous 50 avant le dernier aménagement, un objet de défense s'il y en a un
                var level = spot.StartLevel + (9 * defenseObjects);
                for (var improvements = 0; improvements == 0 || level + (5 * improvements) - (defenseObjects > 0 ? 9 : 5) < 50; improvements++)
                {
                    foreach (var equipment in campers)
                    {
                        yield return new CampingEquipmentChoice(improvements, defenseObjects, equipment);
                    }
                }
            }
        }
    }
}
