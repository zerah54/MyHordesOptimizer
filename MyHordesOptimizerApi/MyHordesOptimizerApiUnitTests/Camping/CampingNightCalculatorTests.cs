using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.CampingPlans;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Camping
{
    /// <summary>Nuit d'un plan : aménagement reporté de nuit en nuit, campings cumulés, chances et totaux.</summary>
    public class CampingNightCalculatorTests
    {
        private const int Today = 10;

        private static CampingNightCalculator NewCalculator()
        {
            var codes = new CampingServiceGroupTests.CampingCodeRepository();
            return new CampingNightCalculator(new CampingService(null!, codes, null!), codes);
        }

        private static CampingSpotDto Spot(int x, int improvements = 0, int defenseObjects = 0, params int[] userIds) => new()
        {
            Id = x, X = x, Y = 1, Improvements = improvements, DefenseObjects = defenseObjects,
            Campers = userIds.Select(userId => new CampingSpotCamperDto { UserId = userId }).ToList()
        };

        private static CampingPlanContentDto Plan(params CampingSpotDto[] spots) => new() { Spots = spots.ToList() };

        /// <summary>Bâtiment à 10 km (bonus 10, deux places) sur la case 1, désert ailleurs ; citoyens 1 à 9, Repos 4.</summary>
        private static CampingTownState Town(CampingCellState? cell = null, params (int UserId, CampingCitizenState Citizen)[] citizens)
        {
            var all = Enumerable.Range(1, 9).ToDictionary(userId => userId, _ => new CampingCitizenState("tamer", false, 0, 4, 0, false));
            foreach (var (userId, citizen) in citizens)
            {
                all[userId] = citizen;
            }
            return new CampingTownState(TownType.RE, Today, null, false,
                new Dictionary<(int X, int Y), CampingCellState> { [(1, 1)] = cell ?? Cell() }, all);
        }

        private static CampingCellState Cell(int? level = null, int? day = null) => new(10, 0, new CampingBuildingState(10, 2, 0), level, day);

        private static CampingSpotNightDto SpotOf(int day, CampingTownState town, params (int Day, CampingPlanContentDto Plan)[] plans)
        {
            return NewCalculator().Calculate(day, plans.ToDictionary(plan => plan.Day, plan => plan.Plan), town).Spots.Single();
        }

        [Fact]
        public void Chances_ReprennentCellesDuGroupe()
        {
            var plan = Plan(Spot(1, 3, 0, 1, 2, 3));
            plan.Spots[0].Campers[2].Tomb = true;
            plan.Spots[0].Campers[2].Objects = 1;

            var night = NewCalculator().Calculate(Today, new Dictionary<int, CampingPlanContentDto> { [Today] = plan }, Town());

            var spot = night.Spots.Single();
            // 80 + 15 (aménagement) + 10 (nuit) + 10 (bâtiment) ; le 3e : -25 (plus de place), -10 (foule), +8 (tombe), +5 (objet)
            spot.Campers.Select(camper => camper.Odds!.Probability).Should().Equal(115, 115, 83);
            spot.Capacity.Should().Be(2);
            night.CampersCount.Should().Be(3);
            night.CampersBelowCap.Should().Be(1);
            night.ExpectedSurvivors.Should().BeApproximately(0.99 + 0.99 + 0.83, 1e-9);
            night.ActionPoints.Should().Be(4);
            night.CampItems.Planned.Should().Be(1);
        }

        [Fact]
        public void Amenagement_RegimePermanent_TroisAmeliorationsParNuit()
        {
            // 7,8 améliorations le matin, 10,8 le soir : le régime des classeurs
            var spot = SpotOf(Today + 2, Town(Cell(39, Today)),
                (Today, Plan(Spot(1, 3))), (Today + 1, Plan(Spot(1, 3))), (Today + 2, Plan(Spot(1, 3))));

            spot.PreviousImprovement.Should().Be(39);
            spot.PreviousImprovementSource.Should().Be(CampingImprovementSource.Plan);
            spot.Improvement.Should().Be(54);
            spot.NextImprovement.Should().Be(39);
            spot.RefusedImprovements.Should().Be(0);
        }

        [Fact]
        public void Amenagement_NuitSansLieuSurLaCase_PerdQuandMeme15()
        {
            var spot = SpotOf(Today + 2, Town(), (Today, Plan(Spot(1, 8))), (Today + 1, Plan()), (Today + 2, Plan(Spot(1))));

            spot.PreviousImprovement.Should().Be(10);
        }

        [Fact]
        public void Amenagement_AuDelaDe50_LeResteEstRefuse()
        {
            var spot = SpotOf(Today, Town(), (Today, Plan(Spot(1, 7, 3))));

            // 30 avec six améliorations, puis 39, 48, 57 : la septième est de trop
            spot.Improvement.Should().Be(57);
            spot.RefusedImprovements.Should().Be(1);
        }

        [Fact]
        public void Amenagement_SaisieDUnJourTermine_RemplaceLePrevu()
        {
            var spot = SpotOf(Today, Town(Cell(30, Today - 1)), (Today - 1, Plan(Spot(1, 10))), (Today, Plan(Spot(1))));

            spot.PreviousImprovement.Should().Be(15);
            spot.PreviousImprovementSource.Should().Be(CampingImprovementSource.Cell);
        }

        [Fact]
        public void Amenagement_SaisieDuJourEnCours_NeComptePasDouble()
        {
            // 15 restent de la veille, 3 améliorations prévues, dont la saisie montre qu'elles sont faites
            var spot = SpotOf(Today, Town(Cell(30, Today)), (Today - 1, Plan(Spot(1, 6))), (Today, Plan(Spot(1, 3))));

            spot.PreviousImprovement.Should().Be(15);
            spot.Improvement.Should().Be(30);
        }

        [Fact]
        public void Amenagement_SaisiDansLePlan_Prime()
        {
            var plan = Plan(Spot(1, 1));
            plan.Spots[0].PreviousImprovement = 20;

            var spot = SpotOf(Today, Town(Cell(30, Today - 1)), (Today, plan));

            spot.PreviousImprovement.Should().Be(20);
            spot.PreviousImprovementSource.Should().Be(CampingImprovementSource.Manual);
            spot.Improvement.Should().Be(25);
        }

        [Fact]
        public void Campings_AjoutentLesNuitsPrecedentesDuPlan()
        {
            var town = Town(null, (1, new CampingCitizenState("tamer", false, 1, 4, 0, false)));

            var spot = SpotOf(Today + 2, town, (Today, Plan(Spot(1, 0, 0, 1))), (Today + 1, Plan(Spot(2, 0, 0, 1))), (Today + 2, Plan(Spot(1, 0, 0, 1, 2))));

            spot.Campers[0].Campings.Should().Be(3);
            spot.Campers[0].PlannedNights.Should().Be(2);
            spot.Campers[0].Odds!.Details["previous"].Should().Be(40);
            spot.Campers[1].Campings.Should().Be(0);
        }

        [Fact]
        public void Mort_HorsDuCalcul_SaufPourUneNuitPassee()
        {
            var town = Town(null, (1, new CampingCitizenState("tamer", true, 0, 4, 0, false)));

            var tonight = SpotOf(Today, town, (Today, Plan(Spot(1, 0, 0, 1, 2))));
            tonight.Campers[0].IsDead.Should().BeTrue();
            tonight.Campers[0].Odds.Should().BeNull();
            tonight.Campers[1].Odds!.Details["campers"].Should().Be(0);

            var past = SpotOf(Today - 1, town, (Today - 1, Plan(Spot(1, 0, 0, 1, 2))));
            past.Campers[0].Odds.Should().NotBeNull();
        }

        [Fact]
        public void OrdreConseille_DonneTousLesCampeurs()
        {
            // L'habitant, plafonné à 90, perd moins à se cacher en dernier ; le mort reste en fin de liste
            var town = Town(new CampingCellState(10, 0, null, null, null),
                (1, new CampingCitizenState("basic", false, 0, 0, 0, false)),
                (2, new CampingCitizenState("book", false, 0, 1, 0, false)),
                (3, new CampingCitizenState("tamer", true, 0, 1, 0, false)));
            var plan = Plan(Spot(1, 6, 0, 3, 1, 4, 2));

            var spot = SpotOf(Today, town, (Today, plan));

            spot.BestExpectedSurvivors.Should().BeGreaterThan(spot.ExpectedSurvivors);
            spot.BestOrder.Should().BeEquivalentTo(new[] { 1, 2, 3, 4 });
            spot.BestOrder.Last().Should().Be(3);
        }

        [Fact]
        public void Hypotheses_DuPlan()
        {
            var plan = Plan(Spot(1, 0, 0, 1));
            plan.Phare = true;
            plan.Devastated = true;
            plan.Night = false;

            var night = NewCalculator().Calculate(Today, new Dictionary<int, CampingPlanContentDto> { [Today] = plan }, Town());

            var details = night.Spots.Single().Campers.Single().Odds!.Details;
            details["lighthouse"].Should().Be(25);
            details["devastated"].Should().Be(-50);
            details["night"].Should().Be(0);
            night.IsTownDevastated.Should().BeFalse();
        }

        [Theory]
        [InlineData(true, false, -50)]
        [InlineData(false, true, 0)]
        [InlineData(null, null, 0)]
        public void Devastation_ReelleDeLaVillePrimeSurLePlan(bool? real, bool? planned, int expected)
        {
            var plan = Plan(Spot(1, 0, 0, 1));
            plan.Devastated = planned;

            var night = NewCalculator().Calculate(Today, new Dictionary<int, CampingPlanContentDto> { [Today] = plan }, Town() with { Devastated = real });

            night.Devastated.Should().Be(expected != 0);
            night.IsTownDevastated.Should().Be(real == true);
            night.Spots.Single().Campers.Single().Odds!.Details["devastated"].Should().Be(expected);
        }

        [Fact]
        public void TenueDeCamouflage_SeulementPourUnEclaireur()
        {
            var town = Town(new CampingCellState(10, 2, null, null, null),
                (1, new CampingCitizenState("vest", false, 0, 1, 0, true)), (2, new CampingCitizenState("tamer", false, 0, 1, 0, true)));

            var spot = SpotOf(Today, town, (Today, Plan(Spot(1, 0, 0, 1, 2))));

            spot.Campers.Select(camper => camper.Odds!.Details["zombies"]).Should().Equal(-6, -14);
        }

        [Fact]
        public void Consignes_OrdreDesObjetsDeDefense_EtDernierInterchangeable()
        {
            var spot = Spot(1, 2, 1, 1, 2);
            (spot.Campers[1].Tomb, spot.Campers[1].Objects) = (true, 1);
            SpotOf(Today, Town(), (Today, Plan(spot))).Hints.Should().Equal(CampingHint.DefenseObjectsFirst, CampingHint.LastTakesTombAndObjects);

            // 39 + 5 + 5, puis l'objet de défense : l'ordre inverse ferait refuser une amélioration
            spot.PreviousImprovement = 39;
            SpotOf(Today, Town(), (Today, Plan(spot))).Hints.Should().Equal(CampingHint.DefenseObjectsLast, CampingHint.LastTakesTombAndObjects);

            (spot.PreviousImprovement, spot.DefenseObjects, spot.Campers[1].Objects) = (null, 0, 0);
            SpotOf(Today, Town(), (Today, Plan(spot))).Hints.Should().Equal(CampingHint.LastTakesTomb);

            // Un camping de plus : les deux campeurs ne s'échangent plus
            SpotOf(Today, Town(null, (1, new CampingCitizenState("tamer", false, 1, 4, 0, false))), (Today, Plan(spot))).Hints.Should().BeEmpty();
        }
    }
}
