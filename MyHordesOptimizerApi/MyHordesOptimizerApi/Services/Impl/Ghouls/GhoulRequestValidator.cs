using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using MyHordesOptimizerApi.Exceptions;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Ghouls
{
    /// <summary>Repas et protection d'une goule, tels qu'enregistrés.</summary>
    public static class GhoulMealKeys
    {
        public const string Cadaver = "cadaver";
        public const string HumanMeat = "hmeat";
        public const string BoneMeat = "bone_meat";
        public const string Devour = "devour";
        public const string Corpse = "corpse";
        /// <summary>Vaincre la mort : pas de mort de faim cette nuit-là.</summary>
        public const string Protection = "protection";

        /// <summary>Objets mangés : ils prennent le repas du jour, donc un seul par jour.</summary>
        public static readonly IReadOnlySet<string> DailyMeals = new HashSet<string> { Cadaver, HumanMeat, BoneMeat };

        public static readonly IReadOnlySet<string> All = new HashSet<string> { Cadaver, HumanMeat, BoneMeat, Devour, Corpse, Protection };
    }

    /// <summary>Contrôle des saisies du suivi des goules ; lève <see cref="MhoBadRequestException"/>.</summary>
    public static class GhoulRequestValidator
    {
        public const int MaxDay = 365;

        public static void ValidateDay(int day)
        {
            if (day is < 1 or > MaxDay)
            {
                throw new MhoBadRequestException($"Jour invalide : {day}");
            }
        }

        public static void ValidateSettings(GhoulSettingsDto settings)
        {
            if (settings.ChaosDay is int chaosDay)
            {
                ValidateDay(chaosDay);
            }
        }

        public static void ValidateGhoul(GhoulRequestDto request)
        {
            ValidateDay(request.StartDay);
            if (request.EndDay is int endDay)
            {
                ValidateDay(endDay);
                if (endDay < request.StartDay)
                {
                    throw new MhoBadRequestException(PlayerMessages.GhoulLastDayTooEarly);
                }
            }
        }

        /// <summary>Repas du jour, sans doublon.</summary>
        public static IReadOnlySet<string> ValidateMeals(IEnumerable<string> meals)
        {
            var keys = meals.ToHashSet();
            var unknown = keys.FirstOrDefault(key => !GhoulMealKeys.All.Contains(key));
            if (unknown is not null)
            {
                throw new MhoBadRequestException($"Repas inconnu : {unknown}");
            }
            if (keys.Count(GhoulMealKeys.DailyMeals.Contains) > 1)
            {
                throw new MhoBadRequestException(PlayerMessages.GhoulOneMealPerDay);
            }
            return keys;
        }
    }
}
