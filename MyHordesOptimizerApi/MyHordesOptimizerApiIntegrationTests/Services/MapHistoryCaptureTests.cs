using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Digs;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Models.ExternalTools;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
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
    public class MapHistoryCaptureTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 3;
        private const int CellCount = 4;
        private const int CitizenCount = 2;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapHistoryCaptureTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private sealed record Seed(int Town, int Alive, int Dead, int ItemId);

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        /// <summary>Ville de 4 cases (0..1, 0..1, 2 zombies), un objet en (0,0), 2 citoyens sans position ; l'insertion crée la version de départ.</summary>
        private Seed SeedTownWithCells(bool purgeHistory = false, bool digOnOrigin = false)
        {
            var db = NewContext();
            var (town, alive, dead, _) = AttackTestSupport.SeedTown(db, Day);
            var itemId = db.Items.AsNoTracking().Select(i => i.IdItem).First();
            for (var x = 0; x < 2; x++)
            {
                for (var y = 0; y < 2; y++)
                {
                    db.MapCells.Add(new MapCell { IdTown = town, X = x, Y = y, NbZombie = 2 });
                }
            }
            db.SaveChanges();
            var origin = db.MapCells.Single(c => c.IdTown == town && c.X == 0 && c.Y == 0);
            db.MapCellItems.Add(new MapCellItem { IdCell = origin.IdCell, IdItem = itemId, IsBroken = false, Count = 1 });
            if (digOnOrigin)
            {
                db.MapCellDigs.Add(new MapCellDig { IdCell = origin.IdCell, IdUser = alive, Day = Day, NbSucces = 1, NbTotalDig = 2 });
            }
            db.SaveChanges();
            if (purgeHistory)
            {
                db.MapHistoryVersions.Where(v => v.IdTown == town).ExecuteDelete();
            }
            return new Seed(town, alive, dead, itemId);
        }

        private static MapCell Cell(MhoContext db, int town, int x, int y) => db.MapCells.Single(c => c.IdTown == town && c.X == x && c.Y == y);

        private List<MapHistoryVersion> Versions(int town)
        {
            return NewContext().MapHistoryVersions.AsNoTracking()
                .Include(v => v.MapCellHistories)
                .Include(v => v.MapCitizenHistories)
                .Where(v => v.IdTown == town)
                .OrderBy(v => v.IdMapHistoryVersion)
                .ToList();
        }

        [Fact]
        public void PremiereEcriture_VersionAvecToutesLesCasesEtCitoyens()
        {
            var seed = SeedTownWithCells(purgeHistory: true);

            var db = NewContext();
            Cell(db, seed.Town, 1, 1).NbZombie = 7;
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().ContainSingle();
            versions[0].MapCellHistories.Should().HaveCount(CellCount);
            versions[0].MapCitizenHistories.Should().HaveCount(CitizenCount);
        }

        [Fact]
        public void PremiereCaptureCitoyenSeul_LaPremiereCaptureDeCasePrendToutesLesCases()
        {
            var seed = SeedTownWithCells(purgeHistory: true);

            var db = NewContext();
            var citizen = db.TownCitizens.Single(c => c.IdTown == seed.Town && c.IdUser == seed.Alive);
            citizen.PositionX = 1;
            citizen.PositionY = 1;
            db.SaveChanges();
            Versions(seed.Town).Should().BeEmpty();

            Cell(db, seed.Town, 0, 1).NbZombie = 4;
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().ContainSingle();
            versions.Last().MapCellHistories.Should().HaveCount(CellCount);
            versions.Last().MapCitizenHistories.Should().HaveCount(CitizenCount);
        }

        [Fact]
        public void EcritureSansChangement_AucuneVersion()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            foreach (var cell in db.MapCells.Where(c => c.IdTown == seed.Town).ToList())
            {
                db.Entry(cell).State = EntityState.Modified;
            }
            db.SaveChanges();

            Versions(seed.Town).Should().HaveCount(before);
        }

        [Fact]
        public void FraicheurSeule_AucuneVersion()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            var lastUpdate = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            db.LastUpdateInfos.Add(lastUpdate);
            db.SaveChanges();
            Cell(db, seed.Town, 0, 1).IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo;
            db.SaveChanges();

            Versions(seed.Town).Should().HaveCount(before);
        }

        [Fact]
        public void ObjetsRemplacesALIdentique_AucuneVersion()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            var cell = Cell(db, seed.Town, 0, 0);
            var items = db.MapCellItems.Where(i => i.IdCell == cell.IdCell).ToList();
            db.MapCellItems.RemoveRange(items);
            db.MapCellItems.AddRange(items.Select(i => new MapCellItem { IdCell = i.IdCell, IdItem = i.IdItem, IsBroken = i.IsBroken, Count = i.Count }).ToList());
            db.SaveChanges();

            Versions(seed.Town).Should().HaveCount(before);
        }

        [Fact]
        public void ChangementDeZombies_UneVersionUneLigne()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            Cell(db, seed.Town, 1, 0).NbZombie = 5;
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            var line = versions.Last().MapCellHistories.Should().ContainSingle().Subject;
            (line.X, line.Y).Should().Be((1, 0));
            ((JsonElement)MapCellState.FromJson(line.State).Fields["NbZombie"]!).GetInt32().Should().Be(5);
            versions.Last().MapCitizenHistories.Should().BeEmpty();
        }

        [Fact]
        public void ChangementObjet_UneLigneAvecLeContenuFinal()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            db.MapCellItems.Add(new MapCellItem { IdCell = Cell(db, seed.Town, 1, 1).IdCell, IdItem = seed.ItemId, IsBroken = true, Count = 3 });
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            var line = versions.Last().MapCellHistories.Should().ContainSingle().Subject;
            (line.X, line.Y).Should().Be((1, 1));
            MapCellState.FromJson(line.State).Items.Should().Equal(new CellItemState(seed.ItemId, true, 3));
        }

        [Fact]
        public void FouilleDuJour_UneLigne_FouilleAutreJour_Rien()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            db.MapCellDigs.Add(new MapCellDig { IdCell = Cell(db, seed.Town, 0, 1).IdCell, IdUser = seed.Alive, Day = Day, NbSucces = 1, NbTotalDig = 1 });
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            versions.Last().MapCellHistories.Should().ContainSingle().Which.Should().Match<MapCellHistory>(l => l.X == 0 && l.Y == 1);

            db.MapCellDigs.Add(new MapCellDig { IdCell = Cell(db, seed.Town, 1, 1).IdCell, IdUser = seed.Alive, Day = Day - 1, NbSucces = 1, NbTotalDig = 1 });
            db.SaveChanges();

            Versions(seed.Town).Should().HaveCount(before + 1);
        }

        [Fact]
        public void DeplacementCitoyen_UneLigneCitoyen()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            var citizen = db.TownCitizens.Single(c => c.IdTown == seed.Town && c.IdUser == seed.Alive);
            citizen.PositionX = 1;
            citizen.PositionY = 0;
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            versions.Last().MapCellHistories.Should().BeEmpty();
            var line = versions.Last().MapCitizenHistories.Should().ContainSingle().Subject;
            (line.IdUser, line.PositionX, line.PositionY).Should().Be((seed.Alive, 1, 0));
        }

        [Fact]
        public void CaseAjoutee_JournaliseeParCoordonnees()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            db.MapCells.Add(new MapCell { IdTown = seed.Town, X = 5, Y = 6, NbZombie = 1 });
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            versions.Last().MapCellHistories.Should().ContainSingle().Which.Should().Match<MapCellHistory>(l => l.X == 5 && l.Y == 6);
        }

        [Fact]
        public void Auteur_EtJour()
        {
            var seed = SeedTownWithCells();

            var scope = _factory.Services.CreateScope();
            var userInfo = scope.ServiceProvider.GetRequiredService<IUserInfoProvider>();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            userInfo.UserId = seed.Alive;
            Cell(db, seed.Town, 0, 0).NbZombie = 9;
            db.SaveChanges();

            var authored = Versions(seed.Town).Last();
            authored.IdUser.Should().Be(seed.Alive);
            authored.Day.Should().Be(Day);

            userInfo.UserId = 0;
            Cell(db, seed.Town, 0, 0).NbZombie = 10;
            db.SaveChanges();

            Versions(seed.Town).Last().IdUser.Should().BeNull();
        }

        [Fact]
        public void LoginRattachantDesVillesDHistorique_AucunHistorique()
        {
            var db = NewContext();
            var (town, _, _, outsider) = AttackTestSupport.SeedTown(db, Day);
            var townEntity = db.Towns.Single(t => t.IdTown == town);
            townEntity.IsFinished = true;
            db.SaveChanges();

            // Séquence du login : UpsertPlayedMaps ajoute le citoyen, puis UpsertPlayedMapsCadavers le marque mort.
            var lastUpdate = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            db.LastUpdateInfos.Add(lastUpdate);
            db.SaveChanges();
            db.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = outsider, IdLastUpdateInfo = lastUpdate.IdLastUpdateInfo });
            db.SaveChanges();
            db.TownCitizens.Single(c => c.IdTown == town && c.IdUser == outsider).Dead = true;
            db.SaveChanges();

            Versions(town).Should().BeEmpty();
        }

        [Fact]
        public void MortDUnCitoyen_VilleAvecHistorique_Journalisee()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            db.TownCitizens.Single(c => c.IdTown == seed.Town && c.IdUser == seed.Alive).Dead = true;
            db.SaveChanges();

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            var line = versions.Last().MapCitizenHistories.Should().ContainSingle().Subject;
            (line.IdUser, line.Dead).Should().Be((seed.Alive, (bool?)true));
        }

        [Fact]
        public void CaseFouilleeLaVeille_ObjetsReinseresLeLendemain_AucuneVersion()
        {
            var seed = SeedTownWithCells(digOnOrigin: true);
            var before = Versions(seed.Town).Count;

            var db = NewContext();
            db.Towns.Single(t => t.IdTown == seed.Town).Day = Day + 1;
            db.SaveChanges();
            var cell = Cell(db, seed.Town, 0, 0);
            var items = db.MapCellItems.Where(i => i.IdCell == cell.IdCell).ToList();
            db.MapCellItems.RemoveRange(items);
            db.MapCellItems.AddRange(items.Select(i => new MapCellItem { IdCell = i.IdCell, IdItem = i.IdItem, IsBroken = i.IsBroken, Count = i.Count }).ToList());
            db.SaveChanges();

            Versions(seed.Town).Should().HaveCount(before);
        }

        [Fact]
        public async Task MajDesOutilsParLeJobRunner_AuteurRenseigne()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;
            var repo = new MapResponseRepository(seed.Town, seed.Alive, new List<MyHordesZone> { new() { X = 1, Y = 1, Danger = 3 } }, Day);
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => repo)));

            var runner = factory.Services.GetRequiredService<ExternalToolsUpdateJobRunner>();
            var state = runner.TryStart(seed.Alive, "test-user-key-" + seed.Alive, "test-alive-" + seed.Alive, new SimpleMeTownDetailDto { TownId = seed.Town },
                MapRequest(seed.Town), mhoOrigin: null, mhoAddonVersion: null, correlationId: "corr-" + seed.Alive);
            var started = DateTime.UtcNow;
            while (state.IsRunning && DateTime.UtcNow - started < TimeSpan.FromSeconds(10))
            {
                await Task.Delay(50);
                state = runner.GetState(state.JobId, seed.Alive);
            }
            state.IsRunning.Should().BeFalse();
            var mho = state.Tools.Single(t => t.Tool == ExternalToolId.MyHordesOptimizer.ToContractId());
            mho.Status.Should().Be(ExternalToolUpdateStatus.Success.ToContractId(), string.Join(" | ", mho.Errors.Select(e => e.Message)));

            var versions = Versions(seed.Town);
            versions.Should().HaveCountGreaterThan(before);
            versions.Skip(before).Should().OnlyContain(v => v.IdUser == seed.Alive);
        }

        [Fact]
        public async Task SynchroCompleteSansChangement_AucuneVersion()
        {
            var seed = SeedTownWithCells();
            var uid = NewContext().Items.AsNoTracking().Where(i => i.Uid != null).Select(i => i.Uid).First();
            var zones = new List<MyHordesZone>
            {
                new() { X = 0, Y = 0, Danger = 1, Items = new List<MyHordesItem> { new() { Uuid = uid, Count = 2, Broken = false } } },
                new() { X = 1, Y = 1, Danger = 2 }
            };
            var repo = new MapResponseRepository(seed.Town, seed.Alive, zones, Day);
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => repo)));

            async Task Sync()
            {
                var scope = factory.Services.CreateScope();
                scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().TownDetail = new SimpleMeTownDetailDto { TownId = seed.Town };
                var response = await scope.ServiceProvider.GetRequiredService<IExternalToolsService>().UpdateExternalsTools(MapRequest(seed.Town));
                response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());
            }

            await Sync();
            var afterFirst = Versions(seed.Town).Count;
            await Sync();

            Versions(seed.Town).Should().HaveCount(afterFirst);
        }

        [Fact]
        public void ContexteAmbiant_JourEtAuteurTraversentUnScopeNeuf_SansToucherTownDay()
        {
            var seed = SeedTownWithCells();

            using (MapHistoryScope.Begin(seed.Town, Day + 1, seed.Alive))
            {
                var db = NewContext();
                Cell(db, seed.Town, 1, 0).NbZombie = 8;
                db.SaveChanges();
            }

            var version = Versions(seed.Town).Last();
            (version.Day, version.IdUser).Should().Be((Day + 1, (int?)seed.Alive));
            NewContext().Towns.AsNoTracking().Single(t => t.IdTown == seed.Town).Day.Should().Be(Day);
            MapHistoryScope.Current.Should().BeNull();
        }

        [Fact]
        public void ContexteAmbiant_JourReserveASaVille_AutreVilleSurSonTownDay()
        {
            var seed = SeedTownWithCells();
            var other = SeedTownWithCells();

            using (MapHistoryScope.Begin(seed.Town, Day + 1, seed.Alive))
            {
                var db = NewContext();
                Cell(db, seed.Town, 1, 0).NbZombie = 8;
                Cell(db, other.Town, 1, 0).NbZombie = 8;
                db.SaveChanges();
            }

            Versions(seed.Town).Last().Day.Should().Be(Day + 1);
            var otherVersion = Versions(other.Town).Last();
            (otherVersion.Day, otherVersion.IdUser).Should().Be((Day, (int?)seed.Alive));
        }

        private void CallUpdateCell(Seed seed, int itemCount)
        {
            var scope = _factory.Services.CreateScope();
            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserId = seed.Alive;
            scope.ServiceProvider.GetRequiredService<IMyHordesOptimizerMapService>().UpdateCell(seed.Town, new MyHordesOptimizerCellUpdateDto
            {
                X = 0,
                Y = 0,
                NbZombie = 2,
                Items = new List<UpdateObjectDto> { new() { Id = seed.ItemId, Count = itemCount, IsBroken = false } },
                Citizens = new List<int>()
            });
        }

        [Fact]
        public void UpdateCellReel_EtatIdentique_AucuneVersion()
        {
            var seed = SeedTownWithCells();
            var db = NewContext();
            Cell(db, seed.Town, 0, 0).NbZombieKilled = 0; // le formulaire renvoie toujours 0, pas null
            db.SaveChanges();
            var before = Versions(seed.Town).Count;

            CallUpdateCell(seed, itemCount: 1);

            Versions(seed.Town).Should().HaveCount(before);
        }

        [Fact]
        public void UpdateCellReel_ObjetModifie_UneVersionAvecLeNouvelEtat()
        {
            var seed = SeedTownWithCells();
            var before = Versions(seed.Town).Count;

            CallUpdateCell(seed, itemCount: 5);

            var versions = Versions(seed.Town);
            versions.Should().HaveCount(before + 1);
            var line = versions.Last().MapCellHistories.Should().ContainSingle().Subject;
            (line.X, line.Y).Should().Be((0, 0));
            MapCellState.FromJson(line.State).Items.Should().Equal(new CellItemState(seed.ItemId, false, 5));
        }

        [Fact]
        public async Task FouilleSansMajDeCarte_JourDeLaFouilleDansLaVersion()
        {
            var seed = SeedTownWithCells();
            var repo = new MapResponseRepository(seed.Town, seed.Alive, new List<MyHordesZone>(), Day);
            using var factory = _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => repo)));
            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto { IsMyHordesOptimizer = "none", IsGestHordes = "none", IsFataMorgana = "none", IsBigBrothHordes = "none" }
                },
                TownDetails = new UpdateTownDetailsDto { TownId = seed.Town, TownX = 0, TownY = 0, IsChaos = false },
                SuccessedDig = new UpdateSuccesDigDto
                {
                    Cell = new UpdateSuccesDigCellDto { Day = Day + 1, X = 1, Y = 0 },
                    Values = new List<UpdateSuccesDigValueDto> { new() { CitizenId = seed.Alive, SuccessDigs = 1, TotalDigs = 2 } }
                }
            };

            var scope = factory.Services.CreateScope();
            var userInfo = scope.ServiceProvider.GetRequiredService<IUserInfoProvider>();
            userInfo.UserId = seed.Alive;
            userInfo.TownDetail = new SimpleMeTownDetailDto { TownId = seed.Town };
            await scope.ServiceProvider.GetRequiredService<IExternalToolsService>().UpdateExternalsTools(request);

            var versions = Versions(seed.Town);
            var state = MapCellState.FromJson(versions.Last().MapCellHistories.Should().Contain(l => l.X == 1 && l.Y == 0).Subject.State);
            state.Digs.Should().NotBeEmpty();
            versions.Last().Day.Should().Be(Day + 1);
        }

        internal static UpdateRequestDto MapRequest(int town) => new()
        {
            Map = new UpdateRequestMapDto
            {
                ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                {
                    IsMyHordesOptimizer = "api",
                    IsGestHordes = "none",
                    IsFataMorgana = "none",
                    IsBigBrothHordes = "none"
                }
            },
            TownDetails = new UpdateTownDetailsDto { TownId = town, TownX = 0, TownY = 0, IsChaos = false }
        };

        /// <summary>Carte fixe renvoyée par GetMapForToolsUpdate ; ville en (0,0).</summary>
        internal sealed class MapResponseRepository : IMyHordesApiRepository
        {
            private readonly int _mapId;
            private readonly int _userId;
            private readonly List<MyHordesZone> _zones;
            private readonly int _day;

            public MapResponseRepository(int mapId, int userId, List<MyHordesZone> zones, int day)
            {
                _mapId = mapId;
                _userId = userId;
                _zones = zones;
                _day = day;
            }

            public Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => Task.FromResult<MyHordesUserDetailsDto>(new()
            {
                Id = _userId,
                Name = "test-alive-" + _userId,
                MapId = _mapId,
                Map = new MyHordesMap { Id = _mapId, Days = _day, City = new MyHordesCity { X = 0, Y = 0 }, Zones = _zones }
            });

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
