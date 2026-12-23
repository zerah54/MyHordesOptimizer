using System;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    public class UserWishListZoneServiceTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public UserWishListZoneServiceTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private (IUserWishListZoneService service, int userId) NewFixture()
        {
            var scope = _factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var user = new User { IdUser = new Random().Next(1, int.MaxValue), Name = "zone-" + Guid.NewGuid().ToString("N").Substring(0, 8) };
            context.Users.Add(user);
            context.SaveChanges();
            return (scope.ServiceProvider.GetRequiredService<IUserWishListZoneService>(), user.IdUser);
        }

        private static UpsertUserWishListZoneRequestDto Req(string name, int min, int max)
            => new() { Name = name, ZoneMin = min, ZoneMax = max };

        [Fact]
        public void Create_PuisUpdate_SeRetrouventDansGetMine()
        {
            var (service, userId) = NewFixture();
            var zone = service.Create(userId, Req("  Proche ", 0, 5));

            service.Update(userId, zone.Id, Req("Loin", 12, 0));

            var mine = service.GetMine(userId).Should().ContainSingle().Subject;
            (mine.Name, mine.ZoneMin, mine.ZoneMax).Should().Be(("Loin", 12, 0));
        }

        [Theory]
        [InlineData(" ", 0, 5)]
        [InlineData("Zone", 6, 5)]
        [InlineData("Zone", -1, 5)]
        [InlineData("Zone", 0, -1)]
        public void Create_NomVideOuBornesInvalides_LeveBadRequest(string name, int min, int max)
        {
            var (service, userId) = NewFixture();

            System.Action act = () => service.Create(userId, Req(name, min, max));

            act.Should().Throw<MhoBadRequestException>();
        }

        [Fact]
        public void Create_NomDejaUtilise_LeveConflict()
        {
            var (service, userId) = NewFixture();
            service.Create(userId, Req("Proche", 0, 5));

            System.Action act = () => service.Create(userId, Req("Proche", 1, 2));

            act.Should().Throw<MhoConflictException>();
        }

        [Fact]
        public void UpdateEtDelete_ZoneDUnAutreUtilisateur_LeventNotFound()
        {
            var (service, userId) = NewFixture();
            var (_, otherId) = NewFixture();
            var zone = service.Create(userId, Req("Proche", 0, 5));

            System.Action update = () => service.Update(otherId, zone.Id, Req("Pirate", 0, 1));
            System.Action delete = () => service.Delete(otherId, zone.Id);

            update.Should().Throw<MhoNotFoundException>();
            delete.Should().Throw<MhoNotFoundException>();
        }
    }
}
