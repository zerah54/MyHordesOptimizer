using AutoMapper;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>État de veille d'un jour passé tiré de la gazette du lendemain. Requiert 2026_12_12_town_gazette_built_buildings.sql sur la base de test.</summary>
    public class NightwatchPastDayBuildingsTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public NightwatchPastDayBuildingsTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private NightwatchPlanService NewService(int userId)
        {
            var provider = _factory.Services.CreateScope().ServiceProvider;
            var userInfo = provider.GetRequiredService<IUserInfoProvider>();
            userInfo.UserId = userId;
            userInfo.TownDetail = null!;
            return new NightwatchPlanService(
                provider.GetRequiredService<MhoContext>(),
                userInfo,
                new TownAccessService(provider.GetRequiredService<IServiceScopeFactory>(), userInfo),
                provider.GetRequiredService<TownSyncLock>(),
                provider.GetRequiredService<IMapper>());
        }

        private static void Gazette(MhoContext db, int town, int day, string? built, string levels)
        {
            db.TownGazettes.Add(new TownGazette { IdTown = town, Day = day, BuildingLevels = levels, BuiltBuildingUids = built });
            db.SaveChanges();
        }

        [Fact]
        public async Task JourPasse_ChantiersDeLaGazetteDuLendemain_RepliSurLEtatActuelSansListe()
        {
            var db = _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (town, alive, _, _) = AttackTestSupport.SeedTown(db, 4);
            Gazette(db, town, 3, "[\"small_round_path_#00\",\"small_watchmen_#02\"]", "{\"small_round_path_#00\":2}");
            Gazette(db, town, 2, null, "{}");

            var past = await NewService(alive).GetStateAsync(town, 2);
            past.BuiltBuildingUids.Should().BeEquivalentTo("small_round_path_#00", "small_watchmen_#02");
            past.RoundPathLevel.Should().Be(2);
            past.HasGuardRoom.Should().BeTrue();

            var withoutList = await NewService(alive).GetStateAsync(town, 1);
            withoutList.BuiltBuildingUids.Should().BeEmpty();
            withoutList.RoundPathLevel.Should().Be(0);
        }
    }
}
