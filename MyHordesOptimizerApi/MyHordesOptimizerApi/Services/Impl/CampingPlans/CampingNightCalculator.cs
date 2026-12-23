using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Repository.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Maps;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>
    /// Calcul d'une nuit de camping massif, sans accès à la base : reporte l'aménagement des cases et les campings des nuits
    /// précédentes, puis demande à <see cref="ICampingService"/> les chances de chaque lieu.
    /// </summary>
    public class CampingNightCalculator
    {
        private const string ScoutJobUid = "vest";
        private const string SurvivalistJobUid = "book";
        /// <summary>Nom de l'ermite attendu par <see cref="ICampingService"/>.</summary>
        private const string SurvivalistCampingJob = "survivalist";

        private readonly ICampingService _campingService;
        private readonly int _improveValue;
        private readonly int _defenseObjectValue;

        public CampingNightCalculator(ICampingService campingService, IMyHordesCodeRepository codeRepository)
        {
            _campingService = campingService;
            var bonus = codeRepository.GetCampingBonus();
            _improveValue = bonus.Improve;
            _defenseObjectValue = bonus.ObjectImprove;
        }

        /// <param name="plansByDay">Plans de la ville par jour, dont celui de <paramref name="day"/>.</param>
        public CampingNightDto Calculate(int day, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay, CampingTownState town)
        {
            var plan = plansByDay[day];
            var night = new CampingNightDto
            {
                Day = day,
                Phare = plan.Phare ?? town.Phare,
                Devastated = town.Devastated ?? plan.Devastated ?? false,
                IsTownDevastated = town.Devastated == true
            };
            var plannedNights = CountPlannedNights(day, plansByDay);
            night.Spots = plan.Spots.Select(spot => CalculateSpot(day, plan, spot, plansByDay, plannedNights, town, night)).ToList();

            var campers = night.Spots.SelectMany(spot => spot.Campers).Where(camper => camper.Odds is not null).ToList();
            night.CampersCount = campers.Count;
            night.CampersBelowCap = campers.Count(camper => camper.Odds!.BoundedProbability < camper.Odds.MaxProbability);
            night.ExpectedSurvivors = night.Spots.Sum(spot => spot.ExpectedSurvivors);
            night.CampItems.Planned = campers.Sum(camper => camper.Objects);
            night.DefenseObjects.Planned = plan.Spots.Sum(spot => spot.DefenseObjects);
            var living = campers.Select(camper => camper.UserId).ToHashSet();
            night.ActionPoints = plan.Spots.Sum(spot => spot.Improvements + spot.DefenseObjects + spot.Campers.Count(camper => camper.Tomb && living.Contains(camper.UserId)));
            return night;
        }

        private CampingSpotNightDto CalculateSpot(int day, CampingPlanContentDto plan, CampingSpotDto spot, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay,
            IReadOnlyDictionary<int, int> plannedNights, CampingTownState town, CampingNightDto night)
        {
            var cell = town.Cells.GetValueOrDefault((spot.X, spot.Y));
            var improvement = GetImprovement(day, spot, plansByDay, cell, town.Day);
            var building = cell?.Building;
            var campers = spot.Campers.Select(camper => ToCamperNight(day, camper, plannedNights, town)).ToList();
            var result = new CampingSpotNightDto
            {
                SpotId = spot.Id,
                Distance = cell?.Distance ?? 0,
                Zombies = spot.Zombies ?? cell?.Zombies ?? 0,
                Capacity = building is null ? 0 : _campingService.GetBuildingCampingCapacity(building.Capacity, building.BuryCount),
                PreviousImprovement = improvement.Previous,
                PreviousImprovementSource = improvement.Source,
                Improvement = improvement.Level,
                NextImprovement = CampImprovement.Decay(improvement.Level, 1),
                RefusedImprovements = improvement.Refused,
                Campers = campers
            };

            var living = campers.Where(camper => !camper.IsDead).ToList();
            if (living.Count == 0)
            {
                return result;
            }

            var tombs = spot.Campers.Where(camper => camper.Tomb).Select(camper => camper.UserId).ToHashSet();
            var group = _campingService.CalculateGroup(new CampingGroupParametersDto
            {
                TownType = town.TownType,
                Distance = result.Distance,
                Zombies = result.Zombies,
                Night = plan.Night,
                Devastated = night.Devastated,
                Phare = night.Phare,
                ImprovementLevel = improvement.Level,
                RuinBonus = building is { BuryCount: 0 } ? building.Bonus : null,
                RuinCapacity = building?.Capacity ?? -1,
                RuinBuryCount = building?.BuryCount ?? 0,
                Campers = living.Select(camper => new CampingGroupCamperDto
                {
                    Job = JobUidOf(camper.UserId, town) == SurvivalistJobUid ? SurvivalistCampingJob : JobUidOf(camper.UserId, town),
                    Campings = camper.Campings,
                    Objects = camper.Objects,
                    Vest = camper.Vest,
                    Tomb = tombs.Contains(camper.UserId),
                    // Niveau inconnu : sans Campeur pro ni plafond relevé, les deux cases restent fausses.
                    RecluseLevel = camper.RecluseLevel
                }).ToList()
            });
            for (var rank = 0; rank < living.Count; rank++)
            {
                living[rank].Odds = group.Odds[rank];
            }
            result.Hints = GetHints(spot, improvement.DefenseObjectsLast, living, tombs);
            result.ExpectedSurvivors = group.ExpectedSurvivors;
            result.BestExpectedSurvivors = group.BestExpectedSurvivors;
            if (group.BestExpectedSurvivors > group.ExpectedSurvivors + 1e-9)
            {
                // Les morts gardent une place, après les vivants : l'ordre proposé couvre toujours tout le lieu.
                result.BestOrder = group.BestOrder.Select(index => living[index].UserId)
                    .Concat(campers.Where(camper => camper.IsDead).Select(camper => camper.UserId)).ToList();
            }
            return result;
        }

        private static List<CampingHint> GetHints(CampingSpotDto spot, bool defenseObjectsLast, List<CampingCamperNightDto> living, HashSet<int> tombs)
        {
            var hints = new List<CampingHint>();
            if (spot.DefenseObjects > 0 && spot.Improvements > 0)
            {
                hints.Add(defenseObjectsLast ? CampingHint.DefenseObjectsLast : CampingHint.DefenseObjectsFirst);
            }
            var last = living[^1];
            var hasTomb = tombs.Contains(last.UserId);
            if (living.Count > 1 && (hasTomb || last.Objects > 0)
                && living.SkipLast(1).All(camper => !tombs.Contains(camper.UserId) && camper.Objects == 0)
                && living.Select(camper => (OwnPoints(camper.Odds!), camper.Odds!.MaxProbability)).Distinct().Count() == 1)
            {
                hints.Add(!hasTomb ? CampingHint.LastTakesObjects : last.Objects == 0 ? CampingHint.LastTakesTomb : CampingHint.LastTakesTombAndObjects);
            }
            return hints;
        }

        /// <summary>Chance brute d'un campeur, sans ce qui tient à son rang ni à son équipement.</summary>
        private static int OwnPoints(CampingOddsDto odds)
        {
            return odds.Probability - odds.Details["campers"] - odds.Details["zoneBuilding"] - odds.Details["tomb"] - odds.Details["campItems"];
        }

        private static CampingCamperNightDto ToCamperNight(int day, CampingSpotCamperDto camper, IReadOnlyDictionary<int, int> plannedNights, CampingTownState town)
        {
            var citizen = town.Citizens.GetValueOrDefault(camper.UserId);
            var nights = plannedNights.GetValueOrDefault(camper.UserId);
            return new CampingCamperNightDto
            {
                UserId = camper.UserId,
                // Une nuit passée garde ses campeurs, même morts depuis.
                IsDead = citizen is { IsDead: true } && day >= town.Day,
                PlannedNights = nights,
                Campings = (citizen?.CampingCount ?? 0) + nights,
                Objects = camper.Objects ?? citizen?.CampItems ?? 0,
                Vest = citizen?.JobUid == ScoutJobUid && (camper.Vest ?? citizen.Vest),
                RecluseLevel = citizen?.RecluseLevel
            };
        }

        private static string? JobUidOf(int userId, CampingTownState town)
        {
            return town.Citizens.GetValueOrDefault(userId)?.JobUid;
        }

        /// <summary>userId → nombre de nuits du plan antérieures à <paramref name="day"/>.</summary>
        private static Dictionary<int, int> CountPlannedNights(int day, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay)
        {
            return plansByDay.Where(plan => plan.Key < day)
                .SelectMany(plan => plan.Value.Spots.SelectMany(spot => spot.Campers).Select(camper => camper.UserId).Distinct())
                .GroupBy(userId => userId)
                .ToDictionary(group => group.Key, group => group.Count());
        }

        private readonly record struct SpotImprovement(int Previous, CampingImprovementSource Source, int Level, int Refused, bool DefenseObjectsLast);

        /// <summary>
        /// Aménagement de la case du lieu au jour demandé : suit la case depuis la première nuit prévue ou la saisie de la carte.
        /// La saisie d'un jour terminé fait foi ; celle du jour en cours peut précéder des aménagements encore à faire, on garde
        /// alors le plus haut des deux.
        /// </summary>
        private SpotImprovement GetImprovement(int day, CampingSpotDto spot, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay, CampingCellState? cell, int townDay)
        {
            var knownDay = cell?.ImprovementLevel is not null ? cell.ImprovementDay : null;
            var knownLevel = cell?.ImprovementLevel ?? 0;
            var spotsByDay = new SortedDictionary<int, CampingSpotDto?>();
            foreach (var (planDay, content) in plansByDay)
            {
                if (planDay < day && content.Spots.Find(other => other.X == spot.X && other.Y == spot.Y) is { } earlier)
                {
                    spotsByDay[planDay] = earlier;
                }
            }
            if (knownDay is int entryDay && entryDay < day)
            {
                spotsByDay.TryAdd(entryDay, null);
            }
            spotsByDay[day] = spot;

            var level = 0;
            int? lastDay = null;
            var source = CampingImprovementSource.None;
            var result = default(SpotImprovement);
            foreach (var (current, planned) in spotsByDay)
            {
                var isKnown = current == knownDay;
                int previous;
                if (planned?.PreviousImprovement is int manual)
                {
                    previous = manual;
                    source = CampingImprovementSource.Manual;
                }
                else if (lastDay is int last)
                {
                    previous = CampImprovement.Decay(level, current - last);
                }
                else
                {
                    previous = isKnown ? knownLevel : 0;
                    source = isKnown ? CampingImprovementSource.Cell : CampingImprovementSource.None;
                }

                var (after, refused, defenseObjectsLast) = CampImprovement.ApplyPlanned(previous, planned?.DefenseObjects ?? 0, planned?.Improvements ?? 0, _defenseObjectValue, _improveValue);
                if (isKnown)
                {
                    after = current < townDay ? knownLevel : Math.Max(after, knownLevel);
                }
                result = new SpotImprovement(previous, source, after, refused, defenseObjectsLast);
                level = after;
                lastDay = current;
                source = isKnown && current < townDay ? CampingImprovementSource.Cell : CampingImprovementSource.Plan;
            }
            return result;
        }
    }
}
