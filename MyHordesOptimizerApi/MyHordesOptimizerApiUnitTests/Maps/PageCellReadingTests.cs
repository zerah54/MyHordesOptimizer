using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Threading.Tasks;
using FluentAssertions;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Maps;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Maps
{
    /// <summary>Case relevée sur la page du jeu, appliquée avec ou sans réponse de MyHordes.</summary>
    public class PageCellReadingTests
    {
        private const int LastUpdateId = 42;

        private sealed class ScrutateurConfiguration : IMyHordesScrutateurConfiguration
        {
            public int Id => 80;
            public int Level0 => 25;
            public int Level1 => 37;
            public int Level2 => 49;
            public int Level3 => 61;
            public int Level4 => 73;
            public int Level5 => 85;
            public int StartItemMin => 4;
            public int StartItemMax => 8;
            public int MinItemAdd => 8;
            public int MaxItemAdd => 15;
            public int? MaxItemPerCell => null;
            public int DigThrottle => 10;
            public int WindDistance => 2;
            public int WindDistanceSmallMap => -1;
        }

        private static MapCell KnownCell() => new()
        {
            X = 5,
            Y = 7,
            NbZombie = 4,
            NbZombieKilled = 2,
            IdLastUpdateInfo = 1,
            IdFloorLastUpdateInfo = 1,
            AveragePotentialRemainingDig = 6,
            MaxPotentialRemainingDig = 8
        };

        private static IReadOnlyList<DigBounds> Apply(UpdateCellInfoDto page, MapCell cell)
        {
            return PageCellReading.Apply(page, cell, new[] { cell }, DigObservations.WithoutHistory(new ScrutateurConfiguration()), LastUpdateId);
        }

        private static UpdateRequestDto Request(string mhoMode, bool isChaos, UpdateCellInfoDto? cell) => new()
        {
            Map = new UpdateRequestMapDto { Cell = cell, ToolsToUpdate = new UpdateRequestMapToolsToUpdateDetailsDto { IsMyHordesOptimizer = mhoMode } },
            TownDetails = new UpdateTownDetailsDto { TownId = 1, IsChaos = isChaos }
        };

        private static UpdateCellInfoDto FullPage() => new()
        {
            X = 1,
            Y = 2,
            Zombies = 3,
            DeadZombies = 1,
            ZoneEmpty = true,
            Objects = new List<UpdateObjectDto>(),
            CitizenId = new List<int> { 9 },
            ScavZoneLevel = 0,
            ScoutZoneLvl = 2
        };

        [Fact]
        public void Apply_ValeursRelevees_Reportees()
        {
            var cell = KnownCell();

            var bounds = Apply(FullPage(), cell);

            cell.NbZombie.Should().Be(3);
            cell.NbZombieKilled.Should().Be(1);
            cell.IsDryed.Should().BeTrue();
            cell.MaxPotentialRemainingDig.Should().Be(0);
            cell.ScavZoneLevel.Should().Be(0);
            cell.ScoutZoneLevel.Should().Be(2);
            cell.IdLastUpdateInfo.Should().Be(LastUpdateId);
            cell.IdFloorLastUpdateInfo.Should().Be(LastUpdateId, "un sol vide est un sol relevé");
            bounds.Should().Equal(DigBounds.Depleted, DigBounds.Depleted);
        }

        [Fact]
        public void Apply_ValeursAbsentes_NEffacentRien()
        {
            var cell = KnownCell();

            var bounds = Apply(new UpdateCellInfoDto { DeadZombies = 5 }, cell);

            cell.NbZombie.Should().Be(4);
            cell.NbZombieKilled.Should().Be(5);
            cell.MaxPotentialRemainingDig.Should().Be(8);
            cell.IdFloorLastUpdateInfo.Should().Be(1);
            bounds.Should().BeEmpty();
        }

        [Fact]
        public void WithoutMyHordes_ModeCase_RendLaCaseEntiere()
        {
            var page = FullPage();

            PageCellReading.WithoutMyHordes(Request("cell", true, page)).Should().BeSameAs(page);
        }

        /// <summary>Hors chaos, l'addon laisse MHO en mode « api » : la page remplace ce que MyHordes aurait donné, rien de plus.</summary>
        [Theory]
        [InlineData(true)]
        [InlineData(false)]
        public void WithoutMyHordes_PageRelevee_RendueQuellesQueSoientLesOptions(bool isChaos)
        {
            var page = new UpdateCellInfoDto { X = 1, Y = 2, Zombies = 3 };
            var request = Request("api", isChaos, FullPage());
            request.Map!.PageCell = page;

            PageCellReading.WithoutMyHordes(request).Should().BeSameAs(page, "la case partagée a été relevée pour un autre outil");
        }

        [Fact]
        public void WithoutMyHordes_CasePartielle_CompleteeParLaPage()
        {
            var partial = new UpdateCellInfoDto { X = 1, Y = 2, DeadZombies = 5, ScavZoneLevel = 2 };
            var request = Request("cell", false, partial);
            request.Map!.PageCell = new UpdateCellInfoDto { X = 1, Y = 2, Zombies = 3, ZoneEmpty = false, Objects = new List<UpdateObjectDto>(), CitizenId = new List<int> { 9 } };

            PageCellReading.WithoutMyHordes(request).Should().BeEquivalentTo(new UpdateCellInfoDto
            {
                X = 1,
                Y = 2,
                DeadZombies = 5,
                ScavZoneLevel = 2,
                Zombies = 3,
                ZoneEmpty = false,
                Objects = new List<UpdateObjectDto>(),
                CitizenId = new List<int> { 9 }
            });
            partial.Zombies.Should().BeNull("les autres outils lisent la même case en parallèle");
        }

        [Fact]
        public void WithoutMyHordes_CaseRelevePourUnAutreOutil_NeRendRien()
        {
            PageCellReading.WithoutMyHordes(Request("api", false, FullPage())).Should().BeNull();
        }

        [Fact]
        public void WithoutMyHordes_SansCaseRelevee_NeRendRien()
        {
            PageCellReading.WithoutMyHordes(Request("cell", true, null)).Should().BeNull();
        }

        public static TheoryData<Exception, bool> Failures => new()
        {
            { new MyHordesApiException(PlayerMessages.MyHordesQuotaReached, HttpStatusCode.TooManyRequests), true },
            { new MyHordesApiException(PlayerMessages.MyHordesNightlyAttack, HttpStatusCode.ServiceUnavailable), true },
            { new MhoTechnicalException("délai dépassé", new TaskCanceledException()), true },
            { new HttpRequestException("connexion refusée"), true },
            { new WebApiException("erreur", string.Empty, HttpStatusCode.TooManyRequests, null), true },
            { new WebApiException("erreur", string.Empty, HttpStatusCode.BadGateway, null), true },
            { new WebApiException("erreur", string.Empty, HttpStatusCode.NotFound, null), false },
            { new MyHordesApiException(PlayerMessages.InvalidUserKey, HttpStatusCode.BadRequest), false },
            { new MhoForbiddenException("autre ville", PlayerMessages.SentTownMismatch), false },
            { new MhoConflictException("autre saison", PlayerMessages.TownOfOtherSeason), false },
            { new InvalidOperationException("base"), false }
        };

        [Theory]
        [MemberData(nameof(Failures))]
        public void IsMyHordesUnavailable_SeulementSiMyHordesNeRepondPas(Exception failure, bool expected)
        {
            PageCellReading.IsMyHordesUnavailable(failure).Should().Be(expected);
        }
    }
}
