using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.AspNetCore.TestHost;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models.ExternalTools;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Gazette;
using MyHordesOptimizerApi.Services.Impl.ExternalTools;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Fakes;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>Capture de la gazette par <c>UpdateExternalsTools</c>. Requiert 2026_12_10_town_gazette.sql sur la base de test.</summary>
    public class ExternalToolsServiceGazetteTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExternalToolsServiceGazetteTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        /// <summary>Enveloppe de <see cref="FixedMapIdMyHordesApiRepository"/> : jour et ville réglables, gazette comptée.</summary>
        private sealed class GazetteRepository : IMyHordesApiRepository
        {
            private readonly FixedMapIdMyHordesApiRepository _inner;
            private readonly MyHordesCity _city;
            public int Days { get; set; }
            public MyHordesNews? News { get; set; }
            public Exception? GazetteFailure { get; set; }
            public int GazetteCalls { get; private set; }
            public Func<int, int?> GazetteDaysOf { get; set; } = days => days;
            public bool OmitBuildings { get; set; }
            public bool? IsChaos { get; set; }
            public bool? IsDevasted { get; set; }

            public GazetteRepository(FixedMapIdMyHordesApiRepository inner, MyHordesCity city, int days)
            {
                _inner = inner;
                _city = city;
                Days = days;
            }

            public Task<Dictionary<string, MyHordesItem>> GetItemsAsync() => _inner.GetItemsAsync();
            public async Task<MyHordesUserDetailsDto> GetMeAsync() => WithCity(await _inner.GetMeAsync());
            public async Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => WithCity(await _inner.GetMapForToolsUpdateAsync());
            public Task<MyHordesUserDetailsDto> GetGazetteAsync()
            {
                GazetteCalls++;
                if (GazetteFailure != null)
                {
                    throw GazetteFailure;
                }
                return Task.FromResult<MyHordesUserDetailsDto>(new MyHordesUserDetailsDto { Map = new MyHordesMap { Days = GazetteDaysOf(Days), City = new MyHordesCity { News = News } } });
            }
            public Task<MyHordesUserDetailsDto> GetMeIdentityAsync() => _inner.GetMeIdentityAsync();
            public Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId) => _inner.GetUserPictosAsync(userId);
            public Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids) => _inner.GetUsersIdentityAsync(ids);
            public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync() => _inner.GetPictosAsync();
            public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync() => _inner.GetRuinsAsync();
            public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync() => _inner.GetBuildingAsync();
            public Task<List<int>> GetTownListAsync(int? season = null) => _inner.GetTownListAsync(season);
            public Task<List<int>> GetAlphaTownListAsync() => _inner.GetAlphaTownListAsync();
            public Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids) => _inner.GetTownDetailsAsync(ids);
            public Task<MyHordesMap> GetMapDetailsAsync(int mapId) => _inner.GetMapDetailsAsync(mapId);

            private MyHordesUserDetailsDto WithCity(MyHordesUserDetailsDto me)
            {
                me.Map!.City = new MyHordesCity { Chantiers = _city.Chantiers, Buildings = OmitBuildings ? null : _city.Buildings, Chaos = IsChaos, Devast = IsDevasted };
                me.Map.Days = Days;
                return me;
            }
        }

        private sealed class Setup : IDisposable
        {
            public IDisposable Factory { get; init; } = null!;
            public void Dispose() => Factory.Dispose();
            public int TownId { get; init; }
            public int UserId { get; init; }
            public string Suffix { get; init; } = "";
            public string BuildingUid { get; init; } = "";
            public GazetteRepository Repository { get; init; } = null!;
            public IServiceProvider Services { get; init; } = null!;
        }

        private Setup NewSetup(int days)
        {
            var suffix = Guid.NewGuid().ToString("N").Substring(0, 8);
            var random = new Random();
            var townId = random.Next(1, int.MaxValue);
            var userId = random.Next(1, int.MaxValue);
            int mhId;
            string uid;
            using (var scope = _factory.Services.CreateScope())
            {
                var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
                context.Towns.Add(new Town { IdTown = townId, MapId = townId, Name = "test-town-" + suffix, IsFinished = false });
                context.Users.Add(new User { IdUser = userId, Name = "test-user-" + suffix });
                context.SaveChanges();
                var building = context.Buildings.First(b => b.MhId != null);
                mhId = building.MhId!.Value;
                uid = building.Uid;
            }
            var city = new MyHordesCity
            {
                Chantiers = new(),
                Buildings = new() { new MyHordesBuildingDto { Id = mhId, HasLevels = 2 } }
            };
            var repository = new GazetteRepository(new FixedMapIdMyHordesApiRepository(townId, userId, "test-user-" + suffix), city, days);
            var factory = _factory.WithWebHostBuilder(builder =>
            {
                builder.ConfigureTestServices(services => services.AddScoped<IMyHordesApiRepository>(_ => repository));
            });
            return new Setup { TownId = townId, UserId = userId, Suffix = suffix, BuildingUid = uid, Repository = repository, Services = factory.Services, Factory = factory };
        }

        private static async Task<ExternalToolsUpdateProgress> Update(Setup setup)
        {
            using var scope = setup.Services.CreateScope();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();
            var userInfoProvider = scope.ServiceProvider.GetRequiredService<IUserInfoProvider>();
            userInfoProvider.UserId = setup.UserId;
            userInfoProvider.UserKey = "test-user-key-" + setup.Suffix;
            userInfoProvider.TownDetail = new SimpleMeTownDetailDto { TownId = setup.TownId };
            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = "api", IsGestHordes = "none", IsFataMorgana = "none", IsBigBrothHordes = "none"
                    }
                },
                TownDetails = new UpdateTownDetailsDto { TownId = setup.TownId, TownX = 0, TownY = 0, IsChaos = false }
            };
            var sink = new ExternalToolsUpdateProgress(setup.UserId, DateTime.UtcNow);
            ExternalToolsUpdatePlan.Declare(request, sink);
            await service.UpdateExternalsTools(request, sink);
            return sink;
        }

        private static ExternalToolUpdateState MhoState(ExternalToolsUpdateProgress sink) =>
            sink.Snapshot().Tools.Single(tool => tool.Tool == ExternalToolId.MyHordesOptimizer.ToContractId());

        private static string Errors(ExternalToolsUpdateProgress sink) =>
            string.Join(" | ", sink.Snapshot().Tools.SelectMany(tool => tool.Errors.Select(error => $"{tool.Tool}/{error.Unit}: {error.Message}")));

        private MhoContext Verify(out IServiceScope scope)
        {
            scope = _factory.Services.CreateScope();
            return scope.ServiceProvider.GetRequiredService<MhoContext>();
        }

        [Fact]
        public async Task Premiere_MAJ_du_jour_enregistre_la_gazette()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412, Def = 455, Water = 3 };

            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            var row = db.TownGazettes.Single(g => g.IdTown == setup.TownId);
            row.Day.Should().Be(5);
            row.Attack.Should().Be(412);
            row.Defense.Should().Be(455);
            row.WaterLost.Should().Be(3);
            row.BuildingLevels.Should().Contain($"\"{setup.BuildingUid}\":2");
            setup.Repository.GazetteCalls.Should().Be(1);
        }

        [Fact]
        public async Task Seconde_MAJ_du_meme_jour_ne_redemande_pas_la_gazette()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412, Def = 455, Water = 3, RegenDir = new MyHordesLangString { De = "Nordosten" } };

            await Update(setup);
            setup.Repository.News = null;
            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            setup.Repository.GazetteCalls.Should().Be(1);
            db.TownGazettes.Count(g => g.IdTown == setup.TownId).Should().Be(1);
            db.MapCellDigUpdates.Single(u => u.IdTown == setup.TownId && u.Day == 5).DirectionRegen.Should().Be((int)DirectionEnum.NorthEst);
        }

        [Fact]
        public async Task Gazette_vide_rien_enregistre_et_retentee()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = null;

            await Update(setup);
            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownGazettes.Any(g => g.IdTown == setup.TownId).Should().BeFalse();
            setup.Repository.GazetteCalls.Should().Be(2);
        }

        [Fact]
        public async Task Jour_1_ne_demande_pas_la_gazette()
        {
            using var setup = NewSetup(1);
            setup.Repository.News = new MyHordesNews { Z = 1 };

            var sink = await Update(setup);

            MhoState(sink).Status.Should().Be("success", Errors(sink));
            setup.Repository.GazetteCalls.Should().Be(0);
        }

        [Fact]
        public async Task Sans_scrutateur_la_gazette_est_enregistree_vent_inconnu()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412, Def = 455, Water = 3 };

            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownGazettes.Count(g => g.IdTown == setup.TownId).Should().Be(1);
            db.MapCellDigUpdates.Single(u => u.IdTown == setup.TownId && u.Day == 5).DirectionRegen.Should().Be((int)DirectionEnum.All);
        }

        [Fact]
        public async Task Vent_de_la_gazette_utilise_par_la_regeneration()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412, RegenDir = new MyHordesLangString { De = "Nordosten" } };

            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            db.MapCellDigUpdates.Single(u => u.IdTown == setup.TownId && u.Day == 5).DirectionRegen.Should().Be((int)DirectionEnum.NorthEst);
        }

        [Fact]
        public async Task Echec_de_la_gazette_fait_echouer_la_MAJ_sans_ecriture()
        {
            using var setup = NewSetup(5);
            setup.Repository.GazetteFailure = new MyHordesApiException("quota", HttpStatusCode.TooManyRequests);

            var sink = await Update(setup);

            MhoState(sink).Status.Should().Be("error");

            using var db = Verify(out var scope);
            using var _ = scope;
            setup.Repository.GazetteCalls.Should().Be(1);
            db.TownGazettes.Any(g => g.IdTown == setup.TownId).Should().BeFalse();
            db.TownBuildings.Any(b => b.IdTown == setup.TownId).Should().BeFalse();
        }

        [Fact]
        public async Task Gazette_d_un_autre_jour_est_ignoree()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412, RegenDir = new MyHordesLangString { De = "Nordosten" } };
            setup.Repository.GazetteDaysOf = _ => 6;

            var sink = await Update(setup);

            MhoState(sink).Status.Should().Be("success", Errors(sink));
            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownGazettes.Any(g => g.IdTown == setup.TownId).Should().BeFalse();
            db.MapCellDigUpdates.Single(u => u.IdTown == setup.TownId && u.Day == 5).DirectionRegen.Should().Be((int)DirectionEnum.All);
        }

        [Fact]
        public async Task Gazette_sans_jour_est_ignoree()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412 };
            setup.Repository.GazetteDaysOf = _ => null;

            var sink = await Update(setup);

            MhoState(sink).Status.Should().Be("success", Errors(sink));
            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownGazettes.Any(g => g.IdTown == setup.TownId).Should().BeFalse();
        }

        [Fact]
        public async Task Sans_liste_de_batiments_aucune_gazette_enregistree()
        {
            using var setup = NewSetup(5);
            setup.Repository.News = new MyHordesNews { Z = 412 };
            setup.Repository.OmitBuildings = true;

            var sink = await Update(setup);

            MhoState(sink).Status.Should().Be("success", Errors(sink));
            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownGazettes.Any(g => g.IdTown == setup.TownId).Should().BeFalse();
        }

        /// <summary>Requiert 2026_12_21_town_day_state.sql sur la base de test.</summary>
        [Fact]
        public async Task L_etat_de_la_ville_est_enregistre_a_la_premiere_MAJ_de_chaque_jour()
        {
            using var setup = NewSetup(5);
            setup.Repository.IsChaos = false;
            setup.Repository.IsDevasted = false;
            await Update(setup);
            setup.Repository.IsChaos = true;
            await Update(setup);
            setup.Repository.Days = 6;
            await Update(setup);
            setup.Repository.Days = 7;
            setup.Repository.IsChaos = null;

            await Update(setup);

            using var db = Verify(out var scope);
            using var _ = scope;
            db.TownDayStates.Where(state => state.IdTown == setup.TownId).OrderBy(state => state.Day).Select(state => new { state.Day, state.IsChaos, state.IsDevasted })
                .Should().Equal(new { Day = 5, IsChaos = false, IsDevasted = false }, new { Day = 6, IsChaos = true, IsDevasted = false });
        }

        [Fact]
        public void Record_deux_fois_le_meme_jour_n_insere_qu_une_ligne()
        {
            var townId = new Random().Next(1, int.MaxValue);
            using var scope = _factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var news = new MyHordesNews { Z = 1, Def = 2, Water = 3 };
            try
            {
                TownGazetteRecorder.Record(db, townId, 7, news, null).Should().BeTrue();
                db.SaveChanges();
                TownGazetteRecorder.Record(db, townId, 7, news, null).Should().BeFalse();
                db.SaveChanges();
                db.TownGazettes.Count(g => g.IdTown == townId).Should().Be(1);
            }
            finally
            {
                db.TownGazettes.Where(g => g.IdTown == townId).ExecuteDelete();
            }
        }
    }
}
