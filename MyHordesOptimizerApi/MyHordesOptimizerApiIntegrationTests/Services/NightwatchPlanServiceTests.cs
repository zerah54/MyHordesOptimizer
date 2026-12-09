using AutoMapper;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Nightwatch.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Requiert 2026_11_13_town_nightwatch_plan.sql, 2026_11_24_town_nightwatch_simulation.sql et 2026_12_02_town_nightwatch_scenario.sql sur la base de test.</summary>
    public class NightwatchPlanServiceTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 5;
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public NightwatchPlanServiceTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private INightwatchPlanService NewService(int userId)
        {
            var provider = _factory.Services.CreateScope().ServiceProvider;
            var userInfo = provider.GetRequiredService<IUserInfoProvider>();
            userInfo.UserId = userId;
            userInfo.TownDetail = null!;
            return new NightwatchPlanService(
                provider.GetRequiredService<MhoContext>(),
                userInfo,
                new TownAccessService(provider.GetRequiredService<IServiceScopeFactory>(), userInfo),
                provider.GetRequiredService<TownSyncLock>(),
                provider.GetRequiredService<IMapper>());
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        private (int TownId, int Alive, int Dead, int Outsider) Seed()
        {
            var seeded = AttackTestSupport.SeedTown(NewContext(), Day);
            return (seeded.townId, seeded.aliveUserId, seeded.deadUserId, seeded.outsiderUserId);
        }

        private static NightwatchPlanRequestDto NewRequest(int? simulationId, int day = Day, string name = "Plan A") => new()
        {
            Day = day,
            Name = name,
            SimulationId = simulationId,
            Content = new NightwatchPlanContentDto { AttackOverride = 1200, Instructions = "Monter tôt" }
        };

        private static NightwatchSimulationRequestDto NewSimulation(int lastDay, string name = "Simu") => new()
        {
            Name = name,
            LastDay = lastDay,
            Stock = new Dictionary<int, int> { [1] = 3 }
        };

        private static NightwatchSimulationRequestDto Update(NightwatchSimulationDto simulation, int lastDay) => new()
        {
            Id = simulation.Id,
            Version = simulation.Version,
            Name = simulation.Name,
            LastDay = lastDay,
            Stock = simulation.Stock
        };

        private async Task<NightwatchSimulationDto> ScenarioAsync(int townId, int userId, int lastDay = Day, string name = "Simu")
        {
            return await NewService(userId).SaveSimulationAsync(townId, NewSimulation(lastDay, name));
        }

        private async Task<List<NightwatchPlanDto>> SimulationPlansAsync(int townId, int userId, int simulationId)
        {
            return (await NewService(userId).GetPlansAsync(townId)).Plans.Where(plan => plan.SimulationId == simulationId).OrderBy(plan => plan.Day).ThenBy(plan => plan.Id).ToList();
        }

        private void SetTownDay(int townId, int day)
        {
            using var context = NewContext();
            context.Towns.Single(row => row.IdTown == townId).Day = day;
            context.SaveChanges();
        }

        /// <summary>Insère directement un second plan du jour (donnée historique : l'API n'en crée plus).</summary>
        private async Task<NightwatchPlanDto> AddLegacyDuplicateAsync(int townId, int userId, int simulationId, int day, string name, bool retained)
        {
            using var context = NewContext();
            var template = context.TownNightwatchPlans.First(row => row.IdTownNightwatchSimulation == simulationId && row.Day == day);
            var plan = new TownNightwatchPlan
            {
                IdTown = townId, Day = day, Name = name, Content = template.Content, IdAuthor = userId, IdTownNightwatchSimulation = simulationId,
                IsRetainedInSimulation = retained, IdLastUpdateInfo = template.IdLastUpdateInfo
            };
            context.TownNightwatchPlans.Add(plan);
            context.SaveChanges();
            return (await SimulationPlansAsync(townId, userId, simulationId)).Single(row => row.Id == plan.IdTownNightwatchPlan);
        }

        /// <summary>Plan du jour créé avec le scénario (un seul par jour).</summary>
        private async Task<NightwatchPlanDto> ExistingPlanAsync(int townId, int userId, int simulationId, int day = Day)
        {
            return (await SimulationPlansAsync(townId, userId, simulationId)).Single(plan => plan.Day == day);
        }

        [Fact]
        public async Task Save_UpdateBumpsVersionAndStaleVersionIsConflict()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);
            var created = await ExistingPlanAsync(town.TownId, town.Alive, simulation.Id);

            var updated = await NewService(town.Alive).SavePlanAsync(town.TownId,
                new NightwatchPlanRequestDto { Id = created.Id, Version = created.Version, Day = Day, Name = "Renommé", Content = created.Content });
            var stale = async () => await NewService(town.Alive).SavePlanAsync(town.TownId,
                new NightwatchPlanRequestDto { Id = created.Id, Version = created.Version, Day = Day, Name = "Trop tard", Content = created.Content });

            created.Version.Should().Be(0);
            updated.Version.Should().Be(created.Version + 1);
            updated.Name.Should().Be("Renommé");
            await stale.Should().ThrowAsync<MhoConflictException>();
        }

        [Fact]
        public async Task Save_UpdateWithoutVersionIsRejected()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);
            var created = await ExistingPlanAsync(town.TownId, town.Alive, simulation.Id);

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId,
                new NightwatchPlanRequestDto { Id = created.Id, Day = Day, Name = "x", Content = created.Content });

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task Save_RejectsAnInvalidContent()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);
            var request = NewRequest(simulation.Id);
            request.Content.Watchers.Add(new NightwatchWatcherDto { UserId = 1, Statuses = { "flying" } });

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId, request);

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task Save_RejectsDayBeforeTheFirst()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(simulation.Id, 0));

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task Save_RejectsPlanIdFromAnotherTown()
        {
            var mine = Seed();
            var other = Seed();
            var foreignSimulation = await ScenarioAsync(other.TownId, other.Alive);
            var foreign = await ExistingPlanAsync(other.TownId, other.Alive, foreignSimulation.Id);

            var act = async () => await NewService(mine.Alive).SavePlanAsync(mine.TownId,
                new NightwatchPlanRequestDto { Id = foreign.Id, Version = foreign.Version, Day = Day, Name = "x", Content = foreign.Content });

            await act.Should().ThrowAsync<MhoForbiddenException>();
        }

        [Fact]
        public async Task Delete_RemovesThePlan()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);
            var created = await AddLegacyDuplicateAsync(town.TownId, town.Alive, simulation.Id, Day, "Doublon", false);

            await NewService(town.Alive).DeletePlanAsync(town.TownId, created.Id);

            (await NewService(town.Alive).GetPlansAsync(town.TownId)).Plans.Should().NotContain(plan => plan.Id == created.Id);
        }

        [Fact]
        public async Task Delete_RejectsPlanIdFromAnotherTown()
        {
            var mine = Seed();
            var other = Seed();
            var foreignSimulation = await ScenarioAsync(other.TownId, other.Alive);
            var foreign = await ExistingPlanAsync(other.TownId, other.Alive, foreignSimulation.Id);

            var act = async () => await NewService(mine.Alive).DeletePlanAsync(mine.TownId, foreign.Id);

            await act.Should().ThrowAsync<MhoForbiddenException>();
            (await NewService(other.Alive).GetPlansAsync(other.TownId)).Plans.Should().ContainSingle(plan => plan.Id == foreign.Id);
        }

        [Fact]
        public async Task Outsider_ReadsNothingAndCannotWrite()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive);
            var created = await ExistingPlanAsync(town.TownId, town.Alive, simulation.Id);

            var read = await NewService(town.Outsider).GetPlansAsync(town.TownId);
            var write = async () => await NewService(town.Outsider).SavePlanAsync(town.TownId, NewRequest(simulation.Id));
            var retainSimulation = async () => await NewService(town.Outsider).RetainSimulationAsync(town.TownId, simulation.Id);
            var delete = async () => await NewService(town.Outsider).DeletePlanAsync(town.TownId, created.Id);

            read.Access.IsCitizen.Should().BeFalse();
            read.Access.CanEdit.Should().BeFalse();
            read.Plans.Should().BeEmpty();
            await write.Should().ThrowAsync<MhoForbiddenException>();
            await retainSimulation.Should().ThrowAsync<MhoForbiddenException>();
            await delete.Should().ThrowAsync<MhoForbiddenException>();
        }

        [Fact]
        public async Task DeadCitizen_CanReadAndWrite()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Dead);

            var created = await ExistingPlanAsync(town.TownId, town.Dead, simulation.Id);

            (await NewService(town.Dead).GetPlansAsync(town.TownId)).Plans.Should().ContainSingle(plan => plan.Id == created.Id);
        }

        private const int SimulationDay = 10;

        private (int TownId, int Alive) SeedSimulationTown(int day = SimulationDay)
        {
            var seeded = AttackTestSupport.SeedTown(NewContext(), day);
            return (seeded.townId, seeded.aliveUserId);
        }

        [Fact]
        public async Task GetPlans_ExposesRetainedFlags()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 11, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 11, "B");

            var result = await NewService(town.Alive).GetPlansAsync(town.TownId);

            result.Simulations.Single(row => row.Id == first.Id).IsRetained.Should().BeTrue();
            result.Simulations.Single(row => row.Id == second.Id).IsRetained.Should().BeFalse();
            result.Plans.Where(plan => plan.SimulationId == first.Id).Should().HaveCount(2).And.OnlyContain(plan => plan.IsRetained);
        }

        [Fact]
        public async Task SaveSimulation_FirstOfTown_IsRetained_AndItsDaysEffective()
        {
            var town = SeedSimulationTown();

            var simulation = await ScenarioAsync(town.TownId, town.Alive, 12);

            var plans = await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id);
            simulation.IsRetained.Should().BeTrue();
            simulation.LastDay.Should().Be(12);
            simulation.Stock.Should().Equal(new Dictionary<int, int> { [1] = 3 });
            plans.Select(plan => plan.Day).Should().Equal(10, 11, 12);
            plans.Should().OnlyContain(plan => plan.IsRetained && plan.IsEffective && plan.Name == "Simu");
        }

        [Fact]
        public async Task SaveSimulation_SecondOfTown_NotRetained_NoEffectiveChange()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 12, "A");

            var second = await ScenarioAsync(town.TownId, town.Alive, 12, "B");

            second.IsRetained.Should().BeFalse();
            (await SimulationPlansAsync(town.TownId, town.Alive, second.Id)).Should().HaveCount(3).And.OnlyContain(plan => plan.IsRetained && !plan.IsEffective);
            (await SimulationPlansAsync(town.TownId, town.Alive, first.Id)).Should().HaveCount(3).And.OnlyContain(plan => plan.IsEffective);
        }

        [Fact]
        public async Task SavePlan_WithoutSimulation_Rejected()
        {
            var town = SeedSimulationTown();
            await ScenarioAsync(town.TownId, town.Alive, 10);

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(null, 10, "Libre"));

            await act.Should().ThrowAsync<MhoTechnicalException>().WithMessage("*scénario*");
        }

        [Fact]
        public async Task SavePlan_SecondPlanSameDay_Rejected()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 10);
            var original = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single();

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(simulation.Id, 10, "Bis"));

            await act.Should().ThrowAsync<MhoTechnicalException>();
            var reloaded = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single();
            reloaded.Id.Should().Be(original.Id);
            reloaded.IsRetained.Should().BeTrue();
            reloaded.IsEffective.Should().BeTrue();
        }

        [Fact]
        public async Task SavePlan_CreationOnDayWithoutPlan_IsRetainedAndEffective()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 10);
            using (var context = NewContext())
            {
                context.TownNightwatchPlans.RemoveRange(context.TownNightwatchPlans.Where(row => row.IdTownNightwatchSimulation == simulation.Id && row.Day == 10));
                context.SaveChanges();
            }

            var created = await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(simulation.Id, 10));

            created.Content.AttackOverride.Should().Be(1200);
            created.AuthorId.Should().Be(town.Alive);
            created.IsRetained.Should().BeTrue();
            created.IsEffective.Should().BeTrue();
        }

        [Fact]
        public async Task SavePlan_WithSimulation_DayAfterLastDay_Rejected()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 12);

            var act = async () => await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(simulation.Id, 13, "Hors bornes"));

            await act.Should().ThrowAsync<MhoTechnicalException>();
            (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Select(plan => plan.Day).Should().Equal(10, 11, 12);
        }

        [Fact]
        public async Task SavePlan_PastDayWithoutPlan_RetainedScenario_CreatedEffective()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 12);

            var created = await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(simulation.Id, 5, "Rattrapage"));

            created.Day.Should().Be(5);
            created.IsRetained.Should().BeTrue();
            created.IsEffective.Should().BeTrue();
        }

        [Fact]
        public async Task SavePlan_PastDayWithoutPlan_OtherScenario_NotEffective()
        {
            var town = SeedSimulationTown();
            await ScenarioAsync(town.TownId, town.Alive, 12, "A");
            var other = await ScenarioAsync(town.TownId, town.Alive, 12, "B");

            var created = await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(other.Id, 5, "Rattrapage"));

            created.IsEffective.Should().BeFalse();
        }

        [Fact]
        public async Task SavePlan_PastDayAlreadyEffectiveElsewhere_NotEffective()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 12, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 12, "B");
            await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(first.Id, 5, "A5"));
            await NewService(town.Alive).RetainSimulationAsync(town.TownId, second.Id);

            var created = await NewService(town.Alive).SavePlanAsync(town.TownId, NewRequest(second.Id, 5, "B5"));

            created.IsEffective.Should().BeFalse();
        }

        [Fact]
        public async Task SavePlan_WithSimulationOfAnotherTown_Rejected()
        {
            var mine = SeedSimulationTown();
            var other = SeedSimulationTown();
            var foreign = await ScenarioAsync(other.TownId, other.Alive, 10);

            var act = async () => await NewService(mine.Alive).SavePlanAsync(mine.TownId, NewRequest(foreign.Id, 10, "x"));

            await act.Should().ThrowAsync<MhoForbiddenException>();
        }

        [Fact]
        public async Task RetainSimulation_MovesEffectiveForTodayAndLater()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 11, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 11, "B");

            var retained = await NewService(town.Alive).RetainSimulationAsync(town.TownId, second.Id);

            var result = await NewService(town.Alive).GetPlansAsync(town.TownId);
            retained.IsRetained.Should().BeTrue();
            result.Simulations.Single(row => row.Id == first.Id).IsRetained.Should().BeFalse();
            result.Plans.Where(plan => plan.SimulationId == first.Id).Should().OnlyContain(plan => !plan.IsEffective);
            result.Plans.Where(plan => plan.SimulationId == second.Id).Should().HaveCount(2).And.OnlyContain(plan => plan.IsEffective);
        }

        [Fact]
        public async Task RetainSimulation_WithMissingDay_NoEffectiveThatDay()
        {
            var town = SeedSimulationTown();
            await ScenarioAsync(town.TownId, town.Alive, 11, "A");
            var shorter = await ScenarioAsync(town.TownId, town.Alive, 10, "B");

            await NewService(town.Alive).RetainSimulationAsync(town.TownId, shorter.Id);

            var plans = (await NewService(town.Alive).GetPlansAsync(town.TownId)).Plans;
            plans.Where(plan => plan.Day == 11).Should().OnlyContain(plan => !plan.IsEffective);
            plans.Should().ContainSingle(plan => plan.Day == 10 && plan.IsEffective && plan.SimulationId == shorter.Id);
        }

        [Fact]
        public async Task RetainSimulation_LeavesPastDaysUntouched()
        {
            var town = SeedSimulationTown(9);
            var first = await ScenarioAsync(town.TownId, town.Alive, 10, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 10, "B");
            SetTownDay(town.TownId, 10);

            await NewService(town.Alive).RetainSimulationAsync(town.TownId, second.Id);

            var firstPlans = await SimulationPlansAsync(town.TownId, town.Alive, first.Id);
            var secondPlans = await SimulationPlansAsync(town.TownId, town.Alive, second.Id);
            firstPlans.Single(plan => plan.Day == 9).IsEffective.Should().BeTrue();
            firstPlans.Single(plan => plan.Day == 10).IsEffective.Should().BeFalse();
            secondPlans.Single(plan => plan.Day == 9).IsEffective.Should().BeFalse();
            secondPlans.Single(plan => plan.Day == 10).IsEffective.Should().BeTrue();
        }

        [Fact]
        public async Task DeletePlan_RetainedPassesToOldest_AndEffectiveFollows()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 10);
            var original = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single();
            var oldest = await AddLegacyDuplicateAsync(town.TownId, town.Alive, simulation.Id, 10, "Bis", false);
            var newest = await AddLegacyDuplicateAsync(town.TownId, town.Alive, simulation.Id, 10, "Ter", false);

            await NewService(town.Alive).DeletePlanAsync(town.TownId, original.Id);

            var after = await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id);
            after.Should().NotContain(plan => plan.Id == original.Id);
            after.Single(plan => plan.Id == oldest.Id).Should().Match<NightwatchPlanDto>(plan => plan.IsRetained && plan.IsEffective);
            after.Single(plan => plan.Id == newest.Id).Should().Match<NightwatchPlanDto>(plan => !plan.IsRetained && !plan.IsEffective);
        }

        /// <summary>Ville au jour 10 ; jour 9 : P1 retenue et effective, P2 non retenue.</summary>
        private async Task<(int TownId, int Alive, NightwatchPlanDto P1, NightwatchPlanDto P2)> SeedPastDayAsync()
        {
            var town = SeedSimulationTown(9);
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 10);
            var p1 = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single(plan => plan.Day == 9);
            var p2 = await AddLegacyDuplicateAsync(town.TownId, town.Alive, simulation.Id, 9, "P2", false);
            SetTownDay(town.TownId, 10);
            return (town.TownId, town.Alive, p1, p2);
        }

        [Fact]
        public async Task SavePlan_PastDayEffective_ContentEditable_StaysEffective_AndKeepsBaseStatuses()
        {
            var (townId, alive, p1, _) = await SeedPastDayAsync();
            var content = new NightwatchPlanContentDto
            {
                Watchers = { new NightwatchWatcherDto { UserId = alive, Statuses = { "notDrunk" }, BaseStatuses = new List<string> { "drunk", "wounded" } } }
            };

            await NewService(alive).SavePlanAsync(townId, new NightwatchPlanRequestDto { Id = p1.Id, Version = p1.Version, Day = 9, Name = p1.Name, Content = content });

            var saved = (await NewService(alive).GetPlansAsync(townId)).Plans.Single(plan => plan.Id == p1.Id);
            saved.IsEffective.Should().BeTrue();
            saved.Content.Watchers.Single().BaseStatuses.Should().Equal("drunk", "wounded");
            saved.Content.Watchers.Single().Statuses.Should().Equal("notDrunk");
        }

        [Fact]
        public async Task DeletePlan_PastEffective_Rejected()
        {
            var (townId, alive, p1, _) = await SeedPastDayAsync();

            var act = async () => await NewService(alive).DeletePlanAsync(townId, p1.Id);

            await act.Should().ThrowAsync<MhoTechnicalException>().WithMessage("*historique de fatigue*");
            (await NewService(alive).GetPlansAsync(townId)).Plans.Single(plan => plan.Id == p1.Id).IsEffective.Should().BeTrue();
        }

        [Fact]
        public async Task DeletePlan_PastNotEffective_Allowed()
        {
            var (townId, alive, p1, p2) = await SeedPastDayAsync();

            await NewService(alive).DeletePlanAsync(townId, p2.Id);

            var plans = (await NewService(alive).GetPlansAsync(townId)).Plans;
            plans.Should().NotContain(plan => plan.Id == p2.Id);
            plans.Single(plan => plan.Id == p1.Id).Should().Match<NightwatchPlanDto>(plan => plan.IsRetained && plan.IsEffective);
        }

        [Fact]
        public async Task DeletePlan_LastOfDay_Rejected()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 10);
            var only = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single();

            var act = async () => await NewService(town.Alive).DeletePlanAsync(town.TownId, only.Id);

            await act.Should().ThrowAsync<MhoTechnicalException>();
            (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Should().ContainSingle(plan => plan.Id == only.Id);
        }

        [Fact]
        public async Task DeleteSimulation_Retained_Rejected()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 11);

            var act = async () => await NewService(town.Alive).DeleteSimulationAsync(town.TownId, simulation.Id);

            await act.Should().ThrowAsync<MhoTechnicalException>();
            (await NewService(town.Alive).GetPlansAsync(town.TownId)).Simulations.Should().ContainSingle(row => row.Id == simulation.Id);
        }

        [Fact]
        public async Task DeleteSimulation_WithPastEffective_Rejected()
        {
            var town = SeedSimulationTown(9);
            var first = await ScenarioAsync(town.TownId, town.Alive, 10, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 10, "B");
            SetTownDay(town.TownId, 10);
            await NewService(town.Alive).RetainSimulationAsync(town.TownId, second.Id);

            var act = async () => await NewService(town.Alive).DeleteSimulationAsync(town.TownId, first.Id);

            await act.Should().ThrowAsync<MhoTechnicalException>();
            (await SimulationPlansAsync(town.TownId, town.Alive, first.Id)).Should().HaveCount(2);
        }

        [Fact]
        public async Task DeleteSimulation_Other_DeletesAllItsPlans()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 11, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 11, "B");

            await NewService(town.Alive).DeleteSimulationAsync(town.TownId, second.Id);

            var result = await NewService(town.Alive).GetPlansAsync(town.TownId);
            result.Simulations.Should().NotContain(row => row.Id == second.Id);
            result.Plans.Should().NotContain(plan => plan.SimulationId == second.Id);
            result.Plans.Where(plan => plan.SimulationId == first.Id).Should().HaveCount(2).And.OnlyContain(plan => plan.IsEffective);
        }

        [Fact]
        public async Task SaveSimulation_ExtendCreatesRetainedDays_EffectiveIfRetained()
        {
            var town = SeedSimulationTown();
            var first = await ScenarioAsync(town.TownId, town.Alive, 11, "A");
            var second = await ScenarioAsync(town.TownId, town.Alive, 11, "B");

            await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(first, 13));
            await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(second, 13));

            var firstPlans = await SimulationPlansAsync(town.TownId, town.Alive, first.Id);
            var secondPlans = await SimulationPlansAsync(town.TownId, town.Alive, second.Id);
            firstPlans.Select(plan => plan.Day).Should().Equal(10, 11, 12, 13);
            firstPlans.Should().OnlyContain(plan => plan.IsRetained && plan.IsEffective);
            secondPlans.Select(plan => plan.Day).Should().Equal(10, 11, 12, 13);
            secondPlans.Should().OnlyContain(plan => plan.IsRetained && !plan.IsEffective);
        }

        [Fact]
        public async Task SaveSimulation_Shrink_DeletesBeyond()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 13);

            var updated = await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(simulation, 11));

            var all = (await NewService(town.Alive).GetPlansAsync(town.TownId)).Plans;
            updated.LastDay.Should().Be(11);
            all.Select(plan => plan.Day).Should().BeEquivalentTo(new[] { 10, 11 });
            all.Should().OnlyContain(plan => plan.SimulationId == simulation.Id && plan.IsEffective);
        }

        [Fact]
        public async Task SaveSimulation_ExpiredScenario_RenameAllowed()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 11);
            SetTownDay(town.TownId, 13);

            var renamed = await NewService(town.Alive).SaveSimulationAsync(town.TownId, new NightwatchSimulationRequestDto
            {
                Id = simulation.Id, Version = simulation.Version, Name = "Renommé", LastDay = 11, Stock = simulation.Stock
            });
            var shortened = async () => await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(renamed, 10));

            renamed.Name.Should().Be("Renommé");
            await shortened.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SaveSimulation_StaleVersion_Conflicts()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 11);
            var updated = await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(simulation, 11));

            var stale = async () => await NewService(town.Alive).SaveSimulationAsync(town.TownId, Update(simulation, 12));

            updated.Version.Should().Be(simulation.Version + 1);
            await stale.Should().ThrowAsync<MhoConflictException>();
        }

        [Fact]
        public async Task DuplicateSimulation_CopiesAllPlansAndStars_NotRetained()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 11);
            var day11 = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).Single(plan => plan.Day == 11);
            await NewService(town.Alive).SavePlanAsync(town.TownId, new NightwatchPlanRequestDto
            {
                Id = day11.Id, Version = day11.Version, Day = 11, Name = day11.Name,
                Content = new NightwatchPlanContentDto { GlobalItems = new Dictionary<int, int> { [5] = 2 } }
            });

            var copy = await NewService(town.Alive).DuplicateSimulationAsync(town.TownId, simulation.Id, "Copie");

            var copies = await SimulationPlansAsync(town.TownId, town.Alive, copy.Id);
            copy.Id.Should().NotBe(simulation.Id);
            copy.Name.Should().Be("Copie");
            copy.IsRetained.Should().BeFalse();
            copy.LastDay.Should().Be(11);
            copy.Stock.Should().Equal(simulation.Stock);
            copies.Select(plan => plan.Day).Should().Equal(10, 11);
            copies.Should().OnlyContain(plan => !plan.IsEffective);
            copies.Should().OnlyContain(plan => plan.IsRetained);
            copies.Single(plan => plan.Day == 11).Content.GlobalItems![5].Should().Be(2);
            (await NewService(town.Alive).GetPlansAsync(town.TownId)).Simulations.Single(row => row.Id == simulation.Id).IsRetained.Should().BeTrue();
        }

        [Fact]
        public async Task SimulationPastDays_StayReadable_FutureEditable()
        {
            var town = SeedSimulationTown();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, 13);
            SetTownDay(town.TownId, 12);

            var plans = await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id);
            var day13 = plans.Single(plan => plan.Day == 13);
            var saved = await NewService(town.Alive).SavePlanAsync(town.TownId, new NightwatchPlanRequestDto
            {
                Id = day13.Id, Version = day13.Version, Day = 13, Name = "Modifiée", Content = day13.Content
            });

            plans.Select(plan => plan.Day).Should().Equal(10, 11, 12, 13);
            saved.Name.Should().Be("Modifiée");
            saved.SimulationId.Should().Be(simulation.Id);
        }

        private async Task<NightwatchPlanDto> DayPlanAsync(int townId, int userId, int day = SimulationDay)
        {
            var simulation = await ScenarioAsync(townId, userId, day);
            return (await SimulationPlansAsync(townId, userId, simulation.Id)).First(plan => plan.Day == day);
        }

        [Fact]
        public async Task SetWatcher_Enroll_AddsBlankWatcherAndBumpsVersion()
        {
            var town = SeedSimulationTown();
            var plan = await DayPlanAsync(town.TownId, town.Alive);

            var result = await NewService(town.Alive).SetWatcherAsync(town.TownId, plan.Id, town.Alive, true);

            var watcher = result.Content.Watchers.Single();
            watcher.UserId.Should().Be(town.Alive);
            watcher.Items.Should().BeEmpty();
            watcher.Statuses.Should().BeEmpty();
            result.Version.Should().Be(plan.Version + 1);
        }

        [Fact]
        public async Task SetWatcher_EnrollTwice_IsIdempotent()
        {
            var town = SeedSimulationTown();
            var plan = await DayPlanAsync(town.TownId, town.Alive);

            await NewService(town.Alive).SetWatcherAsync(town.TownId, plan.Id, town.Alive, true);
            var second = await NewService(town.Alive).SetWatcherAsync(town.TownId, plan.Id, town.Alive, true);

            second.Content.Watchers.Should().ContainSingle();
            second.Version.Should().Be(plan.Version + 1);
        }

        [Fact]
        public async Task SetWatcher_Remove_RemovesWatcherKeepsOthers()
        {
            var seeded = Seed();
            var simulation = await ScenarioAsync(seeded.TownId, seeded.Alive, 10);
            var plan = (await SimulationPlansAsync(seeded.TownId, seeded.Alive, simulation.Id)).Single(row => row.Day == Day);
            await NewService(seeded.Alive).SetWatcherAsync(seeded.TownId, plan.Id, seeded.Alive, true);
            await NewService(seeded.Alive).SetWatcherAsync(seeded.TownId, plan.Id, seeded.Dead, true);

            var result = await NewService(seeded.Alive).SetWatcherAsync(seeded.TownId, plan.Id, seeded.Alive, false);

            result.Content.Watchers.Select(watcher => watcher.UserId).Should().Equal(seeded.Dead);
            result.Version.Should().Be(plan.Version + 3);
        }

        [Fact]
        public async Task SetWatcher_PastDay_Rejected()
        {
            var town = SeedSimulationTown();
            var plan = await DayPlanAsync(town.TownId, town.Alive);
            SetTownDay(town.TownId, 11);

            var act = async () => await NewService(town.Alive).SetWatcherAsync(town.TownId, plan.Id, town.Alive, true);

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SetWatcher_PlanFromAnotherTown_NotFound()
        {
            var mine = SeedSimulationTown();
            var other = SeedSimulationTown();
            var foreign = await DayPlanAsync(other.TownId, other.Alive);

            var act = async () => await NewService(mine.Alive).SetWatcherAsync(mine.TownId, foreign.Id, mine.Alive, true);

            await act.Should().ThrowAsync<MhoNotFoundException>();
        }

        [Fact]
        public async Task SetWatcher_MissingPlan_NotFound()
        {
            var town = SeedSimulationTown();

            var act = async () => await NewService(town.Alive).SetWatcherAsync(town.TownId, int.MaxValue, town.Alive, true);

            await act.Should().ThrowAsync<MhoNotFoundException>();
        }

        [Fact]
        public async Task SetWatcher_Outsider_Forbidden()
        {
            var town = Seed();
            var simulation = await ScenarioAsync(town.TownId, town.Alive, Day);
            var plan = (await SimulationPlansAsync(town.TownId, town.Alive, simulation.Id)).First();

            var act = async () => await NewService(town.Outsider).SetWatcherAsync(town.TownId, plan.Id, town.Outsider, true);

            await act.Should().ThrowAsync<MhoForbiddenException>();
        }
    }
}
