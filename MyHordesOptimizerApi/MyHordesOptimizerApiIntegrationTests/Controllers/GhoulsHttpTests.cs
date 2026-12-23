using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Controllers
{
    /// <summary>Requiert 2026_12_21_town_ghoul.sql et 2026_12_21_town_day_state.sql sur la base de test.</summary>
    public class GhoulsHttpTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 5;
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public GhoulsHttpTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        /// <summary>L'hôte de test enregistre un ITownAccessService permissif : on le remplace par le vrai.</summary>
        private WebApplicationFactory<Program> RealAccessFactory()
        {
            return _factory.WithWebHostBuilder(builder =>
                builder.ConfigureTestServices(services => services.AddScoped<ITownAccessService, TownAccessService>()));
        }

        private static HttpClient CreateClient(WebApplicationFactory<Program> factory, int userId)
        {
            var client = factory.CreateClient();
            using var scope = factory.Services.CreateScope();
            var token = scope.ServiceProvider.GetRequiredService<IAuthenticationService>()
                .CreateToken(new SimpleMeDto { Id = userId, UserName = "test-user-" + userId }, "irrelevant-user-key")
                .AccessToken;
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        private static async Task<GhoulTrackingDto> ReadAsync(HttpResponseMessage response)
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK);
            return (await response.Content.ReadFromJsonAsync<GhoulTrackingDto>())!;
        }

        [Fact]
        public async Task Un_citoyen_declare_nourrit_puis_retire_une_goule()
        {
            using var factory = RealAccessFactory();
            var context = factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (townId, citizenId, _, _) = AttackTestSupport.SeedTown(context, Day);
            var citizen = CreateClient(factory, citizenId);
            var ghoulUrl = $"/Ghouls/{townId}/citizens/{citizenId}";

            var declared = await ReadAsync(await citizen.PutAsJsonAsync(ghoulUrl, new GhoulRequestDto { StartDay = 3 }));
            await ReadAsync(await citizen.PutAsJsonAsync($"{ghoulUrl}/meals/4", new GhoulMealsRequestDto { Meals = { "hmeat", "devour" } }));
            var replaced = await ReadAsync(await citizen.PutAsJsonAsync($"{ghoulUrl}/meals/4", new GhoulMealsRequestDto { Meals = { "cadaver", "devour" } }));
            var ended = await ReadAsync(await citizen.PutAsJsonAsync(ghoulUrl, new GhoulRequestDto { StartDay = 3, EndDay = 9 }));
            var removed = await ReadAsync(await citizen.DeleteAsync(ghoulUrl));
            var declaredAgain = await ReadAsync(await citizen.PutAsJsonAsync(ghoulUrl, new GhoulRequestDto { StartDay = 5 }));

            declared.Ghouls.Should().ContainSingle(ghoul => ghoul.UserId == citizenId && ghoul.StartDay == 3 && ghoul.EndDay == null);
            replaced.Ghouls.Single().Days.Should().ContainSingle().Which.Meals.Should().BeEquivalentTo("cadaver", "devour");
            ended.Ghouls.Single().EndDay.Should().Be(9);
            ended.Ghouls.Single().Days.Should().ContainSingle();
            removed.Ghouls.Should().BeEmpty();
            declaredAgain.Ghouls.Single().Days.Should().BeEmpty();
        }

        [Fact]
        public async Task La_prevision_est_enregistree_puis_retiree()
        {
            using var factory = RealAccessFactory();
            var context = factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (townId, citizenId, _, _) = AttackTestSupport.SeedTown(context, Day);
            var citizen = CreateClient(factory, citizenId);

            var planned = await ReadAsync(await citizen.PutAsJsonAsync($"/Ghouls/{townId}/settings", new GhoulSettingsDto { ChaosDay = 12 }));
            await ReadAsync(await citizen.PutAsJsonAsync($"/Ghouls/{townId}/settings", new GhoulSettingsDto { ChaosDay = null }));
            var tracking = await citizen.GetFromJsonAsync<GhoulTrackingDto>($"/Ghouls/{townId}");

            planned.Settings.ChaosDay.Should().Be(12);
            tracking!.Settings.ChaosDay.Should().BeNull();
        }

        [Fact]
        public async Task La_prevision_ne_porte_que_sur_les_jours_dont_l_etat_est_inconnu()
        {
            using var factory = RealAccessFactory();
            var context = factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (townId, citizenId, _, _) = AttackTestSupport.SeedTown(context, Day);
            var citizen = CreateClient(factory, citizenId);
            var url = $"/Ghouls/{townId}/settings";
            context.TownDayStates.Add(new TownDayState { IdTown = townId, Day = 5 });
            await context.SaveChangesAsync();

            var past = await citizen.PutAsJsonAsync(url, new GhoulSettingsDto { ChaosDay = 5 });
            var planned = await ReadAsync(await citizen.PutAsJsonAsync(url, new GhoulSettingsDto { ChaosDay = 8 }));
            context.TownDayStates.Add(new TownDayState { IdTown = townId, Day = 6, IsChaos = true, IsDevasted = true });
            await context.SaveChangesAsync();
            var locked = await citizen.PutAsJsonAsync(url, new GhoulSettingsDto { ChaosDay = 9 });
            var unchanged = await ReadAsync(await citizen.PutAsJsonAsync(url, new GhoulSettingsDto { ChaosDay = 8 }));

            past.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            planned.Settings.ChaosDay.Should().Be(8);
            planned.TownState.Should().BeEquivalentTo(new GhoulTownStateDto { LastNormalDay = 5 });
            locked.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            unchanged.TownState.Should().BeEquivalentTo(new GhoulTownStateDto { LastNormalDay = 5, ChaosDay = 6 });
        }

        [Fact]
        public async Task Un_joueur_exterieur_ne_lit_ni_n_ecrit_le_suivi()
        {
            using var factory = RealAccessFactory();
            var context = factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (townId, citizenId, _, outsiderId) = AttackTestSupport.SeedTown(context, Day);
            var outsider = CreateClient(factory, outsiderId);

            var read = await outsider.GetAsync($"/Ghouls/{townId}");
            var write = await outsider.PutAsJsonAsync($"/Ghouls/{townId}/citizens/{citizenId}", new GhoulRequestDto { StartDay = 3 });

            read.StatusCode.Should().Be(HttpStatusCode.Forbidden);
            write.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        }

        [Fact]
        public async Task Les_saisies_invalides_sont_refusees()
        {
            using var factory = RealAccessFactory();
            var context = factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
            var (townId, citizenId, _, outsiderId) = AttackTestSupport.SeedTown(context, Day);
            var citizen = CreateClient(factory, citizenId);

            var notCitizen = await citizen.PutAsJsonAsync($"/Ghouls/{townId}/citizens/{outsiderId}", new GhoulRequestDto { StartDay = 3 });
            var notDeclared = await citizen.PutAsJsonAsync($"/Ghouls/{townId}/citizens/{citizenId}/meals/4", new GhoulMealsRequestDto { Meals = { "hmeat" } });
            await ReadAsync(await citizen.PutAsJsonAsync($"/Ghouls/{townId}/citizens/{citizenId}", new GhoulRequestDto { StartDay = 3 }));
            var twoMeals = await citizen.PutAsJsonAsync($"/Ghouls/{townId}/citizens/{citizenId}/meals/4", new GhoulMealsRequestDto { Meals = { "hmeat", "cadaver" } });

            notCitizen.StatusCode.Should().Be(HttpStatusCode.BadRequest);
            notDeclared.StatusCode.Should().Be(HttpStatusCode.NotFound);
            twoMeals.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }
    }
}
