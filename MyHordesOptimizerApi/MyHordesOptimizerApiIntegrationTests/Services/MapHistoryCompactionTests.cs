using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Requiert 2026_12_02_map_history.sql sur la base de test.</summary>
    public class MapHistoryCompactionTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 3;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapHistoryCompactionTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private sealed record Seed(int Town, int Alive, int Dead);

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        /// <summary>Ville au jour 3 avec les cases A (0,0) et B (1,0), historique vidé.</summary>
        private Seed SeedTown()
        {
            var db = NewContext();
            var (town, alive, dead, _) = AttackTestSupport.SeedTown(db, Day);
            db.MapCells.Add(new MapCell { IdTown = town, X = 0, Y = 0, NbZombie = 1 });
            db.MapCells.Add(new MapCell { IdTown = town, X = 1, Y = 0, NbZombie = 1 });
            db.SaveChanges();
            db.MapHistoryVersions.Where(v => v.IdTown == town).ExecuteDelete();
            return new Seed(town, alive, dead);
        }

        private static string State(int zombies) => MapCellState.From(new MapCell { NbZombie = zombies }, [], [], Day).ToJson();

        /// <summary>Version écrite directement (l'intercepteur ignore les tables d'historique) ; cells = (x, zombies) en y = 0.</summary>
        private int AddVersion(int town, int day, (int X, int Zombies)[] cells, (int User, int X)[]? citizens = null)
        {
            var db = NewContext();
            var version = new MapHistoryVersion { IdTown = town, Day = day, DateUpdate = DateTime.UtcNow };
            foreach (var (x, zombies) in cells)
            {
                version.MapCellHistories.Add(new MapCellHistory { IdTown = town, X = x, Y = 0, State = State(zombies) });
            }
            foreach (var (user, x) in citizens ?? [])
            {
                version.MapCitizenHistories.Add(new MapCitizenHistory { IdTown = town, IdUser = user, PositionX = x, PositionY = 0, Dead = false });
            }
            db.MapHistoryVersions.Add(version);
            db.SaveChanges();
            return version.IdMapHistoryVersion;
        }

        /// <summary>Change la case B dans un scope neuf, au jour donné : crée une version de ce jour.</summary>
        private void WriteOnDay(int town, int day, int zombies)
        {
            using var _ = MapHistoryScope.Begin(town, day, 0);
            var db = NewContext();
            db.MapCells.Single(c => c.IdTown == town && c.X == 1 && c.Y == 0).NbZombie = zombies;
            db.SaveChanges();
        }

        private List<MapHistoryVersion> Versions(int town)
        {
            return NewContext().MapHistoryVersions.AsNoTracking()
                .Include(v => v.MapCellHistories)
                .Include(v => v.MapCitizenHistories)
                .Where(v => v.IdTown == town)
                .OrderBy(v => v.IdMapHistoryVersion)
                .ToList();
        }

        private static int Zombies(MapCellHistory line) => ((JsonElement)MapCellState.FromJson(line.State).Fields["NbZombie"]!).GetInt32();

        private static Dictionary<int, int> CellsOf(MapHistoryVersion version) => version.MapCellHistories.ToDictionary(l => l.X, Zombies);

        [Fact]
        public void NouveauJour_GardeLaDerniereLigneDeChaqueCaseParJourEcoule()
        {
            var seed = SeedTown();
            var v1 = AddVersion(seed.Town, Day, [(0, 11), (1, 12)], [(seed.Alive, 0), (seed.Dead, 0)]);
            var v2 = AddVersion(seed.Town, Day, [(0, 21)], [(seed.Alive, 1)]);

            WriteOnDay(seed.Town, Day + 1, 31);

            var versions = Versions(seed.Town);
            versions.Select(v => v.IdMapHistoryVersion).Should().NotContain(v1);
            var day3 = versions.Where(v => v.Day == Day).Should().ContainSingle().Subject;
            day3.IdMapHistoryVersion.Should().Be(v2);
            CellsOf(day3).Should().Equal(new Dictionary<int, int> { [0] = 21, [1] = 12 });
            day3.MapCitizenHistories.ToDictionary(c => c.IdUser, c => c.PositionX).Should().Equal(new Dictionary<int, int?> { [seed.Alive] = 1, [seed.Dead] = 0 });
            var day4 = versions.Where(v => v.Day == Day + 1).Should().ContainSingle().Subject;
            CellsOf(day4).Should().Equal(new Dictionary<int, int> { [1] = 31 });
        }

        [Fact]
        public void PlusieursJoursSautes_CompacteChacun()
        {
            var seed = SeedTown();
            AddVersion(seed.Town, Day - 1, [(0, 11)]);
            var v2 = AddVersion(seed.Town, Day - 1, [(0, 21)]);
            AddVersion(seed.Town, Day, [(0, 31), (1, 32)]);
            var v4 = AddVersion(seed.Town, Day, [(1, 42)]);

            WriteOnDay(seed.Town, Day + 2, 51);

            var versions = Versions(seed.Town);
            versions.Select(v => (v.IdMapHistoryVersion, v.Day)).Take(2).Should().Equal((v2, Day - 1), (v4, Day));
            CellsOf(versions[0]).Should().Equal(new Dictionary<int, int> { [0] = 21 });
            CellsOf(versions[1]).Should().Equal(new Dictionary<int, int> { [0] = 31, [1] = 42 });
            versions.Should().HaveCount(3);
            versions[2].Day.Should().Be(Day + 2);
        }

        [Fact]
        public void Compactage_Idempotent()
        {
            var seed = SeedTown();
            AddVersion(seed.Town, Day, [(0, 11), (1, 12)]);
            AddVersion(seed.Town, Day, [(0, 21)]);
            WriteOnDay(seed.Town, Day + 1, 31);
            var afterFirst = Versions(seed.Town).Where(v => v.Day == Day).Select(v => (v.IdMapHistoryVersion, Cells: CellsOf(v))).ToList();

            WriteOnDay(seed.Town, Day + 2, 41);

            var versions = Versions(seed.Town);
            versions.Where(v => v.Day == Day).Select(v => (v.IdMapHistoryVersion, Cells: CellsOf(v))).Should().BeEquivalentTo(afterFirst);
            versions.Select(v => v.Day).Should().Equal(Day, Day + 1, Day + 2);
        }

        [Fact]
        public void JourInferieur_NeCompacteRien()
        {
            var seed = SeedTown();
            var v1 = AddVersion(seed.Town, Day, [(0, 11), (1, 12)]);
            var v2 = AddVersion(seed.Town, Day, [(0, 21)]);
            var v3 = AddVersion(seed.Town, Day + 2, [(1, 32)]);

            WriteOnDay(seed.Town, Day + 1, 41);

            var versions = Versions(seed.Town);
            versions.Take(3).Select(v => (v.IdMapHistoryVersion, v.MapCellHistories.Count)).Should().Equal((v1, 2), (v2, 1), (v3, 1));
            versions.Should().HaveCount(4);
            versions[3].Day.Should().Be(Day + 2);
        }

        [Fact]
        public void EcritureTardive_EtatConstruitAvecLesFouillesDuJourJournalise()
        {
            var seed = SeedTown();
            using (MapHistoryScope.Begin(seed.Town, Day + 1, 0))
            {
                var db = NewContext();
                var cellA = db.MapCells.Single(c => c.IdTown == seed.Town && c.X == 0 && c.Y == 0);
                db.MapCellDigs.Add(new MapCellDig { IdCell = cellA.IdCell, IdUser = seed.Alive, Day = Day + 1, NbSucces = 1, NbTotalDig = 2 });
                db.SaveChanges();
            }

            var late = NewContext();
            late.MapCells.Single(c => c.IdTown == seed.Town && c.X == 0 && c.Y == 0).NbZombie = 9;
            late.SaveChanges();

            var version = Versions(seed.Town).Last();
            version.Day.Should().Be(Day + 1);
            var line = version.MapCellHistories.Should().ContainSingle().Subject;
            MapCellState.FromJson(line.State).Digs.Should().ContainSingle()
                .Which.Should().Match<CellDigState>(d => d.IdUser == seed.Alive && d.Day == Day + 1);
        }

        [Fact]
        public void EcritureTardive_PuisNouveauJour_LeDernierEtatResteCeluiDuJourLePlusRecent()
        {
            var seed = SeedTown();
            AddVersion(seed.Town, Day, [(0, 40), (1, 41)]);
            AddVersion(seed.Town, Day + 1, [(0, 50)]);
            WriteOnDay(seed.Town, Day, 60);
            var late = Versions(seed.Town).Last();

            WriteOnDay(seed.Town, Day + 2, 70);

            var lastOfA = NewContext().MapCellHistories.AsNoTracking()
                .Where(h => h.IdTown == seed.Town && h.X == 0 && h.Y == 0)
                .OrderByDescending(h => h.IdMapHistoryVersion)
                .First();
            Zombies(lastOfA).Should().Be(50);
            late.Day.Should().Be(Day + 1);
        }

        [Fact]
        public async Task MajDesOutils_JourMyHordesEnAvance_VersionAuNouveauJour()
        {
            var seed = SeedTown();
            AddVersion(seed.Town, Day, [(0, 1), (1, 1)]);
            var repo = new MapHistoryCaptureTests.MapResponseRepository(seed.Town, seed.Alive, new List<MyHordesZone> { new() { X = 1, Y = 0, Danger = 3 } }, Day + 1);
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => repo)));

            var scope = factory.Services.CreateScope();
            var userInfo = scope.ServiceProvider.GetRequiredService<IUserInfoProvider>();
            userInfo.UserId = seed.Alive;
            userInfo.TownDetail = new SimpleMeTownDetailDto { TownId = seed.Town };
            var response = await scope.ServiceProvider.GetRequiredService<IExternalToolsService>().UpdateExternalsTools(MapHistoryCaptureTests.MapRequest(seed.Town));
            response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());

            var last = Versions(seed.Town).Last();
            (last.Day, last.IdUser).Should().Be((Day + 1, (int?)seed.Alive));
        }
    }
}
