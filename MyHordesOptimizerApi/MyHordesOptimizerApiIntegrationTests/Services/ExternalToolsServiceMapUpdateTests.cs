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
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Fakes;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    public class ExternalToolsServiceMapUpdateTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExternalToolsServiceMapUpdateTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private const int TownX = 100;
        private const int TownY = 100;

        private static int SeedTown(MhoContext context)
        {
            var townId = new Random().Next(1, PreTownIds.Offset);
            context.Towns.Add(new Town { IdTown = townId, Name = "test-town-" + Guid.NewGuid().ToString("N")[..8], MapId = townId });
            context.SaveChanges();
            return townId;
        }

        /// <summary>
        /// Régression : une case jamais vue en base (absente de allCell) faisait planter
        /// UpdateAllButKeysProperties avec un TargetException ("Non-static method requires a
        /// target"), car cellModel valait null et l'appel se faisait sans garde.
        /// </summary>
        [Fact]
        public async Task UpdateExternalsTools_ZoneJamaisVueEnBase_CreeLaCaseSansPlanter()
        {
            var fakeRepo = new SingleResponseMyHordesApiRepository();
            using var factory = _factory.WithWebHostBuilder(builder =>
            {
                builder.ConfigureTestServices(services =>
                {
                    services.AddScoped<IMyHordesApiRepository>(_ => fakeRepo);
                });
            });

            var scope = factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();

            var townId = SeedTown(context);

            fakeRepo.Response = new MyHordesUserDetailsDto
            {
                // Ville du joueur selon MyHordes : doit être celle de la requête, sinon la carte est refusée.
                MapId = townId,
                Map = new MyHordesMap
                {
                    City = new MyHordesCity { X = TownX, Y = TownY },
                    Zones = new List<MyHordesZone> { new() { X = TownX + 1, Y = TownY } }
                }
            };

            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = "api",
                        IsGestHordes = "none",
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none"
                    }
                },
                TownDetails = new UpdateTownDetailsDto { TownId = townId, TownX = TownX, TownY = TownY, IsChaos = false }
            };

            // Jeton déjà aligné sur la ville : pas de dérive, donc pas de renouvellement de jeton (qui exigerait un nom d'utilisateur).
            var userInfo = scope.ServiceProvider.GetRequiredService<MyHordesOptimizerApi.Providers.Interfaces.IUserInfoProvider>();
            userInfo.TownDetail = new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = townId };

            var response = await service.UpdateExternalsTools(request);

            response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());
            context.MapCells.AsNoTracking()
                .Any(cell => cell.IdTown == townId && cell.X == TownX + 1 && cell.Y == TownY)
                .Should().BeTrue();
        }

        /// <summary>Itinéraires créés dans MyHordes : remplacés en bloc par ceux du jour, auteurs connus de MHO gardés.</summary>
        [Fact]
        public async Task UpdateExternalsTools_ItinerairesDuJeu_RemplacesParCeuxDuJour()
        {
            var fakeRepo = new SingleResponseMyHordesApiRepository();
            using var factory = _factory.WithWebHostBuilder(builder =>
            {
                builder.ConfigureTestServices(services =>
                {
                    services.AddScoped<IMyHordesApiRepository>(_ => fakeRepo);
                });
            });

            var scope = factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();

            var townId = SeedTown(context);
            context.MapRouteGames.Add(new MapRouteGame { IdTown = townId, Day = 2, Label = "hier", Length = 1, Stops = "[[100,100],[100,99]]" });
            context.SaveChanges();

            fakeRepo.Response = new MyHordesUserDetailsDto
            {
                MapId = townId,
                Map = new MyHordesMap
                {
                    Wid = 201,
                    Hei = 201,
                    Days = 3,
                    City = new MyHordesCity { X = TownX, Y = TownY },
                    Zones = new List<MyHordesZone>(),
                    Expeditions = new List<MyHordesExpeditionDto>
                    {
                        new()
                        {
                            Name = "Nord",
                            Length = 4,
                            Author = new MyHordesExpeditionAuthorDto { Id = int.MaxValue },
                            Points = new MyHordesExpeditionPointsDto { X = new List<int> { TownX, TownX, TownX + 2 }, Y = new List<int> { TownY, TownY - 2, TownY - 2 } }
                        }
                    }
                }
            };

            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = "api",
                        IsGestHordes = "none",
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none"
                    }
                },
                TownDetails = new UpdateTownDetailsDto { TownId = townId, TownX = TownX, TownY = TownY, IsChaos = false }
            };

            // Jeton déjà aligné sur la ville : pas de dérive, donc pas de renouvellement de jeton (qui exigerait un nom d'utilisateur).
            var userInfo = scope.ServiceProvider.GetRequiredService<MyHordesOptimizerApi.Providers.Interfaces.IUserInfoProvider>();
            userInfo.TownDetail = new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = townId };

            var response = await service.UpdateExternalsTools(request);

            response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());
            var gameRoutes = context.MapRouteGames.AsNoTracking().Where(gameRoute => gameRoute.IdTown == townId).ToList();
            gameRoutes.Should().ContainSingle();
            gameRoutes[0].Label.Should().Be("Nord");
            gameRoutes[0].Day.Should().Be(3);
            gameRoutes[0].Length.Should().Be(4);
            gameRoutes[0].IdAuthor.Should().BeNull();
            gameRoutes[0].Stops.Should().Be("[[100,100],[100,98],[102,98]]");
        }

        /// <summary>
        /// Synchro globale (joueur en ville) : les infos renvoyées pour toute la carte sont reportées,
        /// mais la case n'est pas datée, son contenu (sol, fouilles) n'ayant pas été relevé.
        /// </summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseOuLeJoueurNEstPas_InfosGlobalesReporteesSansDater()
        {
            var (cell, oldLastUpdateId) = await RunMapUpdate(new MyHordesZone { X = TownX + 1, Y = TownY, Danger = 2 }, "api", null);

            cell.DangerLevel.Should().Be(2);
            cell.IdLastUpdateInfo.Should().Be(oldLastUpdateId);
        }

        /// <summary>Case du joueur : MyHordes renvoie son état de fouille (details.dried), son contenu est relevé.</summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseDuJoueur_EstDatee()
        {
            var zone = new MyHordesZone { X = TownX + 1, Y = TownY, Details = new MyHordesDetails { Dried = false } };
            var (cell, oldLastUpdateId) = await RunMapUpdate(zone, "api", null);

            cell.IdLastUpdateInfo.Should().NotBeNull().And.NotBe(oldLastUpdateId);
        }

        /// <summary>Case relevée par l'addon (ville en chaos : l'API ne renvoie rien de propre au joueur).</summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseReleveeParLAddon_EstDatee()
        {
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, CitizenId = new List<int>() };
            var (cell, oldLastUpdateId) = await RunMapUpdate(new MyHordesZone { X = TownX + 1, Y = TownY }, "cell", addonCell);

            cell.NbZombie.Should().Be(3);
            cell.IdLastUpdateInfo.Should().NotBeNull().And.NotBe(oldLastUpdateId);
        }

        /// <summary>
        /// Case relevée par l'addon : la liste des présents lue en jeu fait foi. Un citoyen positionné sur la case
        /// sans y figurer passe en position inconnue ; un citoyen positionné ailleurs n'est pas touché.
        /// </summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseReleveeParLAddon_PresentsFontFoi()
        {
            var random = new Random();
            int listed = random.Next(1, int.MaxValue), absent = random.Next(1, int.MaxValue), elsewhere = random.Next(1, int.MaxValue);
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 0, CitizenId = new List<int> { listed } };

            var (_, _, townId) = await RunMapUpdate(new MyHordesZone { X = TownX + 1, Y = TownY }, "cell", addonCell, (context, town, lastUpdate) =>
            {
                context.Towns.Single(t => t.IdTown == town).IsChaos = true;
                foreach (var id in new[] { listed, absent, elsewhere })
                {
                    context.Users.Add(new User { IdUser = id, Name = "test-presence-" + id });
                }
                context.SaveChanges();
                context.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = listed, IdLastUpdateInfo = lastUpdate, Dead = false });
                context.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = absent, IdLastUpdateInfo = lastUpdate, Dead = false, PositionX = TownX + 1, PositionY = TownY });
                context.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = elsewhere, IdLastUpdateInfo = lastUpdate, Dead = false, PositionX = TownX + 5, PositionY = TownY });
                context.SaveChanges();
            });

            var citizens = NewContext().TownCitizens.AsNoTracking().Where(c => c.IdTown == townId).ToDictionary(c => c.IdUser);
            citizens[listed].PositionX.Should().Be(TownX + 1);
            citizens[listed].PositionY.Should().Be(TownY);
            citizens[absent].PositionX.Should().BeNull();
            citizens[absent].PositionY.Should().BeNull();
            citizens[elsewhere].PositionX.Should().Be(TownX + 5);
        }

        /// <summary>Hors chaos, MyHordes fournit les positions : la liste de l'addon ne retire personne.</summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseReleveeParLAddon_VilleNormale_PersonneRetire()
        {
            var absent = new Random().Next(1, int.MaxValue);
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 0, CitizenId = new List<int> { int.MaxValue } };

            var (_, _, townId) = await RunMapUpdate(new MyHordesZone { X = TownX + 1, Y = TownY }, "cell", addonCell, (context, town, lastUpdate) =>
            {
                context.Users.Add(new User { IdUser = absent, Name = "test-presence-" + absent });
                context.SaveChanges();
                context.TownCitizens.Add(new TownCitizen { IdTown = town, IdUser = absent, IdLastUpdateInfo = lastUpdate, Dead = false, PositionX = TownX + 1, PositionY = TownY });
                context.SaveChanges();
            });

            NewContext().TownCitizens.AsNoTracking().Single(c => c.IdTown == townId && c.IdUser == absent).PositionX.Should().Be(TownX + 1);
        }

        /// <summary>Marqueurs de métier seuls (éclaireur) : la case arrive sans liste de citoyens, la mise à jour aboutit.</summary>
        [Fact]
        public async Task UpdateExternalsTools_CaseSansListeDeCitoyens_NePlantePas()
        {
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, CitizenId = null };
            var (cell, oldLastUpdateId) = await RunMapUpdate(new MyHordesZone { X = TownX + 1, Y = TownY }, "cell", addonCell);
            cell.IdLastUpdateInfo.Should().NotBe(oldLastUpdateId);
        }

        /// <summary>MyHordes en quota dépassé, ville en chaos : la case lue par l'addon est enregistrée, la carte reste signalée en échec.</summary>
        [Fact]
        public async Task UpdateExternalsTools_QuotaDepasse_CaseEnChaos_Enregistree()
        {
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, ZoneEmpty = true, Objects = new List<UpdateObjectDto>(), CitizenId = new List<int>() };

            var (cell, oldLastUpdateId, townId) = await RunMapUpdateWithoutMyHordes("cell", isChaos: true, addonCell, ownTown: true);

            cell.NbZombie.Should().Be(3);
            cell.IsDryed.Should().BeTrue();
            cell.IsNeverVisited.Should().BeFalse();
            cell.IdLastUpdateInfo.Should().NotBeNull().And.NotBe(oldLastUpdateId);
            var context = NewContext();
            context.MapCellItems.AsNoTracking().Any(item => item.IdCell == cell.IdCell).Should().BeFalse("le sol lu est vide");
            context.MapCellDigUpdates.AsNoTracking().Any(night => night.IdTown == townId).Should().BeFalse("la nuit attend une réponse de MyHordes, qui donne le vent");
        }

        /// <summary>Sans l'option chaos, la page part à part : elle remplace la case que MyHordes n'a pas donnée, ville en chaos ou non.</summary>
        [Theory]
        [InlineData(false)]
        [InlineData(true)]
        public async Task UpdateExternalsTools_QuotaDepasse_SansOptionChaos_Enregistree(bool isChaos)
        {
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, CitizenId = new List<int>() };

            var (cell, oldLastUpdateId, _) = await RunMapUpdateWithoutMyHordes("api", isChaos, addonCell, ownTown: true);

            cell.NbZombie.Should().Be(3);
            cell.IdLastUpdateInfo.Should().NotBe(oldLastUpdateId);
        }

        /// <summary>Sans réponse de MyHordes, rien ne prouve que le joueur est dans la ville envoyée : ni celle du jeton ni la sienne, rien n'est écrit.</summary>
        [Fact]
        public async Task UpdateExternalsTools_QuotaDepasse_VilleDUnAutre_RienNEstEcrit()
        {
            var addonCell = new UpdateCellInfoDto { X = 1, Y = 0, Zombies = 3, CitizenId = new List<int>() };

            var (cell, oldLastUpdateId, _) = await RunMapUpdateWithoutMyHordes("cell", isChaos: true, addonCell, ownTown: false);

            cell.NbZombie.Should().BeNull();
            cell.IdLastUpdateInfo.Should().Be(oldLastUpdateId);
        }

        /// <summary>Met à jour une case connue, garnie d'un objet, alors que MyHordes répond 429, puis la relit.</summary>
        private async Task<(MapCell Cell, int OldLastUpdateId, int TownId)> RunMapUpdateWithoutMyHordes(string mhoMode, bool isChaos, UpdateCellInfoDto addonCell, bool ownTown)
        {
            using var factory = _factory.WithWebHostBuilder(builder =>
            {
                builder.ConfigureTestServices(services =>
                {
                    services.AddScoped<IMyHordesApiRepository>(_ => new ThrowingMyHordesApiRepository(HttpStatusCode.TooManyRequests, "Quota dépassé"));
                    // L'hôte de test enregistre un ITownAccessService permissif : on le remplace par le vrai.
                    services.AddScoped<ITownAccessService, TownAccessService>();
                });
            });
            using var scope = factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();

            var townId = SeedTown(context);
            var oldLastUpdate = new LastUpdateInfo { DateUpdate = DateTime.UtcNow.AddDays(-1) };
            context.LastUpdateInfos.Add(oldLastUpdate);
            context.SaveChanges();
            var knownCell = new MapCell { IdTown = townId, X = TownX + addonCell.X, Y = TownY - addonCell.Y, IsNeverVisited = true, IdLastUpdateInfo = oldLastUpdate.IdLastUpdateInfo };
            context.MapCells.Add(knownCell);
            context.SaveChanges();
            context.MapCellItems.Add(new MapCellItem { IdCell = knownCell.IdCell, IdItem = context.Items.Select(item => item.IdItem).First(), IsBroken = false, Count = 1 });
            context.SaveChanges();

            scope.ServiceProvider.GetRequiredService<MyHordesOptimizerApi.Providers.Interfaces.IUserInfoProvider>().TownDetail =
                new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = ownTown ? townId : townId - 1 };

            var response = await service.UpdateExternalsTools(new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = mhoMode,
                        IsGestHordes = "none",
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none"
                    },
                    Cell = mhoMode == "cell" ? addonCell : null,
                    PageCell = mhoMode == "cell" ? null : addonCell
                },
                TownDetails = new UpdateTownDetailsDto { TownId = townId, TownX = TownX, TownY = TownY, IsChaos = isChaos }
            });

            response.MapResponseDto.MhoApiStatus.Should().Be("Quota dépassé");
            var cell = context.MapCells.AsNoTracking().Single(mapCell => mapCell.IdCell == knownCell.IdCell);
            return (cell, oldLastUpdate.IdLastUpdateInfo, townId);
        }

        private MhoContext NewContext() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        /// <summary>
        /// Synchronise une ville dont la case de <paramref name="zone"/> existe déjà avec une ancienne
        /// date de mise à jour, puis relit cette case.
        /// </summary>
        private async Task<(MapCell Cell, int OldLastUpdateId)> RunMapUpdate(MyHordesZone zone, string mhoMode, UpdateCellInfoDto? addonCell)
        {
            var (cell, oldLastUpdateId, _) = await RunMapUpdate(zone, mhoMode, addonCell, null);
            return (cell, oldLastUpdateId);
        }

        /// <summary>Comme ci-dessus ; <paramref name="seed"/> complète la ville avant la synchro, la ville est renvoyée.</summary>
        private async Task<(MapCell Cell, int OldLastUpdateId, int TownId)> RunMapUpdate(MyHordesZone zone, string mhoMode, UpdateCellInfoDto? addonCell, Action<MhoContext, int, int>? seed)
        {
            var fakeRepo = new SingleResponseMyHordesApiRepository();
            using var factory = _factory.WithWebHostBuilder(builder =>
            {
                builder.ConfigureTestServices(services =>
                {
                    services.AddScoped<IMyHordesApiRepository>(_ => fakeRepo);
                });
            });

            var scope = factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();

            var townId = SeedTown(context);
            var oldLastUpdate = new LastUpdateInfo { DateUpdate = DateTime.UtcNow.AddDays(-1) };
            context.LastUpdateInfos.Add(oldLastUpdate);
            context.SaveChanges();
            context.MapCells.Add(new MapCell { IdTown = townId, X = zone.X!.Value, Y = zone.Y!.Value, DangerLevel = 0, IdLastUpdateInfo = oldLastUpdate.IdLastUpdateInfo });
            context.SaveChanges();
            seed?.Invoke(context, townId, oldLastUpdate.IdLastUpdateInfo);

            fakeRepo.Response = new MyHordesUserDetailsDto
            {
                MapId = townId,
                Map = new MyHordesMap
                {
                    City = new MyHordesCity { X = TownX, Y = TownY },
                    Zones = new List<MyHordesZone> { zone }
                }
            };

            var request = new UpdateRequestDto
            {
                Map = new UpdateRequestMapDto
                {
                    ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto
                    {
                        IsMyHordesOptimizer = mhoMode,
                        IsGestHordes = "none",
                        IsFataMorgana = "none",
                        IsBigBrothHordes = "none"
                    },
                    Cell = addonCell
                },
                TownDetails = new UpdateTownDetailsDto { TownId = townId, TownX = TownX, TownY = TownY, IsChaos = addonCell != null }
            };

            // Jeton déjà aligné sur la ville : pas de dérive, donc pas de renouvellement de jeton (qui exigerait un nom d'utilisateur).
            var userInfo = scope.ServiceProvider.GetRequiredService<MyHordesOptimizerApi.Providers.Interfaces.IUserInfoProvider>();
            userInfo.TownDetail = new MyHordesOptimizerApi.Dtos.MyHordesOptimizer.SimpleMeTownDetailDto { TownId = townId };

            var response = await service.UpdateExternalsTools(request);

            response.MapResponseDto.MhoApiStatus.Should().Be(ExternalToolsUpdateResponseType.Ok.GetDescription());
            var cell = context.MapCells.AsNoTracking().Single(mapCell => mapCell.IdTown == townId && mapCell.X == zone.X && mapCell.Y == zone.Y);
            return (cell, oldLastUpdate.IdLastUpdateInfo, townId);
        }

        private sealed class SingleResponseMyHordesApiRepository : IMyHordesApiRepository
        {
            public MyHordesUserDetailsDto Response { get; set; } = null!;

            public Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => Task.FromResult<MyHordesUserDetailsDto>(Response);

            public Task<Dictionary<string, MyHordesItem>> GetItemsAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetMeAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetMeIdentityAsync() => throw new NotImplementedException();
            public Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId) => throw new NotImplementedException();
            public Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids) => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync() => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync() => throw new NotImplementedException();
            public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync() => throw new NotImplementedException();
            public Task<List<int>> GetTownListAsync(int? season = null) => throw new NotImplementedException();
            public Task<List<int>> GetAlphaTownListAsync() => throw new NotImplementedException();
            public Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids) => throw new NotImplementedException();
            public Task<MyHordesMap> GetMapDetailsAsync(int mapId) => throw new NotImplementedException();
        }
    }
}
