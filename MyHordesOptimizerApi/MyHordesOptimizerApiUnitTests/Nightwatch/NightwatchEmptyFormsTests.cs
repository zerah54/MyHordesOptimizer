using FluentAssertions;
using MyHordesOptimizerApi.Data.Nightwatch;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using System.Collections.Generic;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Nightwatch
{
    public class NightwatchEmptyFormsTests
    {
        private static ItemWithoutRecipeDto Item(string uid) => new() { Uid = uid };

        private static ItemRecipeDto Reload(string empty, params string[] results)
        {
            var recipe = new ItemRecipeDto { Components = new() { new() { Item = Item(empty), Count = 1 }, new() { Item = Item("battery_#00"), Count = 1 } } };
            recipe.Result = new();
            foreach (var uid in results) recipe.Result.Add(new ItemResultDto { Item = Item(uid), Probability = 1 });
            return recipe;
        }

        [Fact]
        public void InvertReloadRecipes_MapsEachObtainedUidToItsEmptyForms()
        {
            var recipes = new Dictionary<string, List<ItemRecipeDto>>
            {
                ["lpoint_empty_#00"] = new() { Reload("lpoint_empty_#00", "lpoint1_#00", "lpoint2_#00") },
                ["big_pgun_empty_#00"] = new() { Reload("big_pgun_empty_#00", "big_pgun_#00") },
                ["other_empty_#00"] = new() { Reload("other_empty_#00", "lpoint1_#00") },
            };

            var inverted = NightwatchReferentialMapper.InvertReloadRecipes(recipes);

            inverted["lpoint1_#00"].Should().BeEquivalentTo(new[] { "lpoint_empty_#00", "other_empty_#00" });
            inverted["lpoint2_#00"].Should().BeEquivalentTo(new[] { "lpoint_empty_#00" });
            inverted["big_pgun_#00"].Should().BeEquivalentTo(new[] { "big_pgun_empty_#00" });
        }

        private static NightwatchReferentialCodeModel Code() => new()
        {
            Items = new()
            {
                ["big_pgun_#00"] = new() { Usage = "recharge" },
                ["shield_#00"] = new() { Usage = "permanent" },
            }
        };

        [Fact]
        public void Map_ConvertsEmptyUidsToSortedDistinctIdItems_IgnoringUnknownUids()
        {
            var ids = new Dictionary<string, int> { ["big_pgun_#00"] = 10, ["e2_#00"] = 30, ["e1_#00"] = 20 };
            var empties = new Dictionary<string, IReadOnlyCollection<string>>
            {
                ["big_pgun_#00"] = new[] { "e2_#00", "e1_#00", "e1_#00", "unknown_#00" },
            };

            var dto = NightwatchReferentialMapper.Map(Code(), ids, empties);

            dto.Items[10].EmptyIdItems.Should().Equal(20, 30);
        }

        [Fact]
        public void Map_NonRechargeItem_KeepsEmptyList()
        {
            var ids = new Dictionary<string, int> { ["shield_#00"] = 5, ["e1_#00"] = 20 };
            var empties = new Dictionary<string, IReadOnlyCollection<string>> { ["shield_#00"] = new[] { "e1_#00" } };

            var dto = NightwatchReferentialMapper.Map(Code(), ids, empties);

            dto.Items[5].EmptyIdItems.Should().BeEmpty();
        }

        [Fact]
        public void Map_WithoutEmptyForms_GivesEmptyLists()
        {
            var dto = NightwatchReferentialMapper.Map(Code(), new Dictionary<string, int> { ["big_pgun_#00"] = 10 });

            dto.Items[10].EmptyIdItems.Should().BeEmpty();
        }
    }
}
