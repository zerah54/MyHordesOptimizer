using System.Collections.Generic;
using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.MappingProfiles.Items;
using MyHordesOptimizerApi.Repository.Impl;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Referentiels
{
    /// <summary>Ordre des objets dans les inventaires du jeu, sur le référentiel réel.</summary>
    public class ItemInventoryOrderResolverTests
    {
        [Fact]
        public void RangDecroissantPuisOrdreDeCreation_ObjetInconnuEnDernier()
        {
            var catalog = RealItemCatalog.Build();
            catalog.Add(new ItemWithoutRecipeDto { Uid = "inconnu_#00" });
            var order = new MyHordesCodeRepository().GetInventoryOrder();

            ItemInventoryOrderResolver.Populate(catalog, order);

            int Rank(string uid) => catalog.Single(item => item.Uid == uid).InventoryOrder;
            Rank("basic_suit_#00").Should().Be(0);
            Rank("bag_#00").Should().BeLessThan(Rank("pocket_belt_#00"));
            Rank("pocket_belt_#00").Should().BeLessThan(Rank("wood2_#00"));
            Rank("inconnu_#00").Should().Be(order.Count);
        }
    }
}
