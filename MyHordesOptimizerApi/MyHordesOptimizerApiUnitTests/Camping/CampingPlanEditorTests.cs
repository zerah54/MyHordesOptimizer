using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Services.Impl.CampingPlans;
using System;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Camping
{
    public class CampingPlanEditorTests
    {
        private static CampingSpotDto Spot(int id, int x, params int[] userIds) => new()
        {
            Id = id, X = x, Y = 1, Campers = userIds.Select(userId => new CampingSpotCamperDto { UserId = userId }).ToList()
        };

        private static CampingPlanContentDto Plan(params CampingSpotDto[] spots) => new() { Spots = spots.ToList() };

        private static int[] UsersOf(CampingPlanContentDto plan, int spotId) => plan.Spots.Single(spot => spot.Id == spotId).Campers.Select(camper => camper.UserId).ToArray();

        [Fact]
        public void SaveSpot_SansId_AjouteAvecUnNouvelId()
        {
            var plan = Plan(Spot(4, 1));

            CampingPlanEditor.SaveSpot(plan, new CampingSpotRequestDto { X = 2, Y = 1, Label = "  Ambulancier ", Instructions = "  " });

            plan.Spots.Should().HaveCount(2);
            plan.Spots[1].Id.Should().Be(5);
            plan.Spots[1].Label.Should().Be("Ambulancier");
            plan.Spots[1].Instructions.Should().BeNull();
        }

        [Fact]
        public void SaveSpot_ChangementDeCase_GardeLesCampeurs()
        {
            var plan = Plan(Spot(1, 1, 10, 11));

            CampingPlanEditor.SaveSpot(plan, new CampingSpotRequestDto { Id = 1, X = 7, Y = 3, Improvements = 3 });

            plan.Spots.Should().ContainSingle();
            plan.Spots[0].X.Should().Be(7);
            plan.Spots[0].Improvements.Should().Be(3);
            UsersOf(plan, 1).Should().Equal(10, 11);
        }

        [Fact]
        public void SaveSpot_CaseDejaPrise_EstRefuse()
        {
            var plan = Plan(Spot(1, 1), Spot(2, 2));

            FluentActions.Invoking(() => CampingPlanEditor.SaveSpot(plan, new CampingSpotRequestDto { X = 2, Y = 1 })).Should().Throw<MhoTechnicalException>();
            FluentActions.Invoking(() => CampingPlanEditor.SaveSpot(plan, new CampingSpotRequestDto { Id = 1, X = 2, Y = 1 })).Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SaveSpot_LieuSupprimeEntreTemps_EstIntrouvable()
        {
            FluentActions.Invoking(() => CampingPlanEditor.SaveSpot(Plan(), new CampingSpotRequestDto { Id = 1, X = 2, Y = 1 })).Should().Throw<MhoNotFoundException>();
        }

        [Fact]
        public void SaveCamper_VersUnAutreLieu_QuitteLePremier()
        {
            var plan = Plan(Spot(1, 1, 10, 11), Spot(2, 2, 20, 21));

            CampingPlanEditor.SaveCamper(plan, 10, new CampingCamperRequestDto { SpotId = 2, Rank = 1, Tomb = true });

            UsersOf(plan, 1).Should().Equal(11);
            UsersOf(plan, 2).Should().Equal(20, 10, 21);
            plan.Spots[1].Campers[1].Tomb.Should().BeTrue();
        }

        [Fact]
        public void SaveCamper_SansRang_GardeSaPlaceOuSeCacheEnDernier()
        {
            var plan = Plan(Spot(1, 1, 10, 11), Spot(2, 2, 20));

            CampingPlanEditor.SaveCamper(plan, 10, new CampingCamperRequestDto { SpotId = 1, Objects = 2 });
            CampingPlanEditor.SaveCamper(plan, 30, new CampingCamperRequestDto { SpotId = 2 });

            UsersOf(plan, 1).Should().Equal(10, 11);
            plan.Spots[0].Campers[0].Objects.Should().Be(2);
            UsersOf(plan, 2).Should().Equal(20, 30);
        }

        [Theory]
        [InlineData(0, 2, new[] { 11, 12, 10 })]
        [InlineData(2, 0, new[] { 12, 10, 11 })]
        [InlineData(0, 99, new[] { 11, 12, 10 })]
        public void SaveCamper_AvecRang_SeDeplaceDansSonLieu(int from, int to, int[] expected)
        {
            var plan = Plan(Spot(1, 1, 10, 11, 12));

            CampingPlanEditor.SaveCamper(plan, 10 + from, new CampingCamperRequestDto { SpotId = 1, Rank = to });

            UsersOf(plan, 1).Should().Equal(expected);
        }

        [Fact]
        public void SaveCamper_LieuPlein_EstRefuseSansRienDeplacer()
        {
            var plan = Plan(Spot(1, 1, 99), Spot(2, 2, Enumerable.Range(1, CampingGroupParametersDto.MaxCampers).ToArray()));

            FluentActions.Invoking(() => CampingPlanEditor.SaveCamper(plan, 99, new CampingCamperRequestDto { SpotId = 2 })).Should().Throw<MhoTechnicalException>();

            UsersOf(plan, 1).Should().Equal(99);
        }

        [Fact]
        public void SaveOrder_RangeOuRefuseUneListePerimee()
        {
            var plan = Plan(Spot(1, 1, 10, 11, 12));

            CampingPlanEditor.SaveOrder(plan, 1, new[] { 12, 10, 11 });
            UsersOf(plan, 1).Should().Equal(12, 10, 11);

            foreach (var stale in new[] { new[] { 12, 10 }, new[] { 12, 10, 13 }, new[] { 12, 10, 10 }, Array.Empty<int>() })
            {
                FluentActions.Invoking(() => CampingPlanEditor.SaveOrder(plan, 1, stale)).Should().Throw<MhoConflictException>();
            }
            UsersOf(plan, 1).Should().Equal(12, 10, 11);
        }

        [Fact]
        public void CopyForNextNight_RepartDesLieuxSansLesAmenagementsNiLesMorts()
        {
            var source = Plan(Spot(3, 1, 10, 11));
            source.Phare = true;
            source.Spots[0].Label = "Ambulancier";
            source.Spots[0].IsDone = true;
            source.Spots[0].Improvements = 3;
            source.Spots[0].PreviousImprovement = 39;
            source.Spots[0].Zombies = 2;
            source.Spots[0].Instructions = "OD en premier";
            source.Spots[0].Campers[1].Tomb = true;
            source.Spots[0].Campers[1].Instructions = "En dernier";

            var copy = CampingPlanEditor.CopyForNextNight(source, userId => userId != 10);

            copy.Phare.Should().BeTrue();
            copy.Spots.Should().ContainSingle().Which.Should().BeEquivalentTo(new CampingSpotDto
            {
                Id = 3, X = 1, Y = 1, Label = "Ambulancier", Campers = { new CampingSpotCamperDto { UserId = 11, Tomb = true } }
            });
        }
    }
}
