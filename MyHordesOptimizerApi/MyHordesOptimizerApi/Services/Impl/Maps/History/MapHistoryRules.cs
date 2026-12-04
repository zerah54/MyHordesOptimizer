using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Maps.History
{
    /// <summary>Référence d'une version enregistrée de la carte.</summary>
    public sealed record VersionRef(int Id, int Day);

    /// <summary>Règles pures de compactage et de visibilité de l'historique de la carte.</summary>
    public static class MapHistoryRules
    {
        /// <summary>Ids des versions des jours écoulés (&lt; day) qui ne sont pas la plus grande de leur jour.</summary>
        public static IReadOnlyList<int> VersionsToPurge(IReadOnlyCollection<VersionRef> existing, int day)
        {
            return existing
                .Where(v => v.Day < day)
                .GroupBy(v => v.Day)
                .SelectMany(g => g.OrderByDescending(v => v.Id).Skip(1))
                .Select(v => v.Id)
                .ToList();
        }

        /// <summary>Dernière version de chaque jour écoulé, toutes celles du jour max, triées par id croissant.</summary>
        public static IReadOnlyList<VersionRef> VisibleVersions(IReadOnlyCollection<VersionRef> existing)
        {
            if (existing.Count == 0)
            {
                return new List<VersionRef>();
            }
            var maxDay = existing.Max(v => v.Day);
            return existing
                .GroupBy(v => v.Day)
                .SelectMany(g => g.Key == maxDay ? g.ToList() : new List<VersionRef> { g.OrderByDescending(v => v.Id).First() })
                .OrderBy(v => v.Id)
                .ToList();
        }
    }
}
