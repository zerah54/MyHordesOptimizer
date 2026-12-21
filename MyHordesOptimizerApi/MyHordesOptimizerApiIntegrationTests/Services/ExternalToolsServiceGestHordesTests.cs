using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.Citizen;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.MajCase;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using MyHordesOptimizerApi.Repository.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Faux dépôt uniquement : aucun appel réel vers Gest'Hordes.</summary>
    public class ExternalToolsServiceGestHordesTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExternalToolsServiceGestHordesTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private sealed class FakeGestHordesRepository : IGestHordesRepository
        {
            public List<GestHordesMajScriptRequest?> UpdateCalls { get; } = new();
            public List<GestHordesMajCaseRequestDto> CellItemCalls { get; } = new();

            /// <summary>Fins d'appel, dans l'ordre : « majScript » puis « citoyen » attendu.</summary>
            public List<string> Completed { get; } = new();
            public TimeSpan MajScriptDelay { get; init; } = TimeSpan.Zero;

            public async Task UpdateAsync(GestHordesMajScriptRequest? cell)
            {
                UpdateCalls.Add(cell);
                await Task.Delay(MajScriptDelay);
                lock (Completed) Completed.Add("majScript");
            }
            public Task UpdateGHZoneRegenAsync(string sessid, List<dynamic> cellToUpdate) => throw new NotSupportedException();
            public Task UpdateCitizenAsync(GestHordesMajCitizenRequest ghUpdateCitizenRequest)
            {
                lock (Completed) Completed.Add("citoyen");
                return Task.CompletedTask;
            }
            public Task UpdateCellItemAsync(GestHordesMajCaseRequestDto request)
            {
                CellItemCalls.Add(request);
                return Task.CompletedTask;
            }
        }

        private WebApplicationFactory<Program> Factory(FakeGestHordesRepository gh)
        {
            return _factory.WithWebHostBuilder(builder => builder.ConfigureTestServices(services =>
            {
                services.AddScoped<IGestHordesRepository>(_ => gh);
            }));
        }

        private static UpdateRequestDto Request(UpdateCellInfoDto? gestHordesCell, bool isChaos = false, UpdateCellInfoDto? sharedCell = null, string isGestHordes = "api")
        {
            return new UpdateRequestDto
            {
                TownDetails = new UpdateTownDetailsDto { TownId = 4242, TownX = 100, TownY = 100, IsChaos = isChaos },
                Map = new UpdateRequestMapDto
                {
                    Cell = sharedCell,
                    GestHordesCell = gestHordesCell,
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = "none",
                        IsGestHordes = isGestHordes,
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none",
                        IsZenHordes = "none"
                    }
                }
            };
        }

        private static async Task<ExternalToolsUpdateProgress> Run(WebApplicationFactory<Program> factory, UpdateRequestDto request)
        {
            using var scope = factory.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();
            var progress = new ExternalToolsUpdateProgress(1, DateTime.UtcNow);
            ExternalToolsUpdatePlan.Declare(request, progress);
            await service.UpdateExternalsTools(request, progress);
            return progress;
        }

        [Fact]
        public async Task MarqueursDeMetiers_EnvoyesAvecLaMiseAJour()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);

            var progress = await Run(factory, Request(new UpdateCellInfoDto { X = 2, Y = -1, ScavZoneLevel = 3 }));

            var sent = gh.UpdateCalls.Should().ContainSingle().Which;
            sent.Should().NotBeNull();
            sent!.X.Should().Be(102);
            sent.Y.Should().Be(101);
            sent.FouilleLvl.Should().Be(3);
            progress.Snapshot().Tools.Should().ContainSingle().Which.Status.Should().Be("success");
        }

        /// <summary>GH ne connaît la ville du joueur qu'après la synchro /majScript : avant, api/citoyens/maj répond 401.</summary>
        [Fact]
        public async Task Citoyen_EnvoyeApresLaSynchro()
        {
            var gh = new FakeGestHordesRepository { MajScriptDelay = TimeSpan.FromMilliseconds(300) };
            using var factory = Factory(gh);
            var request = Request(null);
            request.Status = new UpdateStatusDto { ToolsToUpdate = new UpdateRequestToolsToUpdateDetailsDto { IsGestHordes = true }, Values = new List<string>() };

            await Run(factory, request);

            gh.Completed.Should().Equal("majScript", "citoyen");
        }

        [Fact]
        public async Task SansMarqueurs_MiseAJourSeule()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);

            await Run(factory, Request(null));

            gh.UpdateCalls.Should().ContainSingle().Which.Should().BeNull();
        }

        [Fact]
        public async Task ZombiesTues_EnvoyesDansLaMiseAJour()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);

            var progress = await Run(factory, Request(new UpdateCellInfoDto { X = 2, Y = -1, DeadZombies = 3 }));

            var sent = gh.UpdateCalls.Should().ContainSingle().Which;
            sent!.ZombieKill.Should().Be(3);
            sent.X.Should().Be(102);
            sent.Y.Should().Be(101);
            gh.CellItemCalls.Should().BeEmpty();
            progress.Snapshot().Tools.Should().ContainSingle().Which.Status.Should().Be("success");
        }

        [Fact]
        public async Task Chaos_CaseEtPresentsEnvoyesDansLaMiseAJour()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);
            var cell = new UpdateCellInfoDto
            {
                X = 2, Y = -1, Zombies = 1, ZoneEmpty = true, CitizenId = new List<int> { 7, 9 },
                Objects = new List<UpdateObjectDto> { new() { Id = 5, Count = 2, IsBroken = false } }
            };

            await Run(factory, Request(cell, isChaos: true));

            var sent = gh.UpdateCalls.Should().ContainSingle().Which;
            sent!.X.Should().Be(102);
            sent.Y.Should().Be(101);
            sent.NbrZombie.Should().Be(1);
            sent.ZoneEpuisee.Should().BeTrue();
            sent.Items.Should().ContainSingle().Which.Nombre.Should().Be(2);
            sent.PlayerList.Should().Equal(7, 9);
            gh.CellItemCalls.Should().BeEmpty();
        }

        /// <summary>/majScript ignore une liste d'objets vide : seul /api/majCase vide le sol.</summary>
        [Fact]
        public async Task Chaos_SolVide_ViderParMajCase()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);
            var cell = new UpdateCellInfoDto { X = 2, Y = -1, Zombies = 0, ZoneEmpty = false, Objects = new List<UpdateObjectDto>() };

            await Run(factory, Request(cell, isChaos: true));

            gh.UpdateCalls.Should().ContainSingle().Which.Should().NotBeNull();
            var cleared = gh.CellItemCalls.Should().ContainSingle().Which;
            cleared.Items.Should().BeEmpty();
            cleared.X.Should().Be(102);
            cleared.Y.Should().Be(101);
        }

        [Fact]
        public async Task CasePartagee_NonLueParGestHordes()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);
            var shared = new UpdateCellInfoDto { X = 2, Y = -1, DeadZombies = 3, Objects = new List<UpdateObjectDto> { new() { Id = 5, Count = 2 } } };

            // Mode case de l'addon actuel : sa case prime sur la case partagée
            await Run(factory, Request(new UpdateCellInfoDto { X = 2, Y = -1, ScavZoneLevel = 1 }, isChaos: true, sharedCell: shared, isGestHordes: "cell"));

            var sent = gh.UpdateCalls.Should().ContainSingle().Which;
            sent!.ZombieKill.Should().BeNull();
            sent.Items.Should().BeNull();
            gh.CellItemCalls.Should().BeEmpty();
        }

        [Fact]
        public async Task AncienAddon_ModeCell_LitLaCasePartagee()
        {
            var gh = new FakeGestHordesRepository();
            using var factory = Factory(gh);

            await Run(factory, Request(null, sharedCell: new UpdateCellInfoDto { X = 2, Y = -1, DeadZombies = 3 }, isGestHordes: "cell"));

            gh.UpdateCalls.Should().ContainSingle().Which!.ZombieKill.Should().Be(3);
        }
    }
}
