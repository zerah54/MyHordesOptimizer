using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>L'état good_smell, donné uniquement par le bain et retiré à l'attaque, pilote l'action quotidienne home_pool du jour envoyé.</summary>
    public class ExternalToolsServiceGoodSmellTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const string HomePool = "home_pool";
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExternalToolsServiceGoodSmellTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private (IExternalToolsService service, MhoContext context, int townId, int userId) NewFixture()
        {
            var scope = _factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var suffix = Guid.NewGuid().ToString("N").Substring(0, 8);
            var random = new Random();
            var townId = random.Next(1, int.MaxValue);
            context.Towns.Add(new Town { IdTown = townId, Name = "test-town-" + suffix, MapId = townId });
            var userId = random.Next(1, int.MaxValue);
            context.Users.Add(new User { IdUser = userId, Name = "test-user-" + suffix });
            context.SaveChanges();

            var lastUpdateInfo = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            context.LastUpdateInfos.Add(lastUpdateInfo);
            context.SaveChanges();
            context.TownCitizens.Add(new TownCitizen { IdTown = townId, IdUser = userId, IdLastUpdateInfo = lastUpdateInfo.IdLastUpdateInfo });
            context.SaveChanges();

            scope.ServiceProvider.GetRequiredService<IUserInfoProvider>().UserId = userId;
            return (scope.ServiceProvider.GetRequiredService<IExternalToolsService>(), context, townId, userId);
        }

        private static UpdateRequestDto BuildRequest(int townId, int? day, params string[] statuses) => new UpdateRequestDto
        {
            Map = new UpdateRequestMapDto
            {
                ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                {
                    IsMyHordesOptimizer = "none",
                    IsGestHordes = "none",
                    IsFataMorgana = "none",
                    IsBigBrothHordes = "none"
                }
            },
            TownDetails = new UpdateTownDetailsDto { TownId = townId },
            Status = new UpdateStatusDto
            {
                Values = new List<string>(statuses),
                Day = day,
                ToolsToUpdate = new UpdateRequestToolsToUpdateDetailsDto { IsMyHordesOptimizer = true }
            }
        };

        private static void SeedHomePool(MhoContext context, int townId, int userId, int day)
        {
            var lastUpdateInfo = new LastUpdateInfo { DateUpdate = DateTime.UtcNow };
            context.LastUpdateInfos.Add(lastUpdateInfo);
            context.SaveChanges();
            context.TownCitizenDailyActions.Add(new TownCitizenDailyAction { IdTown = townId, IdUser = userId, Day = day, ActionKey = HomePool, IdLastUpdateInfo = lastUpdateInfo.IdLastUpdateInfo });
            context.SaveChanges();
        }

        private List<int> HomePoolDays(int townId, int userId)
        {
            var context = _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            return context.TownCitizenDailyActions
                .Where(a => a.IdTown == townId && a.IdUser == userId && a.ActionKey == HomePool)
                .Select(a => a.Day)
                .ToList();
        }

        [Fact]
        public async Task UpdateExternalsTools_GoodSmellPresent_MarqueLeBainDuJour()
        {
            var (service, _, townId, userId) = NewFixture();

            await service.UpdateExternalsTools(BuildRequest(townId, 7, "haseaten", "good_smell"));
            await service.UpdateExternalsTools(BuildRequest(townId, 7, "good_smell"));

            HomePoolDays(townId, userId).Should().Equal(7);
        }

        [Fact]
        public async Task UpdateExternalsTools_GoodSmellAbsent_RetireLeBainDuJourSeulement()
        {
            var (service, context, townId, userId) = NewFixture();
            SeedHomePool(context, townId, userId, 6);
            SeedHomePool(context, townId, userId, 7);

            await service.UpdateExternalsTools(BuildRequest(townId, 7, "haseaten"));

            HomePoolDays(townId, userId).Should().Equal(6);
        }

        [Fact]
        public async Task UpdateExternalsTools_SansJour_NeTouchePasAuBain()
        {
            var (service, context, townId, userId) = NewFixture();
            SeedHomePool(context, townId, userId, 7);

            await service.UpdateExternalsTools(BuildRequest(townId, null, "haseaten"));

            HomePoolDays(townId, userId).Should().Equal(7);
        }
    }
}
