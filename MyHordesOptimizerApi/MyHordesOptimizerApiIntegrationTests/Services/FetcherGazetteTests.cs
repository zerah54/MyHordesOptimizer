using System;
using System.Linq;
using System.Net;
using System.Net.Http.Headers;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Lecture de la gazette par <c>GetGazette</c>. Requiert 2026_12_10_town_gazette.sql sur la base de test.</summary>
    public class FetcherGazetteTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public FetcherGazetteTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        [Fact]
        public void GetGazette_assemble_captures_regeneration_et_morts()
        {
            var random = new Random();
            var suffix = Guid.NewGuid().ToString("N").Substring(0, 8);
            var townId = random.Next(1, int.MaxValue);
            var userId = random.Next(1, int.MaxValue);
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var lastUpdateInfo = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            try
            {
                db.Towns.Add(new Town { IdTown = townId, MapId = townId, Name = "test-town-" + suffix, IsFinished = false, Day = 4 });
                db.Users.Add(new User { IdUser = userId, Name = "test-user-" + suffix });
                db.LastUpdateInfos.Add(lastUpdateInfo);
                db.SaveChanges();
                db.TownCitizens.Add(new TownCitizen { IdTown = townId, IdUser = userId, NameInTown = "Alice", JobUid = "job_none", IdLastUpdateInfo = lastUpdateInfo.IdLastUpdateInfo });
                db.TownGazettes.Add(new TownGazette { IdTown = townId, Day = 3, Attack = 300, Defense = 320, WaterLost = 0, BuildingLevels = "{\"pump\":1}" });
                db.TownGazettes.Add(new TownGazette { IdTown = townId, Day = 4, Attack = 350, Defense = 380, WaterLost = 0, BuildingLevels = "{\"pump\":2}" });
                db.MapCellDigUpdates.Add(new MapCellDigUpdate { IdTown = townId, Day = 3, DirectionRegen = (int)DirectionEnum.NorthEst, LevelRegen = 2, TauxRegen = 25 });
                db.TownCadavers.Add(new TownCadaver { IdTown = townId, IdUser = userId, SurvivalDay = 3, CauseOfDeath = 6 });
                db.SaveChanges();

                var service = scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>();
                var days = service.GetGazette(townId);

                days.Select(d => d.Day).Should().Equal(2, 3, 4);
                var day4 = days.Single(d => d.Day == 4);
                day4.Attack.Should().Be(350);
                day4.Evolutions.Should().ContainSingle().Which.Should().BeEquivalentTo(new { BuildingUid = "pump", Level = 2 });
                days.Single(d => d.Day == 3).RegenDirection.Should().Be("Nordosten");
                var death = day4.Deaths.Should().ContainSingle().Subject;
                death.Name.Should().Be("Alice");
                death.CauseOfDeath!.Dtype.Should().Be(6);
            }
            finally
            {
                db.ChangeTracker.Clear();
                db.TownCadavers.Where(x => x.IdTown == townId).ExecuteDelete();
                db.TownCitizens.Where(x => x.IdTown == townId).ExecuteDelete();
                db.MapCellDigUpdates.Where(x => x.IdTown == townId).ExecuteDelete();
                db.TownGazettes.Where(x => x.IdTown == townId).ExecuteDelete();
                db.Towns.Where(x => x.IdTown == townId).ExecuteDelete();
                db.Users.Where(x => x.IdUser == userId).ExecuteDelete();
                db.LastUpdateInfos.Where(x => x.IdLastUpdateInfo == lastUpdateInfo.IdLastUpdateInfo).ExecuteDelete();
            }
        }

        [Fact]
        public void GetGazette_ville_inconnue_liste_vide()
        {
            using var scope = _factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>();

            service.GetGazette(new Random().Next(1, int.MaxValue)).Should().BeEmpty();
        }

        /// <summary>Crée une ville de test (IdTown distinct du MapId), exécute <paramref name="act"/> puis nettoie.</summary>
        private void WithTown(Action<MhoContext, IMyHordesFetcherService, int, int, int> act, bool citizenName = true, int? survivalDay = 3, string? buildingLevels = "{\"pump\":1}")
        {
            var random = new Random();
            var suffix = Guid.NewGuid().ToString("N").Substring(0, 8);
            var townId = random.Next(1, int.MaxValue / 2);
            var mapId = townId + 1;
            var userId = random.Next(1, int.MaxValue);
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var lastUpdateInfo = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            try
            {
                db.Towns.Add(new Town { IdTown = townId, MapId = mapId, Name = "test-town-" + suffix, IsFinished = false, Day = 4 });
                db.Users.Add(new User { IdUser = userId, Name = "test-user-" + suffix });
                db.LastUpdateInfos.Add(lastUpdateInfo);
                db.SaveChanges();
                db.TownCitizens.Add(new TownCitizen { IdTown = townId, IdUser = userId, NameInTown = citizenName ? "Alice" : null, JobUid = "job_none", IdLastUpdateInfo = lastUpdateInfo.IdLastUpdateInfo });
                db.TownGazettes.Add(new TownGazette { IdTown = townId, Day = 3, Attack = 300, Defense = 320, WaterLost = 0, BuildingLevels = buildingLevels! });
                db.TownCadavers.Add(new TownCadaver { IdTown = townId, IdUser = userId, SurvivalDay = survivalDay, CauseOfDeath = 6 });
                db.SaveChanges();
                act(db, scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>(), townId, mapId, userId);
            }
            finally
            {
                db.ChangeTracker.Clear();
                db.TownCadavers.Where(x => x.IdTown == townId).ExecuteDelete();
                db.TownCitizens.Where(x => x.IdTown == townId).ExecuteDelete();
                db.TownGazettes.Where(x => x.IdTown == townId).ExecuteDelete();
                db.Towns.Where(x => x.IdTown == townId).ExecuteDelete();
                db.Users.Where(x => x.IdUser == userId).ExecuteDelete();
                db.LastUpdateInfos.Where(x => x.IdLastUpdateInfo == lastUpdateInfo.IdLastUpdateInfo).ExecuteDelete();
            }
        }

        [Fact]
        public void GetGazette_resout_le_mapId_vers_la_ville()
            => WithTown((db, service, townId, mapId, userId) =>
            {
                service.GetGazette(mapId).Select(d => d.Day).Should().Equal(2, 3, 4);
                service.GetGazette(mapId).Single(d => d.Day == 3).Attack.Should().Be(300);
            });

        [Fact]
        public void GetGazette_nom_en_ville_null_se_rabat_sur_le_nom_utilisateur()
            => WithTown((db, service, townId, mapId, userId) =>
            {
                var death = service.GetGazette(mapId).Single(d => d.Day == 4).Deaths.Should().ContainSingle().Subject;
                death.Name.Should().StartWith("test-user-");
            }, citizenName: false);

        [Fact]
        public void GetGazette_cadavre_sans_jour_de_survie_est_ignore()
            => WithTown((db, service, townId, mapId, userId) =>
            {
                service.GetGazette(mapId).SelectMany(d => d.Deaths).Should().BeEmpty();
            }, survivalDay: null);

        [Fact]
        public void GetGazette_building_levels_illisible_donne_le_jour_sans_evolution()
            => WithTown((db, service, townId, mapId, userId) =>
            {
                db.TownGazettes.Add(new TownGazette { IdTown = townId, Day = 4, Attack = 350, Defense = 380, WaterLost = 0, BuildingLevels = "pas du json" });
                db.SaveChanges();

                var day4 = service.GetGazette(mapId).Single(d => d.Day == 4);

                day4.Attack.Should().Be(350);
                day4.Evolutions.Should().BeEmpty();
            });

        [Fact]
        public async Task GetGazette_http_sans_townId_renvoie_BadRequest()
        {
            var client = _factory.CreateClient();
            using var scope = _factory.Services.CreateScope();
            var token = scope.ServiceProvider.GetRequiredService<IAuthenticationService>()
                .CreateToken(new SimpleMeDto { Id = 1, UserName = "test-user-gazette" }, "irrelevant-user-key").AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

            var response = await client.GetAsync("/Fetcher/Gazette");

            response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }
    }
}
