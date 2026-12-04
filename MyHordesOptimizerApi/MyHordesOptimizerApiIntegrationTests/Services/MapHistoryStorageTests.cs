using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using System;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Requiert 2026_12_02_map_history.sql sur la base de test.</summary>
    public class MapHistoryStorageTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapHistoryStorageTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private int SeedHistory(out int user)
        {
            var db = NewContext();
            var (town, alive, _, _) = AttackTestSupport.SeedTown(db, 3);
            user = alive;
            var version = new MapHistoryVersion { IdTown = town, Day = 3, DateUpdate = DateTime.UtcNow };
            version.MapCellHistories.Add(new MapCellHistory { IdTown = town, X = 1, Y = 2, State = "{}" });
            version.MapCitizenHistories.Add(new MapCitizenHistory { IdTown = town, IdUser = alive, PositionX = 1, PositionY = 2, Dead = false });
            db.MapHistoryVersions.Add(version);
            db.SaveChanges();
            return town;
        }

        [Fact]
        public void Version_EtLignes_SontEnregistreesEtRelues()
        {
            var town = SeedHistory(out var user);

            var verify = NewContext();
            verify.MapHistoryVersions.Count(v => v.IdTown == town && v.Day == 3).Should().Be(1);
            var cell = verify.MapCellHistories.Single(c => c.IdTown == town);
            (cell.X, cell.Y).Should().Be((1, 2));
            verify.MapCitizenHistories.Single(c => c.IdTown == town).IdUser.Should().Be(user);
        }

        [Fact]
        public void DeleteTown_PurgeLHistorique()
        {
            var town = SeedHistory(out _);

            _factory.Services.CreateScope().ServiceProvider.GetRequiredService<ITownService>().DeleteTown(town);

            var verify = NewContext();
            verify.MapHistoryVersions.Count(v => v.IdTown == town).Should().Be(0);
            verify.MapCellHistories.Count(c => c.IdTown == town).Should().Be(0);
            verify.MapCitizenHistories.Count(c => c.IdTown == town).Should().Be(0);
        }
    }
}
