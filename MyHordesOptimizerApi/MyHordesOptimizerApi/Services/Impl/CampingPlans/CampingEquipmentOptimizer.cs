using MyHordesOptimizerApi.Services.Impl.Maps;
using System;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>Points de chance apportés par une amélioration simple, un objet de défense, une tombe et un objet de camping.</summary>
    public sealed record CampingEquipmentValues(int Improvement, int DefenseObject, int Tomb, int CampItem);

    /// <param name="Points">Chance brute du campeur à son rang, sans aménagement, tombe ni objet de camping.</param>
    /// <param name="Cap">Plafond de sa chance.</param>
    public sealed record CampingEquipmentCamper(int Points, int Cap);

    /// <param name="StartLevel">Aménagement au début du jour, auquel s'ajoute ce qui est proposé.</param>
    /// <param name="ReachedLevel">Aménagement déjà atteint dans la journée, au moins <paramref name="StartLevel"/>.</param>
    /// <param name="Campers">Campeurs vivants, dans l'ordre où ils se cachent.</param>
    public sealed record CampingEquipmentSpot(int StartLevel, int ReachedLevel, IReadOnlyList<CampingEquipmentCamper> Campers);

    /// <param name="ActionPoints">PA à ne pas dépasser ; null = sans limite.</param>
    public sealed record CampingEquipmentLimits(int DefenseObjects, int CampItems, int CampItemsPerCamper, int? ActionPoints);

    /// <param name="Campers">Tombe et objets de camping de chacun, dans l'ordre des campeurs du lieu.</param>
    public sealed record CampingEquipmentChoice(int Improvements, int DefenseObjects, IReadOnlyList<(bool Tomb, int CampItems)> Campers);

    /// <summary>
    /// Répartit améliorations, objets de défense, tombes et objets de camping entre les lieux d'une nuit. Dans l'ordre : le plus de
    /// survivants attendus, l'aménagement de <see cref="TargetLevel"/> s'il est demandé, le moins de PA, le moins d'objets de
    /// défense (consommés), le moins d'objets de camping. Exact sans limite de PA ; avec une limite, à très peu près.
    /// </summary>
    public sealed class CampingEquipmentOptimizer
    {
        /// <summary>10,8 améliorations : il en reste 7,8 le lendemain, que trois améliorations simples ramènent à 10,8.</summary>
        public const int TargetLevel = 54;

        /// <summary>Équipement possible d'un lieu ; <c>Gain</c> réunit survivants et aménagement visé, <c>Score</c> y retranche les coûts.</summary>
        private readonly record struct Option(int ActionPoints, int DefenseObjects, int CampItems, int Improvements, long Gain, long Score);

        /// <summary>Un équipement par lieu.</summary>
        private sealed record Solution(Option[] Options)
        {
            public int ActionPoints { get; } = Options.Sum(option => option.ActionPoints);
            public long Score { get; } = Options.Sum(option => option.Score);
        }

        private readonly CampingEquipmentValues _values;
        private readonly CampingEquipmentLimits _limits;
        private readonly bool _raiseToTarget;

        /// <param name="raiseToTarget">Monter aussi chaque case à <see cref="TargetLevel"/>, pour les nuits suivantes.</param>
        public CampingEquipmentOptimizer(CampingEquipmentValues values, CampingEquipmentLimits limits, bool raiseToTarget)
        {
            _values = values;
            _limits = limits;
            _raiseToTarget = raiseToTarget;
        }

        public IReadOnlyList<CampingEquipmentChoice> Optimize(IReadOnlyList<CampingEquipmentSpot> spots)
        {
            var options = WithScores(spots.Select(spot => GetOptions(spot, gainPerPercent: (TargetLevel * spots.Count) + 1)).ToList());
            var solution = Solve(options);
            return spots.Select((spot, index) => ToChoice(spot, solution.Options[index])).ToList();
        }

        /// <summary>Équipements utiles d'un lieu : chacun fait mieux que tous ceux qui ne coûtent pas plus que lui, quel que soit le coût.</summary>
        private List<Option> GetOptions(CampingEquipmentSpot spot, long gainPerPercent)
        {
            var maxCampItems = Math.Min(_limits.CampItems, spot.Campers.Sum(camper => UsefulCampItems(camper, spot.ReachedLevel)));
            var candidates = new Dictionary<(int DefenseObjects, int ActionPoints, int CampItems), Option>();
            for (var defenseObjects = 0; defenseObjects <= _limits.DefenseObjects && IsAccepted(spot, defenseObjects, 0); defenseObjects++)
            {
                for (var improvements = 0; IsAccepted(spot, defenseObjects, improvements); improvements++)
                {
                    var level = LevelOf(spot, defenseObjects, improvements);
                    var chances = Distribute(spot, level, maxCampItems)[^1];
                    for (var tombs = 0; tombs <= spot.Campers.Count; tombs++)
                    {
                        for (var campItems = 0; campItems <= maxCampItems; campItems++)
                        {
                            var gain = (chances[tombs, campItems] * gainPerPercent) + (_raiseToTarget ? Math.Min(level, TargetLevel) : 0);
                            var option = new Option(defenseObjects + improvements + tombs, defenseObjects, campItems, improvements, gain, 0);
                            var key = (defenseObjects, option.ActionPoints, campItems);
                            if (!candidates.TryGetValue(key, out var known) || known.Gain < gain)
                            {
                                candidates[key] = option;
                            }
                        }
                    }
                }
            }

            var useful = new List<Option>();
            var bestGains = new long[candidates.Keys.Max(key => key.DefenseObjects) + 1, candidates.Keys.Max(key => key.ActionPoints) + 1, maxCampItems + 1];
            for (var defenseObjects = 0; defenseObjects < bestGains.GetLength(0); defenseObjects++)
            {
                for (var actionPoints = 0; actionPoints < bestGains.GetLength(1); actionPoints++)
                {
                    for (var campItems = 0; campItems <= maxCampItems; campItems++)
                    {
                        var best = -1L;
                        best = defenseObjects > 0 ? Math.Max(best, bestGains[defenseObjects - 1, actionPoints, campItems]) : best;
                        best = actionPoints > 0 ? Math.Max(best, bestGains[defenseObjects, actionPoints - 1, campItems]) : best;
                        best = campItems > 0 ? Math.Max(best, bestGains[defenseObjects, actionPoints, campItems - 1]) : best;
                        if (candidates.TryGetValue((defenseObjects, actionPoints, campItems), out var option) && option.Gain > best)
                        {
                            useful.Add(option);
                            best = option.Gain;
                        }
                        bestGains[defenseObjects, actionPoints, campItems] = best;
                    }
                }
            }
            return useful;
        }

        /// <summary>Un seul nombre par équipement : chaque critère y pèse plus que tous les suivants réunis, sur toute la nuit.</summary>
        private static List<Option[]> WithScores(List<List<Option>> options)
        {
            var defenseObjectCost = 1L + options.Sum(spot => spot.Max(option => option.CampItems));
            var actionPointCost = defenseObjectCost * (1 + options.Sum(spot => spot.Max(option => option.DefenseObjects)));
            var gainValue = actionPointCost * (1 + options.Sum(spot => spot.Max(option => option.ActionPoints)));
            return options.Select(spot => spot.Select(option => option with
            {
                Score = (option.Gain * gainValue) - (option.ActionPoints * actionPointCost) - (option.DefenseObjects * defenseObjectCost) - option.CampItems
            }).ToArray()).ToList();
        }

        /// <summary>
        /// Limite de PA : on cherche le prix du PA à partir duquel la meilleure répartition la respecte (relaxation lagrangienne),
        /// puis les PA restants vont aux lieux qui en profitent.
        /// </summary>
        private Solution Solve(List<Option[]> options)
        {
            var over = SolveAtPrice(options, 0);
            if (_limits.ActionPoints is not int maxActionPoints || over.ActionPoints <= maxActionPoints)
            {
                return over;
            }

            var within = SolveAtPrice(options, 1 + options.Sum(spot => spot.Max(option => option.Score) - spot.Min(option => option.Score)));
            while (true)
            {
                var middle = SolveAtPrice(options, (over.Score - within.Score) / (over.ActionPoints - within.ActionPoints));
                if (middle.ActionPoints >= over.ActionPoints || middle.ActionPoints <= within.ActionPoints)
                {
                    return SpendRemaining(options, within, maxActionPoints);
                }
                if (middle.ActionPoints <= maxActionPoints)
                {
                    within = middle;
                }
                else
                {
                    over = middle;
                }
            }
        }

        /// <summary>
        /// Meilleure répartition quand chaque PA coûte <paramref name="actionPointPrice"/> de plus : le meilleur équipement de chaque lieu
        /// si les objets suffisent, sinon programmation dynamique, lieu après lieu, sur les objets restants.
        /// </summary>
        private Solution SolveAtPrice(List<Option[]> options, long actionPointPrice)
        {
            long ScoreAtPrice(Option option) => option.Score - (option.ActionPoints * actionPointPrice);

            var preferred = new Solution(options.Select(spot => spot.MaxBy(ScoreAtPrice)).ToArray());
            if (preferred.Options.Sum(option => option.DefenseObjects) <= _limits.DefenseObjects && preferred.Options.Sum(option => option.CampItems) <= _limits.CampItems)
            {
                return preferred;
            }

            var maxDefenseObjects = Math.Min(_limits.DefenseObjects, options.Sum(spot => spot.Max(option => option.DefenseObjects)));
            var maxCampItems = Math.Min(_limits.CampItems, options.Sum(spot => spot.Max(option => option.CampItems)));
            var width = maxCampItems + 1;
            var totals = new long[(maxDefenseObjects + 1) * width];
            var choices = new Option[options.Count][];
            for (var index = 0; index < options.Count; index++)
            {
                // À objets égaux, un seul équipement peut servir
                var candidates = options[index].GroupBy(option => (option.DefenseObjects, option.CampItems))
                    .Select(group => group.MaxBy(ScoreAtPrice)).ToArray();
                var nextTotals = new long[totals.Length];
                Array.Fill(nextTotals, long.MinValue);
                var choice = new Option[totals.Length];
                foreach (var option in candidates)
                {
                    var score = ScoreAtPrice(option);
                    for (var defenseObjects = option.DefenseObjects; defenseObjects <= maxDefenseObjects; defenseObjects++)
                    {
                        for (var campItems = option.CampItems; campItems <= maxCampItems; campItems++)
                        {
                            var state = (defenseObjects * width) + campItems;
                            var total = totals[state - (option.DefenseObjects * width) - option.CampItems] + score;
                            if (total > nextTotals[state])
                            {
                                nextTotals[state] = total;
                                choice[state] = option;
                            }
                        }
                    }
                }
                totals = nextTotals;
                choices[index] = choice;
            }

            var chosen = new Option[options.Count];
            var remaining = totals.Length - 1;
            for (var index = options.Count - 1; index >= 0; index--)
            {
                chosen[index] = choices[index][remaining];
                remaining -= (chosen[index].DefenseObjects * width) + chosen[index].CampItems;
            }
            return new Solution(chosen);
        }

        /// <summary>Tant qu'il reste de quoi mieux équiper un lieu, le fait pour celui qui y gagne le plus.</summary>
        private Solution SpendRemaining(List<Option[]> options, Solution solution, int maxActionPoints)
        {
            var chosen = solution.Options.ToArray();
            while (true)
            {
                var actionPoints = maxActionPoints - chosen.Sum(option => option.ActionPoints);
                var defenseObjects = _limits.DefenseObjects - chosen.Sum(option => option.DefenseObjects);
                var campItems = _limits.CampItems - chosen.Sum(option => option.CampItems);
                var (index, best) = chosen.Select((current, index) => (Index: index, Best: options[index]
                        .Where(option => option.ActionPoints <= actionPoints + current.ActionPoints && option.DefenseObjects <= defenseObjects + current.DefenseObjects
                            && option.CampItems <= campItems + current.CampItems)
                        .MaxBy(option => option.Score)))
                    .MaxBy(replacement => replacement.Best.Score - chosen[replacement.Index].Score);
                if (best.Score <= chosen[index].Score)
                {
                    return new Solution(chosen);
                }
                chosen[index] = best;
            }
        }

        private CampingEquipmentChoice ToChoice(CampingEquipmentSpot spot, Option option)
        {
            var level = LevelOf(spot, option.DefenseObjects, option.Improvements);
            var chances = Distribute(spot, level, option.CampItems);
            var tombs = option.ActionPoints - option.DefenseObjects - option.Improvements;
            var campItems = option.CampItems;
            var campers = new (bool Tomb, int CampItems)[spot.Campers.Count];
            for (var index = campers.Length - 1; index >= 0; index--)
            {
                // À chances égales, le dernier caché s'équipe : c'est la consigne la plus simple à donner.
                var best = CamperChoices(spot.Campers[index], level, tombs, campItems)
                    .Last(choice => chances[index][tombs - choice.Tombs, campItems - choice.CampItems] + choice.Chance == chances[index + 1][tombs, campItems]);
                campers[index] = (best.Tombs > 0, best.CampItems);
                tombs -= best.Tombs;
                campItems -= best.CampItems;
            }
            return new CampingEquipmentChoice(option.Improvements, option.DefenseObjects, campers);
        }

        /// <summary>
        /// [n][tombes, objets] : meilleure somme des chances des n premiers campeurs avec au plus ce nombre de tombes et d'objets.
        /// </summary>
        private int[][,] Distribute(CampingEquipmentSpot spot, int level, int maxCampItems)
        {
            var chances = new int[spot.Campers.Count + 1][,];
            chances[0] = new int[spot.Campers.Count + 1, maxCampItems + 1];
            for (var index = 0; index < spot.Campers.Count; index++)
            {
                var next = new int[spot.Campers.Count + 1, maxCampItems + 1];
                foreach (var choice in CamperChoices(spot.Campers[index], level, 1, maxCampItems))
                {
                    for (var tombs = choice.Tombs; tombs <= spot.Campers.Count; tombs++)
                    {
                        for (var campItems = choice.CampItems; campItems <= maxCampItems; campItems++)
                        {
                            next[tombs, campItems] = Math.Max(next[tombs, campItems], chances[index][tombs - choice.Tombs, campItems - choice.CampItems] + choice.Chance);
                        }
                    }
                }
                chances[index + 1] = next;
            }
            return chances;
        }

        /// <summary>Chance d'un campeur selon sa tombe et ses objets, du moins équipé au plus équipé.</summary>
        private IEnumerable<(int Tombs, int CampItems, int Chance)> CamperChoices(CampingEquipmentCamper camper, int level, int maxTombs, int maxCampItems)
        {
            var usefulCampItems = Math.Min(maxCampItems, UsefulCampItems(camper, level));
            for (var tombs = 0; tombs <= Math.Min(1, maxTombs); tombs++)
            {
                for (var campItems = 0; campItems <= usefulCampItems; campItems++)
                {
                    yield return (tombs, campItems, Math.Clamp(camper.Points + level + (tombs * _values.Tomb) + (campItems * _values.CampItem), 0, camper.Cap));
                }
            }
        }

        /// <summary>Objets de camping au-delà desquels le campeur est à son plafond, dans la limite par campeur.</summary>
        private int UsefulCampItems(CampingEquipmentCamper camper, int level)
        {
            var missing = Math.Max(0, camper.Cap - camper.Points - level);
            return Math.Min(_limits.CampItemsPerCamper, (missing + _values.CampItem - 1) / _values.CampItem);
        }

        private int LevelOf(CampingEquipmentSpot spot, int defenseObjects, int improvements)
        {
            return Math.Max(spot.ReachedLevel, Apply(spot, defenseObjects, improvements).Level);
        }

        /// <summary>Le jeu accepte tous ces aménagements.</summary>
        private bool IsAccepted(CampingEquipmentSpot spot, int defenseObjects, int improvements)
        {
            return Apply(spot, defenseObjects, improvements).Refused == 0;
        }

        private (int Level, int Refused) Apply(CampingEquipmentSpot spot, int defenseObjects, int improvements)
        {
            return CampImprovement.ApplyPlanned(spot.StartLevel, defenseObjects, improvements, _values.DefenseObject, _values.Improvement);
        }
    }
}
