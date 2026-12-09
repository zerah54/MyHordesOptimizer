using System.Collections.Generic;
using System.Text.Json;

namespace MyHordesOptimizerApi.Services.Impl.Nightwatch
{
    /// <summary>Chantiers construits au soir d'un jour passé, d'après la gazette du lendemain.</summary>
    public sealed record NightwatchPastBuildings(IReadOnlyList<string> BuiltUids, int RoundPathLevel)
    {
        private const string RoundPathUid = "small_round_path_#00";

        /// <summary>Lit une gazette ; null si elle n'a pas enregistré la liste des chantiers (capture antérieure).</summary>
        public static NightwatchPastBuildings? FromGazette(string? builtBuildingUids, string buildingLevels)
        {
            if (builtBuildingUids is null)
            {
                return null;
            }
            var uids = JsonSerializer.Deserialize<List<string>>(builtBuildingUids) ?? new List<string>();
            var levels = JsonSerializer.Deserialize<Dictionary<string, int>>(buildingLevels) ?? new Dictionary<string, int>();
            return new NightwatchPastBuildings(uids, levels.GetValueOrDefault(RoundPathUid));
        }
    }
}
