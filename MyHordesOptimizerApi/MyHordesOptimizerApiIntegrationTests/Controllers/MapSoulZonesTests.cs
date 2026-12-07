using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Controllers
{
    /// <summary>Zones d'âmes : stockage, lecture résolue dans Fetcher/map, ajout/retrait unitaires, remplacement par le chaman. Requiert 2026_12_05_map_soul_zones.sql.</summary>
    public class MapSoulZonesTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 5;
        private const int ZoneX = 5;
        private const int ZoneY = 7;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapSoulZonesTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private static DateTime Seconds(DateTime value) => new(value.Ticks - value.Ticks % TimeSpan.TicksPerSecond);

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private (int Town, int User, int Outsider) SeedTownWithSquare(int x = ZoneX, int y = ZoneY)
        {
            var db = NewContext();
            var (town, alive, _, outsider) = AttackTestSupport.SeedTown(db, Day);
            var old = new LastUpdateInfo { DateUpdate = Seconds(DateTime.UtcNow.AddDays(-1)) };
            db.LastUpdateInfos.Add(old);
            db.SaveChanges();
            foreach (var (cx, cy) in new[] { (x - 1, y - 1), (x, y - 1), (x - 1, y), (x, y) })
            {
                db.MapCells.Add(new MapCell { IdTown = town, X = cx, Y = cy, IdFloorLastUpdateInfo = old.IdLastUpdateInfo });
            }
            db.SaveChanges();
            return (town, alive, outsider);
        }

        private void SetFloorDate(int town, int x, int y, DateTime date, string? soulUid = null)
        {
            var db = NewContext();
            var info = new LastUpdateInfo { DateUpdate = date };
            db.LastUpdateInfos.Add(info);
            db.SaveChanges();
            var cell = db.MapCells.Single(c => c.IdTown == town && c.X == x && c.Y == y);
            cell.IdFloorLastUpdateInfo = info.IdLastUpdateInfo;
            if (soulUid is not null)
            {
                var item = db.Items.FirstOrDefault(i => i.Uid == soulUid);
                if (item is null)
                {
                    item = new Item { IdItem = new Random().Next(1, int.MaxValue), Uid = soulUid };
                    db.Items.Add(item);
                    db.SaveChanges();
                }
                db.MapCellItems.Add(new MapCellItem { IdCell = cell.IdCell, IdItem = item.IdItem, Count = 1, IsBroken = false });
            }
            db.SaveChanges();
        }

        private void SeedZone(int town, int x, int y, DateTime createdAt)
        {
            var db = NewContext();
            db.MapSoulZones.Add(new MapSoulZone { IdTown = town, X = x, Y = y, CreatedAt = createdAt });
            db.SaveChanges();
        }

        private List<MapSoulZone> Zones(int town) => NewContext().MapSoulZones.AsNoTracking().Where(z => z.IdTown == town).OrderBy(z => z.X).ThenBy(z => z.Y).ToList();

        private static StringContent Json(string json) => new(json, Encoding.UTF8, "application/json");

        private static HttpClient ClientFor(Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> factory, int userId)
        {
            using var scope = factory.Services.CreateScope();
            var token = scope.ServiceProvider.GetRequiredService<IAuthenticationService>()
                .CreateToken(new SimpleMeDto { Id = userId, UserName = "test-user-" + userId }, "irrelevant-user-key").AccessToken;
            var client = factory.CreateClient();
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        private async Task<HttpResponseMessage> GetMapResponse(HttpClient client, int town) => await client.GetAsync($"/Fetcher/Map?townId={town}");

        private static async Task<JsonElement> SoulZonesOf(HttpResponseMessage response)
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            return JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("soulZones").Clone();
        }

        [Fact]
        public async Task GetMap_ServesResolvedSoulZones()
        {
            var (town, user, _) = SeedTownWithSquare();
            var created = Seconds(DateTime.UtcNow.AddHours(-1));
            SeedZone(town, ZoneX, ZoneY, created);
            SetFloorDate(town, ZoneX - 1, ZoneY - 1, created.AddMinutes(10));

            var soulZones = await SoulZonesOf(await GetMapResponse(ClientFor(_factory, user), town));

            var zone = soulZones.GetProperty("zones").EnumerateArray().Single();
            zone.GetProperty("x").GetInt32().Should().Be(ZoneX);
            zone.GetProperty("y").GetInt32().Should().Be(ZoneY);
            zone.GetProperty("cells").GetArrayLength().Should().Be(3);
            soulZones.GetProperty("foundCells").GetArrayLength().Should().Be(0);
        }

        [Theory]
        [InlineData("soul_blue_#00")]
        [InlineData("soul_blue_#01")]
        [InlineData("soul_red_#00")]
        public async Task GetMap_SoulOnFloor_IsFoundCellAndLocalizesZone(string uid)
        {
            var (town, user, _) = SeedTownWithSquare();
            var created = Seconds(DateTime.UtcNow.AddHours(-1));
            SeedZone(town, ZoneX, ZoneY, created);
            SetFloorDate(town, ZoneX, ZoneY - 1, created.AddMinutes(10), uid);

            var soulZones = await SoulZonesOf(await GetMapResponse(ClientFor(_factory, user), town));

            soulZones.GetProperty("foundCells").EnumerateArray().Select(c => (c.GetProperty("x").GetInt32(), c.GetProperty("y").GetInt32()))
                .Should().BeEquivalentTo(new[] { (ZoneX, ZoneY - 1) });
            soulZones.GetProperty("zones").EnumerateArray().Single().GetProperty("cells").GetArrayLength().Should().Be(1);
        }

        [Fact]
        public async Task GetMap_WithVersionId_HasNullSoulZones()
        {
            var (town, user, _) = SeedTownWithSquare();
            SeedZone(town, ZoneX, ZoneY, Seconds(DateTime.UtcNow.AddHours(-1)));
            var db = NewContext();
            var version = new MapHistoryVersion { IdTown = town, Day = Day - 1, DateUpdate = DateTime.UtcNow };
            db.MapHistoryVersions.Add(version);
            db.SaveChanges();

            var response = await ClientFor(_factory, user).GetAsync($"/Fetcher/Map?townId={town}&versionId={version.IdMapHistoryVersion}");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("soulZones").ValueKind.Should().Be(JsonValueKind.Null);
        }

        [Fact]
        public async Task AddSoulZone_ThenGetMap_ContainsIt()
        {
            var (town, user, _) = SeedTownWithSquare();
            var client = ClientFor(_factory, user);

            var add = await client.PostAsync($"/Map/SoulZone?townId={town}", Json($"{{\"x\":{ZoneX},\"y\":{ZoneY}}}"));

            add.StatusCode.Should().Be(HttpStatusCode.OK);
            var stored = Zones(town).Should().ContainSingle().Subject;
            (stored.X, stored.Y, stored.IdUser).Should().Be((ZoneX, ZoneY, (int?)user));
            var soulZones = await SoulZonesOf(await GetMapResponse(client, town));
            soulZones.GetProperty("zones").EnumerateArray().Single().GetProperty("cells").GetArrayLength().Should().Be(4);
        }

        [Fact]
        public async Task AddSoulZone_Twice_KeepsFirstCreatedAt()
        {
            var (town, user, _) = SeedTownWithSquare();
            var created = Seconds(DateTime.UtcNow.AddHours(-3));
            SeedZone(town, ZoneX, ZoneY, created);

            var add = await ClientFor(_factory, user).PostAsync($"/Map/SoulZone?townId={town}", Json($"{{\"x\":{ZoneX},\"y\":{ZoneY}}}"));

            add.StatusCode.Should().Be(HttpStatusCode.OK);
            Zones(town).Should().ContainSingle().Which.CreatedAt.Should().Be(created);
        }

        [Fact]
        public async Task RemoveSoulZone_DeletesIt()
        {
            var (town, user, _) = SeedTownWithSquare();
            SeedZone(town, ZoneX, ZoneY, Seconds(DateTime.UtcNow));
            SeedZone(town, 20, 20, Seconds(DateTime.UtcNow));

            var response = await ClientFor(_factory, user).DeleteAsync($"/Map/SoulZone?townId={town}&x={ZoneX}&y={ZoneY}");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            Zones(town).Should().ContainSingle().Which.X.Should().Be(20);
        }

        [Fact]
        public async Task RemoveSoulZone_Unknown_IsNoOp()
        {
            var (town, user, _) = SeedTownWithSquare();
            SeedZone(town, 20, 20, Seconds(DateTime.UtcNow));

            var response = await ClientFor(_factory, user).DeleteAsync($"/Map/SoulZone?townId={town}&x={ZoneX}&y={ZoneY}");

            response.StatusCode.Should().Be(HttpStatusCode.OK);
            Zones(town).Should().ContainSingle();
        }

        [Fact]
        public async Task AddSoulZone_OutsideTown_Is403()
        {
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<ITownAccessService, TownAccessService>()));
            var (town, _, outsider) = SeedTownWithSquare();

            var response = await ClientFor(factory, outsider).PostAsync($"/Map/SoulZone?townId={town}", Json($"{{\"x\":{ZoneX},\"y\":{ZoneY}}}"));

            response.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            Zones(town).Should().BeEmpty();
        }

        [Fact]
        public async Task AddSoulZone_ChangesMapETag()
        {
            var (town, user, _) = SeedTownWithSquare();
            var client = ClientFor(_factory, user);
            var before = (await GetMapResponse(client, town)).Headers.ETag?.Tag;

            await client.PostAsync($"/Map/SoulZone?townId={town}", Json($"{{\"x\":{ZoneX},\"y\":{ZoneY}}}"));
            var after = (await GetMapResponse(client, town)).Headers.ETag?.Tag;

            before.Should().NotBeNullOrEmpty();
            after.Should().NotBeNullOrEmpty().And.NotBe(before);
        }

        private void ReplaceFromShaman(int town, int user, IReadOnlyList<(int X, int Y)> anchors, DateTime now)
        {
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            scope.ServiceProvider.GetRequiredService<ISoulZoneService>().ReplaceFromShaman(db, town, user, anchors, now);
            db.SaveChanges();
        }

        [Fact]
        public void ReplaceFromShaman_KeepsExistingCreatedAt_DeletesMissing_AddsNew()
        {
            var (town, user, _) = SeedTownWithSquare();
            var created = Seconds(DateTime.UtcNow.AddHours(-3));
            var now = Seconds(DateTime.UtcNow);
            SeedZone(town, ZoneX, ZoneY, created);
            SeedZone(town, 20, 20, created);

            ReplaceFromShaman(town, user, new[] { (ZoneX, ZoneY), (12, 12) }, now);

            var zones = Zones(town);
            zones.Select(z => (z.X, z.Y)).Should().Equal((ZoneX, ZoneY), (12, 12));
            zones[0].CreatedAt.Should().Be(created);
            zones[1].CreatedAt.Should().Be(now);
            zones[1].IdUser.Should().Be(user);
        }

        [Fact]
        public void ReplaceFromShaman_ZoneAtZeroCells_RestartsWithTodayDate()
        {
            var (town, user, _) = SeedTownWithSquare();
            var created = Seconds(DateTime.UtcNow.AddHours(-3));
            var now = Seconds(DateTime.UtcNow);
            SeedZone(town, ZoneX, ZoneY, created);
            foreach (var (x, y) in new[] { (ZoneX - 1, ZoneY - 1), (ZoneX, ZoneY - 1), (ZoneX - 1, ZoneY), (ZoneX, ZoneY) })
            {
                SetFloorDate(town, x, y, created.AddMinutes(10));
            }

            ReplaceFromShaman(town, user, new[] { (ZoneX, ZoneY) }, now);

            Zones(town).Should().ContainSingle().Which.CreatedAt.Should().Be(now);
        }
    }
}
