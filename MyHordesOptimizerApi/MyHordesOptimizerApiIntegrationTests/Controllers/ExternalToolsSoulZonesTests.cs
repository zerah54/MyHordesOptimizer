using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Controllers
{
    /// <summary>Zones d'âmes envoyées par le chaman via le flux réel de mise à jour. Requiert 2026_12_05_map_soul_zones.sql.</summary>
    public class ExternalToolsSoulZonesTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int TownX = 100;
        private const int TownY = 100;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExternalToolsSoulZonesTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private async Task<(int Town, int Shaman)> Run(Func<int, int, MyHordesUserDetailsDto> response, List<UpdateSoulAnchorDto>? souls, params (int X, int Y)[] seeded)
        {
            var fakeRepo = new FakeRepo();
            using var factory = _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => fakeRepo)));
            var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var (town, alive, _, _) = AttackTestSupport.SeedTown(db, 5);
            foreach (var (x, y) in seeded)
            {
                db.MapSoulZones.Add(new MapSoulZone { IdTown = town, X = x, Y = y, CreatedAt = DateTime.UtcNow.AddHours(-2) });
            }
            db.SaveChanges();
            fakeRepo.Response = response(town, alive);

            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto { IsMyHordesOptimizer = "api", IsGestHordes = "none", IsFataMorgana = "none", IsBigBrothHordes = "none" }
                },
                TownDetails = new UpdateTownDetailsDto { TownId = town, TownX = TownX, TownY = TownY },
                Souls = souls
            };
            var userInfo = scope.ServiceProvider.GetRequiredService<MyHordesOptimizerApi.Providers.Interfaces.IUserInfoProvider>();
            userInfo.TownDetail = new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = town };
            userInfo.UserId = alive;
            var result = await scope.ServiceProvider.GetRequiredService<IExternalToolsService>().UpdateExternalsTools(request);
            result.MapResponseDto.MhoApiStatus.Should().Be(MyHordesOptimizerApi.Extensions.EnumExtensions.GetDescription(ExternalToolsUpdateResponseType.Ok));
            return (town, alive);
        }

        private static MyHordesUserDetailsDto Me(int town, int? shaman, int? jobUser, string? jobUid) => new()
        {
            MapId = town,
            Map = new MyHordesMap
            {
                City = new MyHordesCity { X = TownX, Y = TownY },
                Zones = new List<MyHordesZone>(),
                Shaman = shaman,
                Citizens = jobUser.HasValue
                    ? new List<MyHordesUserDto> { new() { Id = jobUser, Name = "c" + jobUser, Job = new MyHordesJob { Uid = jobUid } } }
                    : new List<MyHordesUserDto>()
            }
        };

        private List<(int X, int Y)> Zones(int town) => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>()
            .MapSoulZones.AsNoTracking().Where(z => z.IdTown == town).OrderBy(z => z.X).ThenBy(z => z.Y).AsEnumerable().Select(z => (z.X, z.Y)).ToList();

        private static List<UpdateSoulAnchorDto> Souls(params (int X, int Y)[] s) => s.Select(a => new UpdateSoulAnchorDto { X = a.X, Y = a.Y }).ToList();

        [Fact]
        public async Task Souls_FromShamanByJob_ReplaceZones()
        {
            var (town, _) = await Run((t, u) => Me(t, null, u, "shaman"), Souls((0, 0)));
            Zones(town).Should().Equal((TownX, TownY));
        }

        [Fact]
        public async Task Souls_FromShamanByRole_ReplaceZones()
        {
            var (town, _) = await Run((t, u) => Me(t, u, u, "dig"), Souls((0, 0)));
            Zones(town).Should().Equal((TownX, TownY));
        }

        [Fact]
        public async Task Souls_FromNonShaman_AreIgnored()
        {
            var (town, _) = await Run((t, u) => Me(t, null, u, "dig"), Souls(), (7, 7));
            Zones(town).Should().Equal((7, 7));
        }

        [Fact]
        public async Task Souls_Null_LeavesZones()
        {
            var (town, _) = await Run((t, u) => Me(t, u, u, "shaman"), null, (7, 7));
            Zones(town).Should().Equal((7, 7));
        }

        [Fact]
        public async Task Souls_EmptyFromShaman_DeletesAll()
        {
            var (town, _) = await Run((t, u) => Me(t, u, u, "shaman"), Souls(), (7, 7), (8, 8));
            Zones(town).Should().BeEmpty();
        }

        [Fact]
        public async Task Souls_RelativeCoordinates_AreConverted()
        {
            var (town, _) = await Run((t, u) => Me(t, u, u, "shaman"), Souls((3, 4)));
            Zones(town).Should().Equal((TownX + 3, TownY - 4));
        }

        private sealed class FakeRepo : IMyHordesApiRepository
        {
            public MyHordesUserDetailsDto Response { get; set; } = null!;
            public Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => Task.FromResult<MyHordesUserDetailsDto>(Response);
            public Task<Dictionary<string, MyHordesItem>> GetItemsAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetMeAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetMeIdentityAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId) => throw new NotImplementedException();
            public Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids) => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync() => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync() => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync() => throw new NotImplementedException();
            public Task<List<int>> GetTownListAsync(int? season = null) => throw new NotImplementedException();
            public Task<List<int>> GetAlphaTownListAsync() => throw new NotImplementedException();
            public Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids) => throw new NotImplementedException();
            public Task<MyHordesMap> GetMapDetailsAsync(int mapId) => throw new NotImplementedException();
        }
    }
}
