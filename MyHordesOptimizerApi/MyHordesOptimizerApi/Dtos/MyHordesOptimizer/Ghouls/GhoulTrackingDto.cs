using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls
{
    /// <summary>Suivi des goules d'une ville, entièrement déclaratif.</summary>
    public class GhoulTrackingDto
    {
        public GhoulSettingsDto Settings { get; set; } = new();
        public GhoulTownStateDto TownState { get; set; } = new();
        public List<GhoulDto> Ghouls { get; set; } = new();
    }

    public class GhoulSettingsDto
    {
        /// <summary>Premier jour prévu en chaos ou dévasté ; null = aucun. Sans effet sur les jours dont l'état réel est connu.</summary>
        public int? ChaosDay { get; set; }
    }

    /// <summary>État réel de la ville, enregistré à la première mise à jour de chaque jour.</summary>
    public class GhoulTownStateDto
    {
        /// <summary>Dernier jour connu sans chaos ni dévastation ; vaut aussi pour les jours précédents.</summary>
        public int? LastNormalDay { get; set; }

        /// <summary>Premier jour connu en chaos ou dévasté ; vaut aussi pour les jours suivants.</summary>
        public int? ChaosDay { get; set; }
    }

    public class GhoulDto
    {
        public int UserId { get; set; }
        public int StartDay { get; set; }
        public int? EndDay { get; set; }
        public List<GhoulDayMealsDto> Days { get; set; } = new();
    }

    public class GhoulDayMealsDto
    {
        public int Day { get; set; }

        /// <summary>Clés de <c>GhoulMealKeys</c>.</summary>
        public List<string> Meals { get; set; } = new();
    }

    /// <summary>Déclaration d'une goule, ou modification de ses jours de suivi.</summary>
    public class GhoulRequestDto
    {
        public int StartDay { get; set; }
        public int? EndDay { get; set; }
    }

    /// <summary>Repas d'un jour : remplace ceux déjà enregistrés pour ce jour.</summary>
    public class GhoulMealsRequestDto
    {
        public List<string> Meals { get; set; } = new();
    }
}
