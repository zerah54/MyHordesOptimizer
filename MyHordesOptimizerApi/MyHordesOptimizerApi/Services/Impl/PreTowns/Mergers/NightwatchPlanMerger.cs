using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Nightwatch;
using MyHordesOptimizerApi.Services.Interfaces;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.PreTowns.Mergers
{
    /// <summary>Copie les scénarios de veille (retenu seulement si la cible n'en a pas) avec leurs propositions ; les propositions sans scénario vont dans un scénario « Veilles ». Une copie n'est effective que si la cible n'a pas déjà d'effective ce jour-là.</summary>
    public class NightwatchPlanMerger : IPreTownMerger
    {
        private const string LegacyScenarioName = "Veilles";

        public string TableName => "TownNightwatchPlan";

        public async Task<MergeReport> MergeAsync(MhoContext db, int fromIdTown, int toIdTown)
        {
            var sourceScenarios = await db.TownNightwatchSimulations.AsNoTracking().Where(s => s.IdTown == fromIdTown).OrderBy(s => s.IdTownNightwatchSimulation).ToListAsync();
            var sourcePlans = await db.TownNightwatchPlans.AsNoTracking().Where(p => p.IdTown == fromIdTown).OrderBy(p => p.Day).ThenBy(p => p.IdTownNightwatchPlan).ToListAsync();
            var targetHasRetained = await db.TownNightwatchSimulations.AnyAsync(s => s.IdTown == toIdTown && s.IsRetained);
            var effectiveDays = (await db.TownNightwatchPlans.Where(p => p.IdTown == toIdTown && p.IsEffective).Select(p => p.Day).ToListAsync()).ToHashSet();

            var scenarioCopies = new Dictionary<int, TownNightwatchSimulation>();
            // Un scénario vide n'est pas copié : aucune clé ne le désignerait pour la suppression.
            var usedScenarioIds = sourcePlans.Where(p => p.IdTownNightwatchSimulation.HasValue).Select(p => p.IdTownNightwatchSimulation!.Value).ToHashSet();
            foreach (var source in sourceScenarios.Where(s => usedScenarioIds.Contains(s.IdTownNightwatchSimulation)))
            {
                var retained = source.IsRetained && !targetHasRetained;
                targetHasRetained |= retained;
                var scenarioCopy = new TownNightwatchSimulation { IdTown = toIdTown, Name = source.Name, LastDay = source.LastDay, Stock = source.Stock, IdAuthor = source.IdAuthor, Version = 0, IsRetained = retained };
                scenarioCopies[source.IdTownNightwatchSimulation] = scenarioCopy;
                db.TownNightwatchSimulations.Add(scenarioCopy);
            }

            var legacyPlans = sourcePlans.Where(p => !p.IdTownNightwatchSimulation.HasValue || !scenarioCopies.ContainsKey(p.IdTownNightwatchSimulation.Value)).ToList();
            TownNightwatchSimulation? legacyScenario = null;
            if (legacyPlans.Count > 0)
            {
                legacyScenario = new TownNightwatchSimulation { IdTown = toIdTown, Name = LegacyScenarioName, LastDay = legacyPlans.Max(p => p.Day), Stock = "{}", IdAuthor = legacyPlans[0].IdAuthor, Version = 0, IsRetained = !targetHasRetained && legacyPlans.Any(p => p.IsEffective) };
                db.TownNightwatchSimulations.Add(legacyScenario);
            }
            await db.SaveChangesAsync();

            // Un seul plan par jour et par scénario est copié : le retenu (l'effectif, sinon le plus ancien, pour « Veilles »), à défaut le plus ancien.
            var legacyKept = legacyPlans.GroupBy(p => p.Day).Select(g => (g.FirstOrDefault(p => p.IsEffective) ?? g.First()).IdTownNightwatchPlan).ToHashSet();
            var scenarioKept = sourcePlans.Except(legacyPlans).GroupBy(p => (p.IdTownNightwatchSimulation, p.Day)).Select(g => (g.FirstOrDefault(p => p.IsRetainedInSimulation) ?? g.First()).IdTownNightwatchPlan).ToHashSet();
            var copies = new List<TownNightwatchPlan>();
            foreach (var source in sourcePlans)
            {
                var isLegacy = legacyScenario is not null && legacyPlans.Contains(source);
                if (!(isLegacy ? legacyKept : scenarioKept).Contains(source.IdTownNightwatchPlan))
                {
                    continue;
                }
                var scenario = isLegacy ? legacyScenario! : scenarioCopies[source.IdTownNightwatchSimulation!.Value];
                var copy = new TownNightwatchPlan
                {
                    IdTown = toIdTown,
                    Day = source.Day,
                    Name = source.Name,
                    Content = PreTownMergers.ContentFor(source.Content, toIdTown, "Watchers")!,
                    IdAuthor = source.IdAuthor,
                    IdTownNightwatchSimulation = scenario.IdTownNightwatchSimulation,
                    IsRetainedInSimulation = true,
                    IsEffective = scenario.IsRetained && effectiveDays.Add(source.Day)
                };
                copies.Add(copy);
                db.TownNightwatchPlans.Add(copy);
            }
            await db.SaveChangesAsync();
            await EnsureRetainedAsync(db, toIdTown);
            return new MergeReport(copies.Select(c => c.IdTownNightwatchPlan.ToString()).ToList(), 0);
        }

        public async Task<int> RemoveAsync(MhoContext db, int idTown, IReadOnlyList<string> rowKeys)
        {
            var ids = rowKeys.Select(k => int.TryParse(k, out var id) ? id : (int?)null).Where(id => id.HasValue).Select(id => id!.Value).ToList();
            var removed = await db.TownNightwatchPlans.Where(p => p.IdTown == idTown && ids.Contains(p.IdTownNightwatchPlan)).ExecuteDeleteAsync();
            await db.TownNightwatchSimulations.Where(s => s.IdTown == idTown && !db.TownNightwatchPlans.Any(p => p.IdTownNightwatchSimulation == s.IdTownNightwatchSimulation)).ExecuteDeleteAsync();
            await EnsureRetainedAsync(db, idTown);
            return removed;
        }

        /// <summary>Si la ville a des scénarios et aucun retenu, retient le plus ancien et recalcule les effectives.</summary>
        private static async Task EnsureRetainedAsync(MhoContext db, int idTown)
        {
            // Les suppressions en masse laissent des entités périmées dans le tracker.
            foreach (var entry in db.ChangeTracker.Entries().Where(e => e.State == EntityState.Unchanged && e.Entity is TownNightwatchPlan or TownNightwatchSimulation).ToList())
            {
                entry.State = EntityState.Detached;
            }
            var scenarios = await db.TownNightwatchSimulations.Where(s => s.IdTown == idTown).OrderBy(s => s.IdTownNightwatchSimulation).ToListAsync();
            if (scenarios.Count == 0 || scenarios.Any(s => s.IsRetained))
            {
                return;
            }
            scenarios[0].IsRetained = true;
            var day = await db.Towns.Where(t => t.IdTown == idTown).Select(t => t.Day).FirstOrDefaultAsync();
            await db.SaveChangesAsync();
            await NightwatchPlanService.ApplyEffectiveAsync(db, idTown, day, null);
            await db.SaveChangesAsync();
        }
    }
}
