using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using AutoMapper;
using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Expeditions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Expeditions.Request;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.MapRoutes;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Models.Expeditions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Impl.MapRoutes;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using MyHordesOptimizerApiIntegrationTests.Controllers;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    /// <summary>
    /// Lot 4 des tracés d'expédition : lien partie ↔ tracé (droits, une copie par jour, visibilité, direction,
    /// nouvelle version diffusée), copie d'un jour à l'autre, consignes par case et observateurs. Avec le vrai
    /// contrôle d'accès. Requiert les scripts 2026_10_05_map_routes.sql et 2026_10_05_map_routes_hero_fk.sql.
    /// </summary>
    public class ExpeditionServiceMapRouteTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private const int Day = 5;
        private const int TownX = 20;
        private const int TownY = 20;

        private readonly MyHordesOptimizerApplicationFactory _factory;

        public ExpeditionServiceMapRouteTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private sealed record SeededTown(int TownId, int AliveUserId, int DeadUserId, int OutsiderUserId);

        /// <summary>Un scope par appel : MhoContext est Transient et capturé à la construction du service.</summary>
        private IExpeditionService NewService(int userId, int? tokenMapId)
        {
            var provider = _factory.Services.CreateScope().ServiceProvider;
            var userInfo = provider.GetRequiredService<IUserInfoProvider>();
            userInfo.UserId = userId;
            userInfo.TownDetail = tokenMapId.HasValue ? new SimpleMeTownDetailDto { TownId = tokenMapId.Value } : null!;
            return new ExpeditionService(
                provider.GetRequiredService<IServiceScopeFactory>(),
                provider.GetRequiredService<IMapper>(),
                userInfo,
                provider.GetRequiredService<ILogger<ExpeditionService>>(),
                provider.GetRequiredService<MhoContext>(),
                provider.GetRequiredService<TownSyncLock>(),
                new TownAccessService(provider.GetRequiredService<IServiceScopeFactory>(), userInfo));
        }

        private IExpeditionService AsAlive(SeededTown town) => NewService(town.AliveUserId, town.TownId);

        private MhoContext NewContext()
        {
            return _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();
        }

        private SeededTown SeedTown()
        {
            var (townId, aliveUserId, deadUserId, outsiderUserId) = AttackTestSupport.SeedTown(NewContext(), Day);
            using var context = NewContext();
            var town = context.Towns.Single(candidate => candidate.IdTown == townId);
            town.X = TownX;
            town.Y = TownY;
            context.SaveChanges();
            return new SeededTown(townId, aliveUserId, deadUserId, outsiderUserId);
        }

        /// <summary>Tracé vers le nord : y absolu décroissant depuis la ville.</summary>
        private int SeedRoute(int townId, int authorId, bool isPrivate = false, bool isEditableByAll = false, int[]? sharedUserIds = null, bool isReady = true)
        {
            using var context = NewContext();
            var cells = new List<MapRoutePointDto> { new() { X = TownX, Y = TownY }, new() { X = TownX, Y = TownY - 1 }, new() { X = TownX, Y = TownY - 2 } };
            var route = new MapRoute
            {
                IdTown = townId,
                Label = "Nord 🧭",
                Color = "teal",
                IdAuthor = authorId,
                IsPrivate = isPrivate,
                IsEditableByAll = isEditableByAll,
                IsReady = isReady,
                Cells = MapRouteJson.SerializePoints(cells),
                Stops = MapRouteJson.SerializeStops(new List<MapRouteStopDto> { new() { X = TownX, Y = TownY - 2, Mode = MapRouteStopModes.Best } }),
                Length = cells.Count - 1,
                MapRouteShares = (sharedUserIds ?? Array.Empty<int>()).Select(userId => new MapRouteShare { IdUser = userId }).ToList()
            };
            context.MapRoutes.Add(route);
            context.SaveChanges();
            return route.IdMapRoute;
        }

        /// <summary>Expédition du jour et sa partie par défaut.</summary>
        private async Task<(int ExpeditionId, int PartId)> SeedExpedition(SeededTown town, int day = Day, string? state = null)
        {
            var expedition = await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { PartsId = new List<int>() }, town.TownId, day);
            var partId = expedition.Parts!.Single().Id!.Value;
            if (state is not null)
            {
                await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { Id = expedition.Id, State = state, PartsId = new List<int> { partId } }, town.TownId, day);
            }
            return (expedition.Id!.Value, partId);
        }

        private void SetRouteReady(int routeId, bool isReady)
        {
            using var context = NewContext();
            context.MapRoutes.Where(route => route.IdMapRoute == routeId).ExecuteUpdate(setters => setters.SetProperty(route => route.IsReady, isReady));
        }

        /// <summary>Expédition « ready » liée à un tracé repassé en préparation en base.</summary>
        private async Task<(int ExpeditionId, int PartId, int RouteId)> SeedReadyLinked(SeededTown town, int day = Day)
        {
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town, day, ExpeditionConstants.ExpeditionStateReady);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            SetRouteReady(routeId, false);
            return (expeditionId, partId, routeId);
        }

        private static ExpeditionPartRequestDto PartRequest(int partId, int? mapRouteId)
        {
            return new ExpeditionPartRequestDto { Id = partId, OrdersId = new List<int>(), CitizensId = new List<int>(), MapRouteId = mapRouteId };
        }

        private MapRoute LoadRoute(int routeId)
        {
            using var context = NewContext();
            return context.MapRoutes.AsNoTracking().Include(route => route.MapRouteShares).Include(route => route.ExpeditionParts)
                .Single(route => route.IdMapRoute == routeId);
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TraceDeLaVille_LieLeResumeLaDirectionEtUneNouvelleVersion()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            var service = AsAlive(town);

            var part = await service.SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            part.MapRouteId.Should().Be(routeId);
            part.MapRoute!.Label.Should().Be("Nord 🧭");
            part.MapRoute.Cells.Should().HaveCount(3);
            part.MapRoute.Version.Should().Be(1);
            part.Path.Should().Be("Nord 🧭");
            part.Direction.Should().Be(DirectionEnum.North.GetDescription());
            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == routeId && change.Version == 1);
            LoadRoute(routeId).ExpeditionParts.Select(linked => linked.IdExpeditionPart).Should().Equal(partId);
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_MemeTrace_NeChangePasLaVersion()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var service = AsAlive(town);

            var part = await service.SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            part.MapRouteId.Should().Be(routeId);
            part.MapRoute!.Version.Should().Be(1);
            service.TakeMapRouteChanges().Should().BeEmpty();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_NouveauLien_DirectionDemandeeIgnoree()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            var request = PartRequest(partId, routeId);
            request.Direction = DirectionEnum.South.GetDescription();

            var part = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, request);

            part.Direction.Should().Be(DirectionEnum.North.GetDescription());
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_MemeTrace_DirectionDemandeeIgnoree()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var request = PartRequest(partId, routeId);
            request.Direction = DirectionEnum.South.GetDescription();

            var part = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, request);

            part.Direction.Should().Be(DirectionEnum.North.GetDescription());
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_SansTrace_DirectionDemandeeConservee()
        {
            var town = SeedTown();
            var (expeditionId, partId) = await SeedExpedition(town);
            var request = PartRequest(partId, mapRouteId: null);
            request.Direction = DirectionEnum.South.GetDescription();

            var part = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, request);

            part.Direction.Should().Be(DirectionEnum.South.GetDescription());
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TracePriveDeLAuteur_DevientVisibleDeToutLaVille()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId, isPrivate: true, sharedUserIds: new[] { town.DeadUserId });
            var (expeditionId, partId) = await SeedExpedition(town);

            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            var route = LoadRoute(routeId);
            route.IsPrivate.Should().BeFalse();
            route.MapRouteShares.Should().BeEmpty();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TracePriveDUnAutreNonModifiable_Refuse()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.DeadUserId, isPrivate: true, isEditableByAll: false, sharedUserIds: new[] { town.AliveUserId });
            var (expeditionId, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            await act.Should().ThrowAsync<MhoForbiddenException>();
            LoadRoute(routeId).IsPrivate.Should().BeTrue();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TracePriveNonVisible_Refuse()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.DeadUserId, isPrivate: true, isEditableByAll: true);
            var (expeditionId, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            await act.Should().ThrowAsync<MhoForbiddenException>();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TraceDUneAutreVille_Refuse()
        {
            var townA = SeedTown();
            var townB = SeedTown();
            var routeOfB = SeedRoute(townB.TownId, townB.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(townA);

            Func<Task> act = () => AsAlive(townA).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeOfB));

            await act.Should().ThrowAsync<MhoForbiddenException>();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TraceDejaLieAUnAutreJour_Refuse()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (tomorrowExpeditionId, tomorrowPartId) = await SeedExpedition(town, day: Day + 1);
            await AsAlive(town).SaveExpeditionPartAsync(tomorrowExpeditionId, PartRequest(tomorrowPartId, routeId));
            var (expeditionId, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_Delier_NouvelleVersionDuTraceQuitte()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var service = AsAlive(town);

            var part = await service.SaveExpeditionPartAsync(expeditionId, PartRequest(partId, mapRouteId: null));

            part.MapRouteId.Should().BeNull();
            part.MapRoute.Should().BeNull();
            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == routeId && change.Version == 2);
            var route = LoadRoute(routeId);
            route.Version.Should().Be(2);
            route.ExpeditionParts.Should().BeEmpty();
        }

        [Fact]
        public async Task DeleteExpeditionPart_PartieLiee_NouvelleVersionDuTrace()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var service = AsAlive(town);

            await service.DeleteExpeditionPartAsync(partId);

            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == routeId && change.Version == 2);
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_TraceDejaLieAUneAutrePartieDuJour_Refuse()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            var (otherExpeditionId, otherPartId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            Func<Task> act = () => AsAlive(town).SaveExpeditionPartAsync(otherExpeditionId, PartRequest(otherPartId, routeId));

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_MemeTraceMemePartie_Accepte()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            var part = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            part.MapRouteId.Should().Be(routeId);
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_RetraitDuTrace_FigeLEtat()
        {
            var town = SeedTown();
            var (expeditionId, partId, routeId) = await SeedReadyLinked(town);

            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, mapRouteId: null));

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task DeleteExpeditionPart_FigeLEtat()
        {
            var town = SeedTown();
            var (_, partId, routeId) = await SeedReadyLinked(town);

            await AsAlive(town).DeleteExpeditionPartAsync(partId);

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task DeleteExpedition_FigeLEtat()
        {
            var town = SeedTown();
            var (expeditionId, _, routeId) = await SeedReadyLinked(town);

            await AsAlive(town).DeleteExpeditionAsync(expeditionId);

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task CopyExpeditionsAsync_JourCibleRemplace_FigeLEtat()
        {
            var town = SeedTown();
            await SeedExpedition(town);
            var (_, _, routeId) = await SeedReadyLinked(town, Day + 1);

            await AsAlive(town).CopyExpeditionsAsync(town.TownId, fromDay: Day, targetDay: Day + 1);

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task SaveExpeditionAsync_PartieSupprimeeParLePatch_FigeLEtat()
        {
            var town = SeedTown();
            var (expeditionId, _, routeId) = await SeedReadyLinked(town);
            var otherPart = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, new ExpeditionPartRequestDto { OrdersId = new List<int>(), CitizensId = new List<int>() });

            await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = ExpeditionConstants.ExpeditionStateReady, PartsId = new List<int> { otherPart.Id!.Value } }, town.TownId, Day);

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task SaveExpeditionPartAsync_RetraitDuTraceLibrePret_NeLeRetrogradePas()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId, isReady: true);
            var (expeditionId, partId) = await SeedExpedition(town, state: ExpeditionConstants.ExpeditionStateStop);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            SetRouteReady(routeId, true);

            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, mapRouteId: null));

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task SaveExpeditionAsync_PartieSupprimeeParLePatch_UtiliseLeNouvelEtat()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town, state: ExpeditionConstants.ExpeditionStateStop);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            SetRouteReady(routeId, false);
            var otherPart = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, new ExpeditionPartRequestDto { OrdersId = new List<int>(), CitizensId = new List<int>() });

            await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = ExpeditionConstants.ExpeditionStateReady, PartsId = new List<int> { otherPart.Id!.Value } }, town.TownId, Day);

            LoadRoute(routeId).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task SaveExpeditionAsync_PartieSupprimeeParLePatch_DiffuseLeTrace()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town, state: ExpeditionConstants.ExpeditionStateStop);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var otherPart = await AsAlive(town).SaveExpeditionPartAsync(expeditionId, new ExpeditionPartRequestDto { OrdersId = new List<int>(), CitizensId = new List<int>() });
            var service = AsAlive(town);

            await service.SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = ExpeditionConstants.ExpeditionStateStop, PartsId = new List<int> { otherPart.Id!.Value } }, town.TownId, Day);

            service.TakeMapRouteChanges().Should().Contain(change => change.Id == routeId);
        }

        [Fact]
        public async Task SaveExpeditionAsync_ChangementDEtat_DiffuseLesTraces()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town, state: "stop");
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var unchanged = AsAlive(town);
            await unchanged.SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = "stop", PartsId = new List<int> { partId } }, town.TownId, Day);
            var service = AsAlive(town);

            await service.SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = ExpeditionConstants.ExpeditionStateReady, PartsId = new List<int> { partId } }, town.TownId, Day);

            unchanged.TakeMapRouteChanges().Should().BeEmpty();
            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == routeId && change.Version == 2);
        }

        [Fact]
        public async Task CopyExpeditionsAsync_PartieLiee_CopieLeTraceEtLesConsignesParCase()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            int itemId;
            using (var context = NewContext())
            {
                itemId = context.Items.First().IdItem;
            }
            await AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto>
            {
                new() { Type = "checkbox", Text = "texte", Position = 0 },
                new() { Type = "checkbox", Position = 1, X = TownX, Y = TownY - 1, Kind = ExpeditionOrderKinds.Pick, ItemId = itemId, Quantity = 2 }
            });
            var service = AsAlive(town);

            var copies = await service.CopyExpeditionsAsync(town.TownId, fromDay: Day, targetDay: Day + 1);

            var copiedPart = copies.Single().Parts!.Single();
            copiedPart.MapRouteId.Should().NotBeNull().And.NotBe(routeId);
            copiedPart.MapRoute!.Label.Should().Be("Nord 🧭");
            copiedPart.MapRoute.Version.Should().Be(0);
            copiedPart.Direction.Should().Be(DirectionEnum.North.GetDescription());
            var typed = copiedPart.Orders!.Single(order => order.Kind is not null);
            typed.Position.Should().Be(1);
            typed.X.Should().Be(TownX);
            typed.Y.Should().Be(TownY - 1);
            typed.Kind.Should().Be(ExpeditionOrderKinds.Pick);
            typed.ItemId.Should().Be(itemId);
            typed.Quantity.Should().Be(2);
            typed.IsDone.Should().BeFalse();
            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == copiedPart.MapRouteId);
            LoadRoute(routeId).ExpeditionParts.Select(linked => linked.IdExpeditionPart).Should().Equal(partId);
            var copy = LoadRoute(copiedPart.MapRouteId!.Value);
            copy.IdAuthor.Should().Be(town.AliveUserId);
            copy.Cells.Should().Be(LoadRoute(routeId).Cells);
        }

        [Fact]
        public async Task DuplicateExpeditionAsync_CopieLaStructureSansLesInscrits_EnPreparationEnDernier()
        {
            var town = SeedTown();
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { Id = expeditionId, State = "ready", Label = "Nord", MinPdc = 3, Position = 2, PartsId = new List<int> { partId } }, town.TownId, Day);
            var (lastExpeditionId, lastPartId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionAsync(new ExpeditionRequestDto { Id = lastExpeditionId, State = "stop", Position = 4, PartsId = new List<int> { lastPartId } }, town.TownId, Day);
            int itemId;
            using (var context = NewContext())
            {
                itemId = context.Items.First().IdItem;
            }
            var citizen = await AsAlive(town).SaveExpeditionCitizenAsync(partId, new ExpeditionCitizenRequestDto { IdUser = town.AliveUserId, Pdc = 2, NombrePeDepart = 3, OrdersId = new List<int>() });
            await AsAlive(town).UpdateExpeditionBag(citizen.Id!.Value, new ExpeditionBagRequestDto { Items = new List<ExpeditionBagItemRequestDto> { new() { Id = itemId, Count = 2 } } });
            await AsAlive(town).SaveCitizenOrdersAsync(citizen.Id!.Value, new List<ExpeditionOrderDto> { new() { Type = "checkbox", Text = "perso" } });
            await AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto> { new() { Type = "checkbox", Text = "groupe", IsDone = true } });

            var copy = await AsAlive(town).DuplicateExpeditionAsync(expeditionId, "Nord (copie)", keepRoute: true, keepGeneralOrders: true, keepRouteOrders: true);

            copy.Id.Should().NotBe(expeditionId);
            copy.Label.Should().Be("Nord (copie)");
            copy.State.Should().Be("stop");
            copy.MinPdc.Should().Be(3);
            copy.Position.Should().Be(5);
            var copiedPart = copy.Parts!.Single();
            copiedPart.Id.Should().NotBe(partId);
            var copiedOrder = copiedPart.Orders!.Single();
            copiedOrder.Text.Should().Be("groupe");
            copiedOrder.IsDone.Should().BeFalse();
            var copiedCitizen = copiedPart.Citizens!.Single(place => place.NombrePeDepart == 3);
            copiedCitizen.IdUser.Should().BeNull();
            copiedCitizen.Pdc.Should().Be(0);
            copiedCitizen.Bag!.Items.Single().Count.Should().Be(2);
            copiedCitizen.Orders!.Single().Text.Should().Be("perso");
            using (var context = NewContext())
            {
                context.Expeditions.Count(expedition => expedition.IdTown == town.TownId && expedition.Day == Day).Should().Be(3);
                context.ExpeditionCitizens.Single(place => place.IdExpeditionCitizen == citizen.Id).IdUser.Should().Be(town.AliveUserId);
            }
        }

        [Fact]
        public async Task DuplicateExpeditionAsync_PartieLiee_CopieLeTraceEtLeDiffuse()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var service = AsAlive(town);

            var copy = await service.DuplicateExpeditionAsync(expeditionId, null, keepRoute: true, keepGeneralOrders: true, keepRouteOrders: true);

            var copiedPart = copy.Parts!.Single();
            copiedPart.MapRouteId.Should().NotBeNull().And.NotBe(routeId);
            copiedPart.MapRoute!.Label.Should().Be("Nord 🧭");
            copiedPart.Direction.Should().Be(DirectionEnum.North.GetDescription());
            service.TakeMapRouteChanges().Should().ContainSingle(change => change.Id == copiedPart.MapRouteId);
            LoadRoute(routeId).ExpeditionParts.Select(linked => linked.IdExpeditionPart).Should().Equal(partId);
            LoadRoute(copiedPart.MapRouteId!.Value).Cells.Should().Be(LoadRoute(routeId).Cells);
            LoadRoute(copiedPart.MapRouteId!.Value).IsReady.Should().BeTrue();
        }

        [Fact]
        public async Task DuplicateExpeditionAsync_SansLeTrace_DelieLaCopieEtRetireLesConsignesDeCase()
        {
            var town = SeedTown();
            var (expeditionId, partId, routeId) = await SeedExpeditionWithAllOrders(town);
            var service = AsAlive(town);

            var copy = await service.DuplicateExpeditionAsync(expeditionId, null, keepRoute: false, keepGeneralOrders: true, keepRouteOrders: true);

            copy.Parts!.Single().MapRouteId.Should().BeNull();
            OrderTexts(copy).Should().BeEquivalentTo("générale", "perso");
            service.TakeMapRouteChanges().Should().BeEmpty();
            LoadRoute(routeId).ExpeditionParts.Select(linked => linked.IdExpeditionPart).Should().Equal(partId);
        }

        [Fact]
        public async Task DuplicateExpeditionAsync_SansConsignesGenerales_GardeCellesDuTrace()
        {
            var town = SeedTown();
            var (expeditionId, _, routeId) = await SeedExpeditionWithAllOrders(town);

            var copy = await AsAlive(town).DuplicateExpeditionAsync(expeditionId, null, keepRoute: true, keepGeneralOrders: false, keepRouteOrders: true);

            copy.Parts!.Single().MapRouteId.Should().NotBeNull().And.NotBe(routeId);
            OrderTexts(copy).Should().BeEquivalentTo("case", "perso sur case");
        }

        [Fact]
        public async Task DuplicateExpeditionAsync_TraceSansSesConsignes_GardeLesGenerales()
        {
            var town = SeedTown();
            var (expeditionId, _, routeId) = await SeedExpeditionWithAllOrders(town);

            var copy = await AsAlive(town).DuplicateExpeditionAsync(expeditionId, null, keepRoute: true, keepGeneralOrders: true, keepRouteOrders: false);

            copy.Parts!.Single().MapRouteId.Should().NotBeNull().And.NotBe(routeId);
            OrderTexts(copy).Should().BeEquivalentTo("générale", "perso");
        }

        /// <summary>Expédition liée à un tracé, avec des consignes générales et de case sur la partie et sur une place.</summary>
        private async Task<(int ExpeditionId, int PartId, int RouteId)> SeedExpeditionWithAllOrders(SeededTown town)
        {
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));
            var place = await AsAlive(town).SaveExpeditionCitizenAsync(partId, new ExpeditionCitizenRequestDto { OrdersId = new List<int>() });
            await AsAlive(town).SaveCitizenOrdersAsync(place.Id!.Value, new List<ExpeditionOrderDto> { new() { Type = "checkbox", Text = "perso" }, new() { Type = "checkbox", Text = "perso sur case", X = 3, Y = 4 } });
            await AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto> { new() { Type = "checkbox", Text = "générale" }, new() { Type = "checkbox", Text = "case", X = 3, Y = 4 } });
            return (expeditionId, partId, routeId);
        }

        /// <summary>Textes des consignes d'une expédition à une partie, places comprises.</summary>
        private static IEnumerable<string?> OrderTexts(ExpeditionDto expedition)
        {
            var part = expedition.Parts!.Single();
            return part.Orders!.Concat(part.Citizens!.SelectMany(place => place.Orders!)).Select(order => order.Text);
        }

        [Fact]
        public async Task SavePartOrdersAsync_ConsigneTypeeSurUneCase_Enregistree()
        {
            var town = SeedTown();
            var (_, partId) = await SeedExpedition(town);

            var orders = await AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto>
            {
                new() { Type = "checkbox", X = 3, Y = 4, Kind = ExpeditionOrderKinds.Hero, HeroSkill = "hero_generic_rescue" },
                new() { Type = "checkbox", X = 3, Y = 4, Kind = ExpeditionOrderKinds.Wait, TargetUserId = town.DeadUserId }
            });

            orders.Should().HaveCount(2);
            orders.Single(order => order.Kind == ExpeditionOrderKinds.Hero).HeroSkill.Should().Be("hero_generic_rescue");
            orders.Single(order => order.Kind == ExpeditionOrderKinds.Wait).TargetUserId.Should().Be(town.DeadUserId);
        }

        [Fact]
        public async Task SavePartOrdersAsync_CaseHorsDeLaCarte_Refuse()
        {
            var town = SeedTown();
            var (_, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto> { new() { Type = "text", Text = "loin", X = 40, Y = 0 } });

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SavePartOrdersAsync_CitoyenAAttendreEtranger_Refuse()
        {
            var town = SeedTown();
            var (_, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto>
            {
                new() { Type = "checkbox", Kind = ExpeditionOrderKinds.Wait, TargetUserId = town.OutsiderUserId }
            });

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task SavePartOrdersAsync_ObjetInconnu_Refuse()
        {
            var town = SeedTown();
            var (_, partId) = await SeedExpedition(town);

            Func<Task> act = () => AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto>
            {
                new() { Type = "checkbox", Kind = ExpeditionOrderKinds.Use, ItemId = int.MaxValue }
            });

            await act.Should().ThrowAsync<MhoTechnicalException>();
        }

        [Fact]
        public async Task UpdateExpeditionOrder_NeChangeNiLaCaseNiLeType()
        {
            var town = SeedTown();
            var (_, partId) = await SeedExpedition(town);
            var saved = (await AsAlive(town).SavePartOrdersAsync(partId, new List<ExpeditionOrderDto>
            {
                new() { Type = "checkbox", X = 3, Y = 4, Kind = ExpeditionOrderKinds.Camp }
            })).Single();

            var updated = await AsAlive(town).UpdateExpeditionOrderAsync(new ExpeditionOrderDto { Id = saved.Id, Type = "checkbox", IsDone = true, X = 39, Y = 39, Kind = ExpeditionOrderKinds.Explore });

            updated.IsDone.Should().BeTrue();
            updated.X.Should().Be(3);
            updated.Y.Should().Be(4);
            updated.Kind.Should().Be(ExpeditionOrderKinds.Camp);
        }

        [Fact]
        public async Task GetExpeditionsByDayAsync_Observateur_SansTrace_Citoyen_AvecTrace()
        {
            var town = SeedTown();
            var routeId = SeedRoute(town.TownId, town.AliveUserId);
            var (expeditionId, partId) = await SeedExpedition(town);
            await AsAlive(town).SaveExpeditionPartAsync(expeditionId, PartRequest(partId, routeId));

            var asCitizen = await AsAlive(town).GetExpeditionsByDayAsync(town.TownId, Day);
            var asObserver = await NewService(town.OutsiderUserId, tokenMapId: null).GetExpeditionsByDayAsync(town.TownId, Day);

            asCitizen.Single().Parts!.Single().MapRoute!.Id.Should().Be(routeId);
            var observedPart = asObserver.Single().Parts!.Single();
            observedPart.MapRouteId.Should().BeNull();
            observedPart.MapRoute.Should().BeNull();
            observedPart.Path.Should().BeNull();
        }
    }
}
