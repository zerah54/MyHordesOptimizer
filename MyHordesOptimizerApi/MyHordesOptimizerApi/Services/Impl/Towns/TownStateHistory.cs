using MyHordesOptimizerApi.Models;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Towns
{
    /// <summary>
    /// Bascules d'une ville, d'après ses états enregistrés. Le chaos et la dévastation sont définitifs :
    /// un jour normal vaut pour tous les précédents, un jour de chaos pour tous les suivants.
    /// </summary>
    /// <param name="LastNormalDay">Dernier jour enregistré sans chaos ni dévastation.</param>
    /// <param name="ChaosDay">Premier jour enregistré en chaos ou dévasté.</param>
    public record TownStateHistory(int? LastNormalDay, int? ChaosDay)
    {
        public static TownStateHistory From(IReadOnlyCollection<TownDayState> states)
        {
            var chaosDay = states.Where(state => state.IsChaos || state.IsDevasted).Min(state => (int?)state.Day);
            return new TownStateHistory(
                states.Where(state => !state.IsChaos && !state.IsDevasted && (chaosDay is null || state.Day < chaosDay)).Max(state => (int?)state.Day),
                chaosDay);
        }

        /// <summary>Dévastation réelle ce jour-là ; null si les états enregistrés ne permettent pas de le savoir.</summary>
        public static bool? WasDevasted(IReadOnlyCollection<TownDayState> states, int day)
        {
            if (states.Any(state => state.IsDevasted && state.Day <= day))
            {
                return true;
            }
            return states.Any(state => !state.IsDevasted && state.Day >= day) ? false : null;
        }

        /// <summary>L'état réel de la ville ce jour-là est connu.</summary>
        public bool IsKnown(int day) => day <= LastNormalDay || day >= ChaosDay;
    }
}
