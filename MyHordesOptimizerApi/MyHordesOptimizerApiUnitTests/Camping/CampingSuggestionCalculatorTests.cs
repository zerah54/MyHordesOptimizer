using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.CampingPlans;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Camping
{
    /// <summary>Proposition d'équipement d'une nuit, à partir de son plan.</summary>
    public class CampingSuggestionCalculatorTests
    {
        private const int Today = 10;

        private static CampingSpotDto Spot(int x, params int[] userIds) => new()
        {
            Id = x, X = x, Y = 1, Campers = userIds.Select(userId => new CampingSpotCamperDto { UserId = userId }).ToList()
        };

        /// <summary>Déserts à 10 km, 0 camping, Repos 4 : 80 + 10 (nuit) - 25 (désert), 34 points manquent au premier caché. Le citoyen 9 est mort.</summary>
        private static CampingTownState Town(params (int UserId, int CampItems)[] bags)
        {
            var campItems = bags.ToDictionary(bag => bag.UserId, bag => bag.CampItems);
            return new CampingTownState(TownType.RE, Today, null, false,
                Enumerable.Range(1, 5).ToDictionary(x => (x, 1), _ => new CampingCellState(10, 0, null, null, null)),
                Enumerable.Range(1, 9).ToDictionary(userId => userId, userId => new CampingCitizenState("tamer", userId == 9, 0, 4, campItems.GetValueOrDefault(userId), false)));
        }

        private static CampingSuggestionRequestDto Request(int defenseObjects = 0, int campItems = 0, int? spotId = null) => new()
        {
            DefenseObjects = defenseObjects, CampItems = campItems, CampItemsPerCamper = 3, SpotId = spotId
        };

        private static CampingSuggestionDto Suggest(CampingPlanContentDto plan, CampingTownState town, CampingSuggestionRequestDto request)
        {
            var codes = new CampingServiceGroupTests.CampingCodeRepository();
            return new CampingSuggestionCalculator(new CampingNightCalculator(new CampingService(null!, codes, null!), codes), codes)
                .Suggest(Today, new Dictionary<int, CampingPlanContentDto> { [Today] = plan }, town, request);
        }

        [Fact]
        public void RemplaceLEquipementPrevu_EtCalculeLaNuit()
        {
            var spot = Spot(1, 1, 2, 9);
            (spot.Improvements, spot.DefenseObjects, spot.Campers[0].Tomb, spot.Campers[1].Objects) = (1, 4, true, 8);
            var plan = new CampingPlanContentDto { Spots = { spot } };

            var suggestion = Suggest(plan, Town(), Request(defenseObjects: 2));

            var equipment = suggestion.Spots.Single();
            // 34 points : 6 PA au moins, avec un seul objet de défense ; le mort garde sa ligne
            (equipment.Improvements, equipment.DefenseObjects).Should().Be((5, 1));
            equipment.Campers.Select(camper => camper.UserId).Should().Equal(1, 2, 9);
            equipment.Campers.Should().OnlyContain(camper => !camper.Tomb && (camper.Objects ?? 0) == 0);
            suggestion.Night.CampersBelowCap.Should().Be(0);
            suggestion.Night.ActionPoints.Should().Be(6);
            // Le plan de départ n'est pas modifié
            (plan.Spots[0].Improvements, plan.Spots[0].Campers[1].Objects).Should().Be((1, 8));
        }

        [Fact]
        public void LieuxPretsOuVides_NeChangentPas()
        {
            var ready = Spot(1, 1);
            ready.IsDone = true;
            var plan = new CampingPlanContentDto { Spots = { ready, Spot(2), Spot(3, 2) } };

            Suggest(plan, Town(), Request()).Spots.Select(spot => spot.SpotId).Should().Equal(3);
            Suggest(plan, Town(), Request(spotId: 1)).Spots.Select(spot => spot.SpotId).Should().Equal(1);
        }

        [Fact]
        public void Limites_ComptentLesLieuxPrets()
        {
            var ready = Spot(1, 1);
            (ready.IsDone, ready.Improvements, ready.DefenseObjects, ready.Campers[0].Objects) = (true, 2, 3, 1);
            var plan = new CampingPlanContentDto { Spots = { ready, Spot(2, 2, 3, 4, 5) } };
            var request = Request(defenseObjects: 5, campItems: 3);
            request.ActionPoints = 9;

            var night = Suggest(plan, Town(), request).Night;

            // Restent 2 objets de défense, 2 objets de camping et 4 PA
            (night.DefenseObjects.Planned, night.CampItems.Planned, night.ActionPoints).Should().Be((5, 3, 9));
            Suggest(plan, Town(), Request()).Night.DefenseObjects.Planned.Should().Be(3);
        }

        [Fact]
        public void ObjetsDuSac_RestentSaufSiUnAutreEnABesoin()
        {
            // Quatre campeurs : le quatrième perd 30 points de foule, le troisième 10
            var plan = new CampingPlanContentDto { Spots = { Spot(1, 1, 2, 3, 4) } };

            var enough = Suggest(plan, Town((1, 2)), Request(campItems: 8)).Spots.Single().Campers;
            enough[0].Objects.Should().BeNull();
            enough.Skip(1).Sum(camper => camper.Objects ?? 0).Should().BeInRange(1, 6);

            var needed = Suggest(plan, Town((1, 2)), Request(campItems: 2)).Spots.Single().Campers;
            needed[0].Objects.Should().Be(0);
            needed.Sum(camper => camper.Objects ?? 0).Should().Be(2);
        }
    }
}
