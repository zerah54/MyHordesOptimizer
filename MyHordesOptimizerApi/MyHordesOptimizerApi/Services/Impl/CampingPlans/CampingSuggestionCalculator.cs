using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Repository.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>
    /// Équipement proposé pour une nuit : améliorations, objets de défense, tombes et objets de camping. Ni les lieux, ni les
    /// campeurs, ni leur ordre ne changent.
    /// </summary>
    public class CampingSuggestionCalculator
    {
        private readonly CampingNightCalculator _nightCalculator;
        private readonly CampingEquipmentValues _values;

        public CampingSuggestionCalculator(CampingNightCalculator nightCalculator, IMyHordesCodeRepository codeRepository)
        {
            _nightCalculator = nightCalculator;
            var bonus = codeRepository.GetCampingBonus();
            _values = new CampingEquipmentValues(bonus.Improve, bonus.ObjectImprove, bonus.Tomb, bonus.CampItems);
        }

        /// <inheritdoc cref="CampingNightCalculator.Calculate"/>
        /// <returns>Lieux proposés et calcul de la nuit qui en résulte ; la version du plan reste à renseigner.</returns>
        public CampingSuggestionDto Suggest(int day, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay, CampingTownState town, CampingSuggestionRequestDto request)
        {
            var plan = plansByDay[day];
            var targetIds = plan.Spots.Where(spot => request.SpotId is int spotId ? spot.Id == spotId : !spot.IsDone).Select(spot => spot.Id).ToHashSet();

            // Sans équipement, la chance de chacun est ce que l'optimisation doit compléter
            var bare = CampingPlanEditor.Clone(plan);
            foreach (var spot in bare.Spots.Where(spot => targetIds.Contains(spot.Id)))
            {
                (spot.Improvements, spot.DefenseObjects) = (0, 0);
                spot.Campers.ForEach(camper => (camper.Tomb, camper.Objects) = (false, 0));
            }
            var bareNight = Calculate(day, plansByDay, bare, town);
            var targets = bareNight.Spots.Where(spot => targetIds.Contains(spot.SpotId) && spot.Campers.Any(camper => !camper.IsDead)).ToList();

            // Les limites valent pour toute la nuit : ce que prennent les autres lieux n'est plus disponible
            var limits = new CampingEquipmentLimits(
                Math.Max(0, request.DefenseObjects - bareNight.DefenseObjects.Planned),
                Math.Max(0, request.CampItems - bareNight.CampItems.Planned),
                request.CampItemsPerCamper,
                request.ActionPoints is int actionPoints ? Math.Max(0, actionPoints - bareNight.ActionPoints) : null);
            var choices = new CampingEquipmentOptimizer(_values, limits, request.Goal == CampingSuggestionGoal.NextNights)
                .Optimize(targets.Select(ToEquipmentSpot).ToList());

            var suggested = CampingPlanEditor.Clone(plan);
            var spareCampItems = limits.CampItems - choices.Sum(choice => choice.Campers.Sum(camper => camper.CampItems));
            foreach (var (target, choice) in targets.Zip(choices))
            {
                var spot = suggested.Spots.Single(candidate => candidate.Id == target.SpotId);
                (spot.Improvements, spot.DefenseObjects) = (choice.Improvements, choice.DefenseObjects);
                foreach (var (living, equipment) in target.Campers.Where(camper => !camper.IsDead).Zip(choice.Campers))
                {
                    var camper = spot.Campers.Single(candidate => candidate.UserId == living.UserId);
                    camper.Tomb = equipment.Tomb;
                    // Ce qu'il porte en trop lui reste, sauf si un autre en a besoin
                    var excess = (camper.Objects ?? town.Citizens.GetValueOrDefault(camper.UserId)?.CampItems ?? 0) - equipment.CampItems;
                    if (excess >= 0 && excess <= spareCampItems)
                    {
                        spareCampItems -= excess;
                    }
                    else
                    {
                        camper.Objects = equipment.CampItems;
                    }
                }
            }
            return new CampingSuggestionDto
            {
                Spots = suggested.Spots.Where(spot => targets.Exists(target => target.SpotId == spot.Id)).Select(ToEquipmentDto).ToList(),
                Night = Calculate(day, plansByDay, suggested, town)
            };
        }

        private CampingNightDto Calculate(int day, IReadOnlyDictionary<int, CampingPlanContentDto> plansByDay, CampingPlanContentDto plan, CampingTownState town)
        {
            return _nightCalculator.Calculate(day, new Dictionary<int, CampingPlanContentDto>(plansByDay) { [day] = plan }, town);
        }

        private static CampingEquipmentSpot ToEquipmentSpot(CampingSpotNightDto spot)
        {
            return new CampingEquipmentSpot(spot.PreviousImprovement, spot.Improvement, spot.Campers.Where(camper => camper.Odds is not null)
                .Select(camper => new CampingEquipmentCamper(camper.Odds!.Probability - spot.Improvement, camper.Odds.MaxProbability)).ToList());
        }

        private static CampingSpotEquipmentDto ToEquipmentDto(CampingSpotDto spot) => new()
        {
            SpotId = spot.Id,
            Improvements = spot.Improvements,
            DefenseObjects = spot.DefenseObjects,
            Campers = spot.Campers.Select(camper => new CampingCamperEquipmentDto { UserId = camper.UserId, Tomb = camper.Tomb, Objects = camper.Objects }).ToList()
        };
    }
}
