using MyHordesOptimizerApi.Exceptions;
using System.Collections.Generic;

namespace MyHordesOptimizerApi.Services.Impl
{
    /// <summary>Consignes possibles sur une ligne de la liste de courses.</summary>
    public static class WishListInstructions
    {
        public static readonly IReadOnlySet<string> All = new HashSet<string>
        {
            "open_outside", "do_not_open",
            "assemble_outside", "do_not_assemble",
            "reload_outside", "do_not_reload"
        };

        /// <summary>Refuse une consigne inconnue ; null vaut « aucune consigne ».</summary>
        public static void Validate(string? instruction)
        {
            if (instruction != null && !All.Contains(instruction))
            {
                throw new MhoBadRequestException($"Consigne inconnue : {instruction}");
            }
        }
    }

    /// <summary>Zone de la liste de courses : bornes en PA, une fin à 0 vaut « sans limite ».</summary>
    public static class WishListZones
    {
        /// <summary>Refuse une borne négative ou un début au-delà de la fin.</summary>
        public static void Validate(int min, int max)
        {
            if (min < 0 || max < 0 || (max > 0 && min > max))
            {
                throw new MhoBadRequestException($"Zone invalide : {min} - {max}");
            }
        }
    }
}
