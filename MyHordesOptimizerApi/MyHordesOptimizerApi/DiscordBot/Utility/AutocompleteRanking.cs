using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    public static class AutocompleteRanking
    {
        /// <summary>Limites Discord d'une réponse d'autocomplétion : 25 choix, nom et valeur de 100 caractères.</summary>
        public const int MaxChoices = 25;
        public const int MaxLength = 100;

        private const CompareOptions Comparison = CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace;

        /// <summary>
        /// Candidats contenant la saisie (sans casse ni accents) : débuts de texte d'abord, puis les plus courts.
        /// Saisie vide : les premiers par ordre alphabétique.
        /// </summary>
        public static List<string> Suggest(IEnumerable<string> candidates, string? input)
        {
            CompareInfo compare = CultureInfo.InvariantCulture.CompareInfo;
            string search = input?.Trim() ?? "";

            IEnumerable<string> valid = candidates
                .Where(candidate => !string.IsNullOrWhiteSpace(candidate) && candidate.Length <= MaxLength)
                .Distinct(StringComparer.OrdinalIgnoreCase);

            if (search.Length == 0)
            {
                return valid.Order(StringComparer.InvariantCultureIgnoreCase).Take(MaxChoices).ToList();
            }

            return valid
                .Select(candidate => (candidate, index: compare.IndexOf(GameTermMatcher.Unligature(candidate), GameTermMatcher.Unligature(search), Comparison)))
                .Where(match => match.index >= 0)
                .OrderBy(match => match.index == 0 ? 0 : 1)
                .ThenBy(match => match.candidate.Length)
                .ThenBy(match => match.candidate, StringComparer.InvariantCultureIgnoreCase)
                .Take(MaxChoices)
                .Select(match => match.candidate)
                .ToList();
        }
    }
}
