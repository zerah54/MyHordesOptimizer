using FluentAssertions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using System;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Controllers
{
    /// <summary>Requiert 2026_12_21_town_day_state.sql, 2026_12_21_town_camping_plan.sql et 2026_12_22_town_camping_simulation.sql sur la base de test.</summary>
    public class CampingPlansHttpTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 5;
        private readonly WebApplicationFactory<Program> _factory;

        public CampingPlansHttpTests(MyHordesOptimizerApplicationFactory factory)
        {
            // L'hôte de test enregistre un ITownAccessService permissif : on le remplace par le vrai.
            _factory = factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services => services.AddScoped<ITownAccessService, TownAccessService>()));
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private HttpClient ClientFor(int userId)
        {
            using var scope = _factory.Services.CreateScope();
            var token = scope.ServiceProvider.GetRequiredService<IAuthenticationService>()
                .CreateToken(new SimpleMeDto { Id = userId, UserName = "test-user-" + userId }, "irrelevant-user-key").AccessToken;
            var client = _factory.CreateClient();
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
            return client;
        }

        /// <summary>Ville au jour 5, avec une case à 12 km aménagée à 39 points ce matin (54 hier soir), et la case de la ville.</summary>
        private (int TownId, int Alive, int Dead, int Outsider) Seed()
        {
            using var context = NewContext();
            var seeded = AttackTestSupport.SeedTown(context, Day);
            context.MapCells.Add(new MapCell { IdTown = seeded.townId, X = 3, Y = 4, NbKm = 12, NbZombie = 1, CampImprovementLevel = 54, CampImprovementDay = Day - 1 });
            context.MapCells.Add(new MapCell { IdTown = seeded.townId, X = 9, Y = 9, NbKm = 12 });
            context.MapCells.Add(new MapCell { IdTown = seeded.townId, X = 0, Y = 0, IsTown = true });
            context.SaveChanges();
            return (seeded.townId, seeded.aliveUserId, seeded.deadUserId, seeded.outsiderUserId);
        }

        private static async Task<CampingDayDto> ReadDay(HttpResponseMessage response)
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
            return (await response.Content.ReadFromJsonAsync<CampingDayDto>())!;
        }

        private static async Task<CampingSimulationDto> ReadSimulation(HttpResponseMessage response)
        {
            response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
            return (await response.Content.ReadFromJsonAsync<CampingSimulationDto>())!;
        }

        private static async Task<CampingSimulationDto> CreateSimulation(HttpClient client, int townId, string name)
        {
            return await ReadSimulation(await client.PostAsJsonAsync($"/CampingPlans/{townId}/simulations", new CampingSimulationRequestDto { Name = name }));
        }

        private static string DayUrl(int townId, int simulationId, int day) => $"/CampingPlans/{townId}/simulations/{simulationId}/days/{day}";

        [Fact]
        public async Task Plan_DeLaCreationAuLendemain()
        {
            var (townId, alive, dead, _) = Seed();
            var client = ClientFor(alive);
            var simulation = await CreateSimulation(client, townId, "Scénario 1");
            var url = DayUrl(townId, simulation.Id, Day);

            (await ReadDay(await client.PostAsync(url, null))).Plan.Version.Should().Be(0);
            (await client.PostAsync(url, null)).StatusCode.Should().Be(HttpStatusCode.Conflict);

            var day = await ReadDay(await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 3, Y = 4, Label = "Ambulancier", Improvements = 3 }));
            var spotId = day.Plan.Content.Spots.Single().Id;
            day.Night.Spots.Single().PreviousImprovement.Should().Be(39);
            day.Night.Spots.Single().Improvement.Should().Be(54);

            day = await ReadDay(await client.PutAsJsonAsync($"{url}/campers/{alive}", new CampingCamperRequestDto { SpotId = spotId, Tomb = true, Objects = 2 }));
            var camper = day.Night.Spots.Single().Campers.Single();
            // 80 (1er camping) + 54 + 8 (tombe) + 10 (objets) - 7 (zombie) + 10 (nuit) - 25 (désert) + 5 (12 km)
            camper.Odds!.Probability.Should().Be(135);
            camper.Odds.BoundedProbability.Should().Be(90);
            day.Night.ActionPoints.Should().Be(4);
            day.Plan.Version.Should().Be(2);

            await ReadDay(await client.PutAsJsonAsync($"{url}/campers/{dead}", new CampingCamperRequestDto { SpotId = spotId, Rank = 0 }));
            day = await ReadDay(await client.PutAsJsonAsync($"{url}/spots/{spotId}/order", new CampingOrderRequestDto { UserIds = { alive, dead } }));
            day.Plan.Content.Spots.Single().Campers.Select(row => row.UserId).Should().Equal(alive, dead);
            day = await ReadDay(await client.PutAsJsonAsync($"{url}/settings", new CampingSettingsRequestDto { Phare = true, Night = false }));
            day.Night.Phare.Should().BeTrue();
            day.Plan.Content.Night.Should().BeFalse();

            var next = await ReadDay(await client.PostAsync($"{DayUrl(townId, simulation.Id, Day + 1)}?sourceDay={Day}", null));
            var nextSpot = next.Night.Spots.Single();
            nextSpot.PreviousImprovement.Should().Be(39);
            nextSpot.PreviousImprovementSource.Should().Be(CampingImprovementSource.Plan);
            nextSpot.Campers.Single().UserId.Should().Be(alive);
            nextSpot.Campers.Single().Campings.Should().Be(1);

            var plans = await client.GetFromJsonAsync<CampingPlansDto>($"/CampingPlans/{townId}");
            plans!.Access.CanEdit.Should().BeTrue();
            plans.TownDay.Should().Be(Day);
            plans.Plans.Select(plan => plan.Day).Should().Equal(Day, Day + 1);

            (await client.DeleteAsync($"{url}/campers/{alive}")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await client.DeleteAsync($"{url}/spots/{spotId}")).StatusCode.Should().Be(HttpStatusCode.OK);
            (await client.DeleteAsync(url)).StatusCode.Should().Be(HttpStatusCode.NoContent);
            (await client.GetAsync($"{url}/night")).StatusCode.Should().Be(HttpStatusCode.NotFound);
        }

        private static int GetOrCreateItem(MhoContext context, string uid)
        {
            var item = context.Items.FirstOrDefault(row => row.Uid == uid);
            if (item is null)
            {
                item = new Item { IdItem = Random.Shared.Next(1, int.MaxValue), Uid = uid };
                context.Items.Add(item);
                context.SaveChanges();
            }
            return item.IdItem;
        }

        [Fact]
        public async Task ObjetsDeLaVille_CarteCompriseSansLesCasses()
        {
            var (townId, alive, _, _) = Seed();
            using (var context = NewContext())
            {
                var trestle = GetOrCreateItem(context, "trestle_#00");
                var cells = context.MapCells.Where(cell => cell.IdTown == townId).ToDictionary(cell => cell.X, cell => cell.IdCell);
                context.MapCellItems.AddRange(
                    new MapCellItem { IdCell = cells[3], IdItem = trestle, Count = 2, IsBroken = false },
                    new MapCellItem { IdCell = cells[9], IdItem = trestle, Count = 3, IsBroken = false },
                    new MapCellItem { IdCell = cells[9], IdItem = trestle, Count = 5, IsBroken = true },
                    new MapCellItem { IdCell = cells[0], IdItem = trestle, Count = 7, IsBroken = false });
                context.SaveChanges();
            }
            var client = ClientFor(alive);
            var simulation = await CreateSimulation(client, townId, "Scénario 1");

            var day = await ReadDay(await client.PostAsync(DayUrl(townId, simulation.Id, Day), null));

            day.Night.DefenseObjects.Map.Should().Be(5);
            day.Night.CampItems.Map.Should().Be(0);
        }

        [Fact]
        public async Task Devastation_ReelleDeChaqueJour()
        {
            var (townId, alive, _, _) = Seed();
            var client = ClientFor(alive);
            var simulation = await CreateSimulation(client, townId, "Scénario 1");
            async Task<(bool Devastated, bool IsTownDevastated)> ReadDevastation(int day)
            {
                var night = (await client.GetFromJsonAsync<CampingNightDto>($"{DayUrl(townId, simulation.Id, day)}/night"))!;
                return (night.Devastated, night.IsTownDevastated);
            }
            foreach (var day in new[] { Day, Day + 1, Day + 2 })
            {
                await ReadDay(await client.PostAsync(DayUrl(townId, simulation.Id, day), null));
            }

            // Prévue pour le premier soir : la ville n'est pas encore dévastée.
            var planned = await ReadDay(await client.PutAsJsonAsync($"{DayUrl(townId, simulation.Id, Day)}/settings", new CampingSettingsRequestDto { Devastated = true, Night = true }));
            (planned.Night.Devastated, planned.Night.IsTownDevastated).Should().Be((true, false));

            // Deux jours plus tard, elle l'est depuis la veille.
            using (var context = NewContext())
            {
                var town = context.Towns.Single(row => row.IdTown == townId);
                (town.Day, town.IsChaos, town.IsDevasted) = (Day + 2, true, true);
                context.TownDayStates.AddRange(
                    new TownDayState { IdTown = townId, Day = Day },
                    new TownDayState { IdTown = townId, Day = Day + 1, IsChaos = true, IsDevasted = true });
                context.SaveChanges();
            }
            (await ReadDevastation(Day)).Should().Be((false, false));
            (await ReadDevastation(Day + 1)).Should().Be((true, true));
            var kept = await ReadDay(await client.PutAsJsonAsync($"{DayUrl(townId, simulation.Id, Day + 2)}/settings", new CampingSettingsRequestDto { Devastated = false, Night = true }));
            (kept.Night.Devastated, kept.Night.IsTownDevastated).Should().Be((true, true));
        }

        [Fact]
        public async Task Proposition_CalculeePuisEnregistree()
        {
            var (townId, alive, _, _) = Seed();
            var client = ClientFor(alive);
            var simulation = await CreateSimulation(client, townId, "Scénario 1");
            var url = DayUrl(townId, simulation.Id, Day);
            await ReadDay(await client.PostAsync(url, null));
            var spotId = (await ReadDay(await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 9, Y = 9 }))).Plan.Content.Spots.Single().Id;
            await ReadDay(await client.PutAsJsonAsync($"{url}/campers/{alive}", new CampingCamperRequestDto { SpotId = spotId }));

            var request = new CampingSuggestionRequestDto { Goal = CampingSuggestionGoal.NextNights, DefenseObjects = 1, CampItems = 2, CampItemsPerCamper = 2 };
            var response = await client.PostAsJsonAsync($"{url}/suggestion", request);
            response.StatusCode.Should().Be(HttpStatusCode.OK, await response.Content.ReadAsStringAsync());
            var suggestion = (await response.Content.ReadFromJsonAsync<CampingSuggestionDto>())!;
            suggestion.Version.Should().Be(2);
            suggestion.Night.Spots.Single().Improvement.Should().Be(54);

            var equipment = new CampingEquipmentRequestDto { Version = suggestion.Version };
            equipment.Spots.Add(new CampingSpotEquipmentRequestDto
            {
                SpotId = spotId, Improvements = suggestion.Spots.Single().Improvements, DefenseObjects = suggestion.Spots.Single().DefenseObjects,
                Campers = suggestion.Spots.Single().Campers, Instructions = "Objets de défense en premier"
            });
            var day = await ReadDay(await client.PutAsJsonAsync($"{url}/equipment", equipment));
            day.Plan.Version.Should().Be(3);
            day.Plan.Content.Spots.Single().Instructions.Should().Be("Objets de défense en premier");
            day.Night.Spots.Single().Improvement.Should().Be(54);
            day.Night.Spots.Single().Hints.Should().Equal(CampingHint.DefenseObjectsFirst);

            // Le plan a changé depuis la proposition
            (await client.PutAsJsonAsync($"{url}/equipment", equipment)).StatusCode.Should().Be(HttpStatusCode.Conflict);
            request.CampItemsPerCamper = 11;
            (await client.PostAsJsonAsync($"{url}/suggestion", request)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        [Fact]
        public async Task Saisies_Invalides_SontRefusees()
        {
            var (townId, alive, _, outsider) = Seed();
            var client = ClientFor(alive);
            var simulation = await CreateSimulation(client, townId, "Scénario 1");
            var url = DayUrl(townId, simulation.Id, Day);
            await ReadDay(await client.PostAsync(url, null));

            (await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 0, Y = 0 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 30, Y = 30 })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.PutAsJsonAsync($"{url}/campers/{alive}", new CampingCamperRequestDto { SpotId = 8 })).StatusCode.Should().Be(HttpStatusCode.NotFound);
            var day = await ReadDay(await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 9, Y = 9 }));
            (await client.PutAsJsonAsync($"{url}/campers/{outsider}", new CampingCamperRequestDto { SpotId = day.Plan.Content.Spots[0].Id })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.PostAsync(DayUrl(townId, simulation.Id, Day - 1), null)).StatusCode.Should().Be(HttpStatusCode.BadRequest);
        }

        [Fact]
        public async Task NonCitoyen_NeVoitNiNeModifieRien()
        {
            var (townId, alive, _, outsider) = Seed();
            var simulation = await CreateSimulation(ClientFor(alive), townId, "Scénario 1");
            await ReadDay(await ClientFor(alive).PostAsync(DayUrl(townId, simulation.Id, Day), null));
            var client = ClientFor(outsider);

            var plans = await client.GetFromJsonAsync<CampingPlansDto>($"/CampingPlans/{townId}");
            plans!.Access.IsCitizen.Should().BeFalse();
            plans.Simulations.Should().BeEmpty();
            plans.Plans.Should().BeEmpty();
            (await client.GetAsync($"{DayUrl(townId, simulation.Id, Day)}/night")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
            (await client.PostAsync(DayUrl(townId, simulation.Id, Day + 1), null)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
            (await client.PostAsJsonAsync($"{DayUrl(townId, simulation.Id, Day)}/suggestion", new CampingSuggestionRequestDto())).StatusCode.Should().Be(HttpStatusCode.Forbidden);
            (await client.PostAsJsonAsync($"/CampingPlans/{townId}/simulations", new CampingSimulationRequestDto { Name = "Intrus" })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
            (await client.DeleteAsync($"/CampingPlans/{townId}/simulations/{simulation.Id}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        }

        [Fact]
        public async Task Simulations_IndependantesSaufLesNuitsPassees()
        {
            var (townId, alive, _, _) = Seed();
            var client = ClientFor(alive);
            var simulations = $"/CampingPlans/{townId}/simulations";
            async Task<CampingPlansDto> ReadPlans() => (await client.GetFromJsonAsync<CampingPlansDto>($"/CampingPlans/{townId}"))!;

            var first = await CreateSimulation(client, townId, " Scénario 1 ");
            first.Name.Should().Be("Scénario 1");
            first.IsRetained.Should().BeTrue();
            var url = DayUrl(townId, first.Id, Day);
            await ReadDay(await client.PostAsync(url, null));
            var spotId = (await ReadDay(await client.PutAsJsonAsync($"{url}/spots", new CampingSpotRequestDto { X = 9, Y = 9, Improvements = 3 }))).Plan.Content.Spots.Single().Id;
            await ReadDay(await client.PutAsJsonAsync($"{url}/campers/{alive}", new CampingCamperRequestDto { SpotId = spotId }));

            // La copie reprend la nuit du jour, puis vit sa vie.
            var copy = await ReadSimulation(await client.PostAsJsonAsync($"{simulations}/{first.Id}/duplicate", new CampingSimulationRequestDto { Name = "Copie" }));
            copy.IsRetained.Should().BeFalse();
            var copyUrl = DayUrl(townId, copy.Id, Day);
            var copied = await ReadDay(await client.PutAsJsonAsync($"{copyUrl}/spots", new CampingSpotRequestDto { Id = spotId, X = 9, Y = 9, Improvements = 5 }));
            copied.Plan.SimulationId.Should().Be(copy.Id);
            copied.Night.Spots.Single().Improvement.Should().Be(25);
            var plans = await ReadPlans();
            plans.Simulations.Select(simulation => (simulation.Id, simulation.IsRetained)).Should().Equal((first.Id, true), (copy.Id, false));
            plans.Plans.Select(plan => (plan.SimulationId, plan.Content.Spots.Single().Improvements)).Should().BeEquivalentTo(new[] { ((int?)first.Id, 3), ((int?)copy.Id, 5) });

            // Le lendemain de la copie part de sa nuit à elle.
            var next = await ReadDay(await client.PostAsync($"{DayUrl(townId, copy.Id, Day + 1)}?sourceDay={Day}", null));
            next.Night.Spots.Single().PreviousImprovement.Should().Be(10);
            next.Night.Spots.Single().Campers.Single().Campings.Should().Be(1);

            // Le jour passe : la nuit de la simulation retenue compte désormais pour toutes, et y reste.
            using (var context = NewContext())
            {
                context.Towns.Single(town => town.IdTown == townId).Day = Day + 1;
                context.SaveChanges();
            }
            plans = await ReadPlans();
            plans.Plans.Select(plan => (plan.Day, plan.SimulationId)).Should().Equal((Day, first.Id), (Day + 1, copy.Id));
            var night = (await client.GetFromJsonAsync<CampingNightDto>($"{DayUrl(townId, copy.Id, Day + 1)}/night"))!;
            night.Spots.Single().PreviousImprovement.Should().Be(0);
            (await ReadSimulation(await client.PutAsync($"{simulations}/{copy.Id}/retained", null))).IsRetained.Should().BeTrue();
            plans = await ReadPlans();
            plans.Simulations.Single(simulation => simulation.IsRetained).Id.Should().Be(copy.Id);
            plans.Plans.Select(plan => (plan.Day, plan.SimulationId)).Should().Equal((Day, first.Id), (Day + 1, copy.Id));

            // La simulation retenue ne se supprime pas ; l'autre, si, sans emporter la nuit passée.
            (await client.DeleteAsync($"{simulations}/{copy.Id}")).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.DeleteAsync($"{simulations}/{first.Id}")).StatusCode.Should().Be(HttpStatusCode.NoContent);
            plans = await ReadPlans();
            plans.Plans.Select(plan => (plan.Day, plan.SimulationId)).Should().Equal((Day, null), (Day + 1, copy.Id));
            (await client.GetFromJsonAsync<CampingNightDto>($"{DayUrl(townId, copy.Id, Day + 1)}/night"))!.Spots.Single().Campers.Single().Campings.Should().Be(1);

            (await ReadSimulation(await client.PutAsJsonAsync($"{simulations}/{copy.Id}", new CampingSimulationRequestDto { Name = "Retenu" }))).Name.Should().Be("Retenu");
            (await client.PutAsJsonAsync($"{simulations}/{copy.Id}", new CampingSimulationRequestDto { Name = "  " })).StatusCode.Should().Be(HttpStatusCode.BadRequest);
            (await client.PutAsync($"{simulations}/{first.Id}/retained", null)).StatusCode.Should().Be(HttpStatusCode.NotFound);
            (await client.PostAsync(DayUrl(townId, first.Id, Day + 2), null)).StatusCode.Should().Be(HttpStatusCode.NotFound);
        }
    }
}
