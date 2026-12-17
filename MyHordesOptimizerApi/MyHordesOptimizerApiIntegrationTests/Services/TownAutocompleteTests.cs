using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.DiscordBot.Autocomplete;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    public class TownAutocompleteTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public TownAutocompleteTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private MhoContext NewDb() => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<MhoContext>();

        [Fact]
        public async Task Trouve_une_ville_par_debut_d_id_ou_par_morceau_de_nom()
        {
            int idTown = Random.Shared.Next(900_000_000, 999_999_999);
            string name = "autocomplete-" + Guid.NewGuid().ToString("N")[..8];
            MhoContext db = NewDb();
            int olderIdTown = idTown - 1;
            db.Towns.Add(new Town { IdTown = idTown, MapId = idTown, Name = name, Season = 17, Day = 4 });
            // Même id MyHordes, saison précédente : un seul choix, la ville la plus récente.
            db.Towns.Add(new Town { IdTown = olderIdTown, MapId = idTown, Name = name, Season = 16, Day = 9 });
            await db.SaveChangesAsync();
            try
            {
                List<TownSuggestion> byName = await TownAutocompleteHandler.FindTownsAsync(NewDb(), name[^8..]);
                List<TownSuggestion> byId = await TownAutocompleteHandler.FindTownsAsync(NewDb(), idTown.ToString());
                List<TownSuggestion> any = await TownAutocompleteHandler.FindTownsAsync(NewDb(), "");

                byName.Should().ContainSingle().Which.Should().Be(new TownSuggestion(idTown, name, 17, 4));
                byId.Should().Contain(new TownSuggestion(idTown, name, 17, 4));
                any.Should().HaveCountLessThanOrEqualTo(25).And.BeInDescendingOrder(town => town.MapId);
                any.Select(town => town.MapId).Should().OnlyHaveUniqueItems();
            }
            finally
            {
                MhoContext cleanup = NewDb();
                cleanup.Towns.Remove(await cleanup.Towns.FindAsync(idTown) ?? throw new InvalidOperationException());
                cleanup.Towns.Remove(await cleanup.Towns.FindAsync(olderIdTown) ?? throw new InvalidOperationException());
                await cleanup.SaveChangesAsync();
            }
        }
    }
}
