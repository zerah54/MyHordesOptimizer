using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Controllers
{
    /// <summary>Requiert 2026_12_05_map_soul_zones.sql sur la base de test.</summary>
    public class MapFloorLastUpdateTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int TownX = 100;
        private const int TownY = 100;
        private const int Day = 3;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapFloorLastUpdateTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private (int Town, int User) SeedTownWithCell(int x, int y)
        {
            var db = NewContext();
            var (town, alive, _, _) = AttackTestSupport.SeedTown(db, Day);
            var old = new LastUpdateInfo { DateUpdate = DateTime.UtcNow.AddDays(-1) };
            db.LastUpdateInfos.Add(old);
            db.SaveChanges();
            db.MapCells.Add(new MapCell { IdTown = town, X = x, Y = y, NbZombie = 2, IdLastUpdateInfo = old.IdLastUpdateInfo });
            db.SaveChanges();
            return (town, alive);
        }

        private MapCell ReadCell(int town, int x, int y) =>
            NewContext().MapCells.AsNoTracking().Single(c => c.IdTown == town && c.X == x && c.Y == y);

        private void CallUpdateCell(int town, int user, int itemId)
        {
            var scope = _factory.Services.CreateScope();
            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserId = user;
            scope.ServiceProvider.GetRequiredService<IMyHordesOptimizerMapService>().UpdateCell(town, new MyHordesOptimizerCellUpdateDto
            {
                X = 0,
                Y = 0,
                NbZombie = 2,
                Items = new List<UpdateObjectDto> { new() { Id = itemId, Count = 1, IsBroken = false } },
                Citizens = new List<int>()
            });
        }

        [Fact]
        public void UpdateCell_SetsFloorLastUpdate()
        {
            var (town, user) = SeedTownWithCell(0, 0);
            var itemId = NewContext().Items.AsNoTracking().Select(i => i.IdItem).First();

            CallUpdateCell(town, user, itemId);

            var cell = ReadCell(town, 0, 0);
            cell.IdFloorLastUpdateInfo.Should().NotBeNull().And.Be(cell.IdLastUpdateInfo);
        }

        [Fact]
        public void FloorLastUpdateChange_DoesNotCreateHistoryVersion()
        {
            var (town, user) = SeedTownWithCell(0, 0);
            var itemId = NewContext().Items.AsNoTracking().Select(i => i.IdItem).First();
            CallUpdateCell(town, user, itemId);
            var firstFloor = ReadCell(town, 0, 0).IdFloorLastUpdateInfo;
            var before = NewContext().MapHistoryVersions.AsNoTracking().Count(v => v.IdTown == town);

            CallUpdateCell(town, user, itemId);

            ReadCell(town, 0, 0).IdFloorLastUpdateInfo.Should().NotBe(firstFloor);
            NewContext().MapHistoryVersions.AsNoTracking().Count(v => v.IdTown == town).Should().Be(before);
        }

        [Fact]
        public async Task AddonCellWithObjects_SetsFloorLastUpdate()
        {
            var cell = await RunAddonUpdate(new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, Objects = new List<UpdateObjectDto>(), CitizenId = new List<int>() });

            cell.IdFloorLastUpdateInfo.Should().NotBeNull().And.Be(cell.IdLastUpdateInfo);
        }

        [Fact]
        public async Task AddonCellWithoutObjects_KeepsFloorLastUpdate()
        {
            var cell = await RunAddonUpdate(new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, CitizenId = new List<int>() });

            cell.IdFloorLastUpdateInfo.Should().BeNull();
            cell.IdLastUpdateInfo.Should().NotBeNull();
        }

        /// <summary>Synchronise une ville en chaos dont la case (TownX+1, TownY) existe avec une date ancienne, relevée par l'addon.</summary>
        private async Task<MapCell> RunAddonUpdate(UpdateCellInfoDto addonCell)
        {
            var fakeRepo = new SingleResponseMyHordesApiRepository();
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => fakeRepo)));
            var scope = factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();

            var (town, _) = SeedTownWithCell(TownX + 1, TownY);
            fakeRepo.Response = new MyHordesUserDetailsDto
            {
                MapId = town,
                Map = new MyHordesMap
                {
                    City = new MyHordesCity { X = TownX, Y = TownY },
                    Zones = new List<MyHordesZone> { new() { X = TownX + 1, Y = TownY } }
                }
            };
            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = "cell",
                        IsGestHordes = "none",
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none"
                    },
                    Cell = addonCell
                },
                TownDetails = new UpdateTownDetailsDto { TownId = town, TownX = TownX, TownY = TownY, IsChaos = true }
            };
            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().TownDetail = new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = town };

            var response = await service.UpdateExternalsTools(request);

            response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());
            return ReadCell(town, TownX + 1, TownY);
        }

        private sealed class SingleResponseMyHordesApiRepository : IMyHordesApiRepository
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
