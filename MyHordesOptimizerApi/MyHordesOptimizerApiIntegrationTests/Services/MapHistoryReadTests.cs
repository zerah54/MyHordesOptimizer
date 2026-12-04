using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Requiert 2026_12_02_map_history.sql sur la base de test.</summary>
    public class MapHistoryReadTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapHistoryReadTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private sealed record Seed(int Town, int Alive, int Dead, int CellA, int CellB);

        /// <summary>État d'une case pour une version écrite à la main.</summary>
        private sealed record CellAt(int X, int Zombies, CellItemState[]? Items = null, CellDigState[]? Digs = null);

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private IMyHordesFetcherService NewFetcher() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IMyHordesFetcherService>();

        /// <summary>Ville au jour donné, cases actuelles A (0,0) et B (1,0) à 5 zombies, vivant en A, historique vidé.</summary>
        private Seed SeedTown(int day)
        {
            var db = NewContext();
            var (town, alive, dead, _) = AttackTestSupport.SeedTown(db, day);
            var a = new MapCell { IdTown = town, X = 0, Y = 0, NbZombie = 5 };
            var b = new MapCell { IdTown = town, X = 1, Y = 0, NbZombie = 5 };
            db.MapCells.AddRange(a, b);
            var citizen = db.TownCitizens.Single(c => c.IdTown == town && c.IdUser == alive);
            citizen.PositionX = 0;
            citizen.PositionY = 0;
            db.SaveChanges();
            db.MapHistoryVersions.Where(v => v.IdTown == town).ExecuteDelete();
            return new Seed(town, alive, dead, a.IdCell, b.IdCell);
        }

        /// <summary>Version écrite directement (l'intercepteur ignore les tables d'historique) ; cases en y = 0.</summary>
        private int AddVersion(int town, int day, CellAt[] cells, (int User, int X)[]? citizens = null, int? author = null)
        {
            var db = NewContext();
            var version = new MapHistoryVersion { IdTown = town, Day = day, DateUpdate = DateTime.UtcNow, IdUser = author };
            foreach (var cell in cells)
            {
                var state = MapCellState.From(new MapCell { NbZombie = cell.Zombies }, [], [], day);
                state.Items = (cell.Items ?? []).ToList();
                state.Digs = (cell.Digs ?? []).ToList();
                version.MapCellHistories.Add(new MapCellHistory { IdTown = town, X = cell.X, Y = 0, State = state.ToJson() });
            }
            foreach (var (user, x) in citizens ?? [])
            {
                version.MapCitizenHistories.Add(new MapCitizenHistory { IdTown = town, IdUser = user, PositionX = x, PositionY = 0, Dead = false });
            }
            db.MapHistoryVersions.Add(version);
            db.SaveChanges();
            return version.IdMapHistoryVersion;
        }

        private static MyHordesOptimizerCellDto Cell(MyHordesOptimizerMapDto map, int x) => map.Cells.Single(c => c.X == x && c.Y == 0);

        private static int FirstItemId(MhoContext db) => db.Items.Where(i => !i.IsObsolete).OrderBy(i => i.IdItem).First().IdItem;

        [Fact]
        public void Versions_JoursEcoulesUneSeule_JourCourantToutes()
        {
            var seed = SeedTown(4);
            AddVersion(seed.Town, 3, [new(0, 1)]);
            var v2 = AddVersion(seed.Town, 3, [new(0, 2)], author: seed.Alive);
            var v3 = AddVersion(seed.Town, 4, [new(0, 3)]);
            var v4 = AddVersion(seed.Town, 4, [new(0, 4)]);

            var versions = NewFetcher().GetMapVersions(seed.Town);

            versions.Select(v => (v.VersionId, v.Day)).Should().Equal((v2, 3), (v3, 4), (v4, 4));
            versions[0].UserName.Should().Be("test-alive-" + seed.Alive);
            versions[1].UserName.Should().BeNull();
            versions[0].UpdateTime.Kind.Should().Be(DateTimeKind.Utc);
        }

        [Fact]
        public void Versions_JourDeLaVilleEnAvance_DernierJourJournaliseReduitASaDerniere()
        {
            var seed = SeedTown(5);
            AddVersion(seed.Town, 3, [new(0, 1)]);
            var v2 = AddVersion(seed.Town, 3, [new(0, 2)]);
            AddVersion(seed.Town, 4, [new(0, 3)]);
            var v4 = AddVersion(seed.Town, 4, [new(0, 4)]);

            NewFetcher().GetMapVersions(seed.Town).Select(v => v.VersionId).Should().Equal(v2, v4);
        }

        [Fact]
        public void Versions_VilleSansHistorique_ListeVide()
        {
            var seed = SeedTown(3);

            NewFetcher().GetMapVersions(seed.Town).Should().BeEmpty();
        }

        [Fact]
        public void GetMap_ALaVersion_RenvoieLEtatDeCetteVersion()
        {
            var seed = SeedTown(3);
            var v1 = AddVersion(seed.Town, 3, [new(0, 2), new(1, 5)]);
            AddVersion(seed.Town, 3, [new(0, 5)]);

            var past = NewFetcher().GetMap(seed.Town, v1)!;
            var now = NewFetcher().GetMap(seed.Town)!;

            Cell(past, 0).NbZombie.Should().Be(2);
            Cell(past, 0).CellId.Should().Be(seed.CellA);
            Cell(past, 1).NbZombie.Should().Be(5);
            Cell(now, 0).NbZombie.Should().Be(5);
        }

        [Fact]
        public void GetMap_ALaVersion_CitoyensALeurPositionDAlors()
        {
            var seed = SeedTown(3);
            var v1 = AddVersion(seed.Town, 3, [new(0, 5), new(1, 5)], [(seed.Alive, 1)]);
            AddVersion(seed.Town, 3, [], [(seed.Alive, 0)]);

            var past = NewFetcher().GetMap(seed.Town, v1)!;

            Cell(past, 1).Citizens.Select(c => c.Id).Should().Equal(seed.Alive);
            Cell(past, 1).Citizens.Single().Name.Should().Be("test-alive-" + seed.Alive);
            Cell(past, 0).Citizens.Should().BeEmpty();
        }

        [Fact]
        public void GetMap_ALaVersion_ObjetsEtFouillesDAlors()
        {
            var seed = SeedTown(3);
            var item = FirstItemId(NewContext());
            var v1 = AddVersion(seed.Town, 3, [new(0, 5, [new CellItemState(item, false, 3)], [new CellDigState(seed.Alive, 3, 2, 4, null)])]);
            AddVersion(seed.Town, 3, [new(0, 6)]);

            var past = NewFetcher().GetMap(seed.Town, v1)!;
            var digs = NewFetcher().GetMapDigs(seed.Town, v1)!.ToList();

            Cell(past, 0).Items.Select(i => (i.Id, i.Count, i.IsBroken)).Should().Equal((item, 3, false));
            Cell(past, 0).TotalSucces.Should().Be(2);
            var dig = digs.Should().ContainSingle().Subject;
            (dig.CellId, dig.X, dig.Y, dig.Day, dig.DiggerId, dig.NbSucces, dig.NbTotalDig).Should().Be((seed.CellA, 0, 0, 3, seed.Alive, 2, 4));
            dig.DiggerName.Should().Be("test-alive-" + seed.Alive);
        }

        [Fact]
        public void GetMap_VersionDUneAutreVille_Null()
        {
            var seed = SeedTown(3);
            var other = SeedTown(3);
            var vOther = AddVersion(other.Town, 3, [new(0, 2)]);

            NewFetcher().GetMap(seed.Town, vOther).Should().BeNull();
            NewFetcher().GetMapDigs(seed.Town, vOther).Should().BeNull();
            NewFetcher().GetMap(seed.Town, int.MaxValue).Should().BeNull();
        }

        [Fact]
        public void GetMap_JourEcoule_EtatDeFinDeJournee()
        {
            var seed = SeedTown(4);
            var masked = AddVersion(seed.Town, 3, [new(0, 1), new(1, 1)]);
            var endOfDay3 = AddVersion(seed.Town, 3, [new(0, 7)]);
            AddVersion(seed.Town, 4, [new(0, 9)]);

            var past = NewFetcher().GetMap(seed.Town, endOfDay3)!;

            past.Day.Should().Be(3);
            Cell(past, 0).NbZombie.Should().Be(7);
            Cell(past, 1).NbZombie.Should().Be(1);
            NewFetcher().GetMap(seed.Town, masked).Should().BeNull();
        }

        [Fact]
        public void GetMapDigs_JourEcoule_FouillesDeChaqueJour()
        {
            var seed = SeedTown(4);
            AddVersion(seed.Town, 2, [new(0, 5, Digs: [new CellDigState(seed.Alive, 2, 1, 1, null)]), new(1, 5)]);
            var day3 = AddVersion(seed.Town, 3, [new(0, 6)]);
            AddVersion(seed.Town, 4, [new(0, 7, Digs: [new CellDigState(seed.Alive, 4, 1, 1, null)])]);

            var digs = NewFetcher().GetMapDigs(seed.Town, day3)!.ToList();

            digs.Select(d => (d.X, d.Day, d.DiggerId)).Should().Equal((0, 2, seed.Alive));
        }

        [Fact]
        public void ETag_NouvelleVersionSansChangerLaCarte_ChangeMapEtMapDigs()
        {
            var seed = SeedTown(3);
            var db = NewContext();
            db.MapCellDigs.Add(new MapCellDig { IdCell = seed.CellA, IdUser = seed.Alive, Day = 3, NbSucces = 1 });
            db.SaveChanges();
            db.MapHistoryVersions.Where(v => v.IdTown == seed.Town).ExecuteDelete();
            AddVersion(seed.Town, 3, [new(0, 5)]);
            var etags = _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IETagVersionService>();
            var map1 = etags.GetVersion(ETagResource.Map, seed.Town, seed.Alive);
            var digs1 = etags.GetVersion(ETagResource.MapDigs, seed.Town, seed.Alive);

            AddVersion(seed.Town, 3, [new(0, 6)]);

            etags.GetVersion(ETagResource.Map, seed.Town, seed.Alive).Should().NotBe(map1);
            etags.GetVersion(ETagResource.MapDigs, seed.Town, seed.Alive).Should().NotBe(digs1);
        }

        [Fact]
        public void ETag_ChangementDeJour_ChangeMapDigs()
        {
            var seed = SeedTown(3);
            var db = NewContext();
            db.MapCellDigs.Add(new MapCellDig { IdCell = seed.CellA, IdUser = seed.Alive, Day = 3, NbSucces = 1 });
            db.SaveChanges();
            var etags = _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IETagVersionService>();
            var digs1 = etags.GetVersion(ETagResource.MapDigs, seed.Town, seed.Alive);

            db.Towns.Single(t => t.IdTown == seed.Town).Day = 4;
            db.SaveChanges();

            etags.GetVersion(ETagResource.MapDigs, seed.Town, seed.Alive).Should().NotBe(digs1);
        }

        [Fact]
        public async Task Http_VersionsEtVersionInconnue()
        {
            var seed = SeedTown(3);
            var v1 = AddVersion(seed.Town, 3, [new(0, 2)]);
            var client = AttackTestSupport.CreateClientFor(_factory, seed.Alive);

            (await client.GetAsync($"Fetcher/Map/Versions?townId={seed.Town}")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await client.GetAsync($"Fetcher/Map?townId={seed.Town}&versionId={v1}")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await client.GetAsync($"Fetcher/Map?townId={seed.Town}&versionId={int.MaxValue}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
            (await client.GetAsync($"Fetcher/MapDigs?townId={seed.Town}&versionId={int.MaxValue}")).StatusCode.Should().Be(HttpStatusCode.NotFound);
            var db = NewContext();
            int unknown;
            do { unknown = Random.Shared.Next(1, PreTownIds.Offset); } while (db.Towns.Any(t => t.MapId == unknown || t.IdTown == -unknown));
            (await client.GetAsync($"Fetcher/Map?townId={unknown}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        }
    }
}
