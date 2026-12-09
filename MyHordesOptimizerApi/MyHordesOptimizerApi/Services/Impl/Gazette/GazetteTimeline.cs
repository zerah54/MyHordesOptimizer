using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Gazette;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Gazette
{
    /// <summary>Capture quotidienne d'une ville ; BuildingLevels : uid du bâtiment, niveau ; BuiltUids : construits hors temporaires, null si non enregistrés.</summary>
    public sealed record GazetteCaptureRow(int Day, int? Attack, int? Defense, int? WaterLost, IReadOnlyDictionary<string, int> BuildingLevels,
        IReadOnlyList<string>? BuiltUids = null);

    /// <summary>Citoyen mort, avec son jour de survie et sa cause.</summary>
    public sealed record GazetteDeathRow(int UserId, string Name, int SurvivalDay, int? CauseOfDeath, CauseOfDeathDto? Cause);

    /// <summary>Assemblage pur (sans BDD) de la gazette jour par jour.</summary>
    public static class GazetteTimeline
    {
        public const int NightlyAttackDtype = 6;
        public const int RadiationsDtype = 19;

        /// <summary>Jour de gazette d'une mort : survie + 1 si attaque ou radiations, sinon survie + 2.</summary>
        public static int GazetteDayOfDeath(int survivalDay, int? causeOfDeath)
            => causeOfDeath is NightlyAttackDtype or RadiationsDtype ? survivalDay + 1 : survivalDay + 2;

        /// <summary>Construit les jours 2..max(jour de ville, dernière capture, dernière mort prouvant la nuit), ordre croissant.</summary>
        public static List<TownGazetteDayDto> Build(int townDay, IReadOnlyList<GazetteCaptureRow> captures,
            IReadOnlyList<MapCellDigUpdate> regens, IReadOnlyList<GazetteDeathRow> deaths, bool townFinished)
        {
            // Une mort en journée ne prouve pas que la gazette suivante existe : elle attend que la ville y arrive.
            var deathsByDay = deaths
                .Where(d => townFinished || d.CauseOfDeath is NightlyAttackDtype or RadiationsDtype || GazetteDayOfDeath(d.SurvivalDay, d.CauseOfDeath) <= townDay)
                .ToLookup(d => GazetteDayOfDeath(d.SurvivalDay, d.CauseOfDeath));
            var capturesByDay = captures.OrderBy(c => c.Day).ToList();
            int maxDay = new[] { townDay, capturesByDay.LastOrDefault()?.Day ?? 0, deathsByDay.Select(g => g.Key).DefaultIfEmpty(0).Max() }.Max();

            var result = new List<TownGazetteDayDto>();
            for (int day = 2; day <= maxDay; day++)
            {
                var dto = new TownGazetteDayDto { Day = day };
                var capture = capturesByDay.FirstOrDefault(c => c.Day == day);
                if (capture is not null)
                {
                    dto.Captured = true;
                    dto.Attack = capture.Attack;
                    dto.Defense = capture.Defense;
                    dto.WaterLost = capture.WaterLost;
                    var previous = capturesByDay.LastOrDefault(c => c.Day < day);
                    if (previous is not null)
                    {
                        dto.Evolutions = capture.BuildingLevels
                            .Where(b => b.Value > previous.BuildingLevels.GetValueOrDefault(b.Key))
                            .OrderBy(b => b.Key, System.StringComparer.Ordinal)
                            .Select(b => new GazetteEvolutionDto { BuildingUid = b.Key, Level = b.Value })
                            .ToList();
                        if (capture.BuiltUids is not null && previous.BuiltUids is not null)
                        {
                            dto.Built = capture.BuiltUids.Except(previous.BuiltUids).OrderBy(uid => uid, System.StringComparer.Ordinal).ToList();
                            dto.Destroyed = previous.BuiltUids.Except(capture.BuiltUids).OrderBy(uid => uid, System.StringComparer.Ordinal).ToList();
                        }
                        if (previous.Day < day - 1)
                        {
                            dto.EvolutionsSinceDay = previous.Day;
                        }
                    }
                }

                var regen = regens.FirstOrDefault(r => r.Day == day);
                if (regen is not null)
                {
                    if (regen.DirectionRegen.HasValue && (DirectionEnum)regen.DirectionRegen.Value != DirectionEnum.All)
                    {
                        dto.RegenDirection = ((DirectionEnum)regen.DirectionRegen.Value).GetDescription();
                    }
                    dto.RegenLevel = regen.LevelRegen;
                    dto.RegenRate = regen.TauxRegen;
                }

                dto.Deaths = deathsByDay[day].OrderBy(d => d.Name, System.StringComparer.Ordinal)
                    .Select(d => new GazetteDeathDto { UserId = d.UserId, Name = d.Name, CauseOfDeath = d.Cause }).ToList();
                result.Add(dto);
            }
            return result;
        }
    }
}
