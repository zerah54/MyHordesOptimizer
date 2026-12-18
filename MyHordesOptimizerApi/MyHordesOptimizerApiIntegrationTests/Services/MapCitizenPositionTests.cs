using System;
using System.Collections.Generic;
using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Positions des citoyens saisies sur la carte (villes en chaos / dévastées).</summary>
    public class MapCitizenPositionTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public MapCitizenPositionTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        /// <summary>Ville avec les cases (0,0) et (4,5) et un second citoyen vivant B.</summary>
        private (int Town, int User, int Other) Seed(int otherX, int otherY, bool chaos = false, bool devasted = false)
        {
            var db = NewContext();
            var (town, alive, _, _) = AttackTestSupport.SeedTown(db, 3);
            var other = new Random().Next(1, int.MaxValue);
            db.Users.Add(new User { IdUser = other, Name = "test-other-" + other });
            db.SaveChanges();
            var lastUpdate = db.TownCitizens.Single(c => c.IdTown == town && c.IdUser == alive).IdLastUpdateInfo;
            db.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = other, JobUid = "job_none", IdLastUpdateInfo = lastUpdate, Dead = false, PositionX = otherX, PositionY = otherY });
            db.MapCells.Add(new MapCell { IdTown = town, X = 0, Y = 0, NbZombie = 0, IdLastUpdateInfo = lastUpdate });
            db.MapCells.Add(new MapCell { IdTown = town, X = 4, Y = 5, NbZombie = 0, IdLastUpdateInfo = lastUpdate });
            var townModel = db.Towns.Single(t => t.IdTown == town);
            townModel.IsChaos = chaos;
            townModel.IsDevasted = devasted;
            db.SaveChanges();
            return (town, alive, other);
        }

        private TownCitizen ReadCitizen(int town, int user) =>
            NewContext().TownCitizens.AsNoTracking().Single(c => c.IdTown == town && c.IdUser == user);

        private void CallUpdateCell(int town, int user, List<int>? removed)
        {
            var scope = _factory.Services.CreateScope();
            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserId = user;
            scope.ServiceProvider.GetRequiredService<IMyHordesOptimizerMapService>().UpdateCell(town, new MyHordesOptimizerCellUpdateDto
            {
                X = 0,
                Y = 0,
                Items = new List<UpdateObjectDto>(),
                Citizens = new List<int>(),
                RemovedCitizens = removed
            });
        }

        private void CallSetMyPosition(int town, int user, int x, int y, bool present = true)
        {
            var scope = _factory.Services.CreateScope();
            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserId = user;
            scope.ServiceProvider.GetRequiredService<IMyHordesOptimizerMapService>().SetMyPosition(town, new CitizenPositionDto { X = x, Y = y, Present = present });
        }

        [Fact]
        public void UpdateCell_RemovedCitizenStillOnCell_PositionBecomesUnknown()
        {
            var (town, user, other) = Seed(0, 0, chaos: true);
            CallUpdateCell(town, user, new List<int> { other });
            var citizen = ReadCitizen(town, other);
            citizen.PositionX.Should().BeNull();
            citizen.PositionY.Should().BeNull();
        }

        [Fact]
        public void UpdateCell_RemovedCitizenMovedElsewhere_PositionKept()
        {
            var (town, user, other) = Seed(2, 3, chaos: true);
            CallUpdateCell(town, user, new List<int> { other });
            var citizen = ReadCitizen(town, other);
            citizen.PositionX.Should().Be(2);
            citizen.PositionY.Should().Be(3);
        }

        [Fact]
        public void UpdateCell_RemovedCitizensNull_NoChange()
        {
            var (town, user, other) = Seed(0, 0, chaos: true);
            CallUpdateCell(town, user, null);
            var citizen = ReadCitizen(town, other);
            citizen.PositionX.Should().Be(0);
            citizen.PositionY.Should().Be(0);
        }

        [Fact]
        public void UpdateCell_NormalTown_RemovedCitizensIgnored()
        {
            var (town, user, other) = Seed(0, 0);
            CallUpdateCell(town, user, new List<int> { other });
            ReadCitizen(town, other).PositionX.Should().Be(0);
        }

        [Fact]
        public void SetMyPosition_ChaosTown_PlacesCurrentUser()
        {
            var (town, user, other) = Seed(0, 0, chaos: true);
            var cellUpdatesBefore = NewContext().MapCells.AsNoTracking().Where(c => c.IdTown == town).Select(c => c.IdLastUpdateInfo).ToList();

            CallSetMyPosition(town, user, 4, 5);

            var me = ReadCitizen(town, user);
            me.PositionX.Should().Be(4);
            me.PositionY.Should().Be(5);
            ReadCitizen(town, other).PositionX.Should().Be(0);
            NewContext().MapCells.AsNoTracking().Where(c => c.IdTown == town).Select(c => c.IdLastUpdateInfo).ToList().Should().Equal(cellUpdatesBefore);
        }

        [Fact]
        public void SetMyPosition_DevastatedTown_RemovedFromMyCell_PositionUnknown()
        {
            var (town, user, _) = Seed(0, 0, devasted: true);
            CallSetMyPosition(town, user, 4, 5);

            CallSetMyPosition(town, user, 4, 5, present: false);

            var me = ReadCitizen(town, user);
            me.PositionX.Should().BeNull();
            me.PositionY.Should().BeNull();
        }

        [Fact]
        public void SetMyPosition_RemovedFromAnotherCell_PositionKept()
        {
            var (town, user, _) = Seed(0, 0, chaos: true);
            CallSetMyPosition(town, user, 4, 5);

            CallSetMyPosition(town, user, 0, 0, present: false);

            ReadCitizen(town, user).PositionX.Should().Be(4);
        }

        [Fact]
        public void SetMyPosition_NormalTown_Throws()
        {
            var (town, user, _) = Seed(0, 0);
            var act = () => CallSetMyPosition(town, user, 4, 5);
            act.Should().Throw<MhoBadRequestException>();
            ReadCitizen(town, user).PositionX.Should().BeNull();
        }

        [Fact]
        public void SetMyPosition_UnknownCell_Throws()
        {
            var (town, user, _) = Seed(0, 0, chaos: true);
            var act = () => CallSetMyPosition(town, user, 999, 999);
            act.Should().Throw<MhoBadRequestException>();
            ReadCitizen(town, user).PositionX.Should().BeNull();
        }

        [Fact]
        public void SetMyPosition_UserNotCitizen_Forbidden()
        {
            var db = NewContext();
            var (town, _, _, outsider) = AttackTestSupport.SeedTown(db, 3);
            var lastUpdate = db.TownCitizens.First(c => c.IdTown == town).IdLastUpdateInfo;
            db.MapCells.Add(new MapCell { IdTown = town, X = 4, Y = 5, NbZombie = 0, IdLastUpdateInfo = lastUpdate });
            db.Towns.Single(t => t.IdTown == town).IsChaos = true;
            db.SaveChanges();
            var act = () => CallSetMyPosition(town, outsider, 4, 5);
            act.Should().Throw<MhoForbiddenException>();
        }

        [Fact]
        public void SetMyPosition_DeadCitizen_Throws()
        {
            var db = NewContext();
            var (town, _, dead, _) = AttackTestSupport.SeedTown(db, 3);
            var lastUpdate = db.TownCitizens.First(c => c.IdTown == town).IdLastUpdateInfo;
            db.MapCells.Add(new MapCell { IdTown = town, X = 4, Y = 5, NbZombie = 0, IdLastUpdateInfo = lastUpdate });
            db.Towns.Single(t => t.IdTown == town).IsChaos = true;
            db.SaveChanges();

            var act = () => CallSetMyPosition(town, dead, 4, 5);

            act.Should().Throw<MhoForbiddenException>();
            ReadCitizen(town, dead).PositionX.Should().BeNull();
        }
    }
}
