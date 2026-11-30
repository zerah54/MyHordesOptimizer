using MyHordesOptimizerApi.Data.Citizens;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.BuildingPlans
{
    /// <summary>Bornes du référentiel de maison : niveau d'habitation maximal et niveau maximal par clé d'amélioration (clés <c>HomeEnum</c> du site).</summary>
    public record HomeLimits(int MaxHomeLevel, IReadOnlyDictionary<string, int> MaxUpgradeLevels)
    {
        /// <summary>Niveau maximal d'une amélioration : le sien, sinon (clé absente du référentiel) le plus haut de toutes.</summary>
        public int MaxUpgradeLevel(string key)
            => MaxUpgradeLevels.TryGetValue(key, out var max) ? max : MaxUpgradeLevels.Values.DefaultIfEmpty(0).Max();

        /// <summary>Nom d'amélioration du référentiel vers la clé portée par les consignes.</summary>
        private static readonly IReadOnlyDictionary<string, string> KeyByName = new Dictionary<string, string>
        {
            ["alarm"] = "hasAlarm", ["chest"] = "chestLevel", ["curtain"] = "hasCurtain", ["defense"] = "renfortLevel", ["fence"] = "hasFence",
            ["kitchen"] = "kitchenLevel", ["lab"] = "laboLevel", ["lock"] = "hasLock", ["rest"] = "restLevel"
        };

        public static HomeLimits FromReferential(IReadOnlyList<HomeLevelCodeModel> levels, IEnumerable<HomeUpgradeCodeModel> upgrades)
            => new(levels.Count - 1, upgrades
                .Where(upgrade => KeyByName.ContainsKey(upgrade.Name) && upgrade.Levels.Count > 0)
                .ToDictionary(upgrade => KeyByName[upgrade.Name], upgrade => upgrade.Levels.Keys.Max(int.Parse)));
    }
}
