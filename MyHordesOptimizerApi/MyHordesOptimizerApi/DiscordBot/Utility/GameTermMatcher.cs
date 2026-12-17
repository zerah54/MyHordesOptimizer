using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    public sealed record GameTermMatch(string Source, string Target);

    /// <summary>
    /// Repère dans un texte libre les libellés du jeu (dans l'une des 4 langues) et les traduit dans la langue cible.
    /// Mots entiers, sans casse ni accents ; le plus long l'emporte et les occurrences ne se chevauchent pas.
    /// Un libellé d'un seul mot court doit être écrit exactement : sinon « des » serait l'objet « Dés », « can » l'objet « Can ».
    /// Les pluriels ne sont pas reconnus. Deux entités au même libellé (objet et chantier) : la première fournie l'emporte.
    /// Ligatures (œ, æ) équivalentes à leurs lettres, accents décomposés recomposés, tout blanc vaut une espace.
    /// </summary>
    public static partial class GameTermMatcher
    {
        // Libellés plus courts ignorés : « Ei », « Os »… se trouveraient partout.
        private const int MinTermLength = 3;
        private const int MaxStrictTermLength = 5;

        [GeneratedRegex(@"https?://\S+|<a?:\w+:\d+>|<(?:@[!&]?|#)\d+>")]
        private static partial Regex Noise();

        public static IReadOnlyList<GameTermMatch> Find(string text, IEnumerable<IDictionary<string, string>> labelSets, string targetLocale)
        {
            string cleanedText = Unligature(ToComposed(Noise().Replace(text, " ")));
            string normalizedText = NormalizeAligned(cleanedText);

            var candidates = labelSets
                .SelectMany(set => set.Values
                    .Where(label => !string.IsNullOrWhiteSpace(label))
                    .Select(label => label.Trim())
                    .Select(label => (Label: label, Normalized: Normalize(label)))
                    .Select(entry => entry.Normalized.Length <= MaxStrictTermLength && !entry.Normalized.Contains(' ')
                        ? (Key: Unligature(entry.Label), Strict: true, entry.Label, Set: set)
                        : (Key: entry.Normalized, Strict: false, entry.Label, Set: set)))
                .Where(candidate => candidate.Key.Length >= MinTermLength)
                .DistinctBy(candidate => candidate.Key)
                .OrderByDescending(candidate => candidate.Key.Length);

            bool[] taken = new bool[cleanedText.Length];
            var found = new List<(int Start, string Label, IDictionary<string, string> Set)>();
            foreach (var candidate in candidates)
            {
                string haystack = candidate.Strict ? cleanedText : normalizedText;
                for (int start = haystack.IndexOf(candidate.Key, StringComparison.Ordinal);
                     start >= 0;
                     start = haystack.IndexOf(candidate.Key, start + 1, StringComparison.Ordinal))
                {
                    int end = start + candidate.Key.Length;
                    bool wholeWord = (start == 0 || !char.IsLetterOrDigit(haystack[start - 1]))
                                     && (end == haystack.Length || !char.IsLetterOrDigit(haystack[end]));
                    if (!wholeWord || taken.AsSpan(start, candidate.Key.Length).Contains(true))
                    {
                        continue;
                    }
                    taken.AsSpan(start, candidate.Key.Length).Fill(true);
                    found.Add((start, candidate.Label, candidate.Set));
                }
            }

            return found
                .OrderBy(match => match.Start)
                .Select(match => new GameTermMatch(match.Label, match.Set.TryGetValue(targetLocale, out string? target) ? target : ""))
                .Where(match => match.Target.Length > 0 && Normalize(match.Target) != Normalize(match.Source))
                .Distinct()
                .ToList();
        }

        /// <summary>Normalisation caractère par caractère : mêmes positions que le texte d'origine (recherche exacte des mots courts).</summary>
        private static string NormalizeAligned(string text)
        {
            return string.Create(text.Length, text, (span, source) =>
            {
                for (int i = 0; i < source.Length; i++)
                {
                    // Une moitié de paire de substitution (emoji) ne se normalise pas seule.
                    string normalized = char.IsSurrogate(source[i]) ? "" : Normalize(source[i].ToString());
                    span[i] = normalized.Length == 1 ? normalized[0] : source[i];
                }
            });
        }

        internal static string Normalize(string text)
        {
            return string.Concat(Unligature(NormalizeStrings.NormalizeLower(text))
                .Select(c => c == '’' ? '\'' : char.IsWhiteSpace(c) ? ' ' : c));
        }

        internal static string Unligature(string text)
        {
            return text.Replace("Œ", "Oe").Replace("œ", "oe").Replace("Æ", "Ae").Replace("æ", "ae");
        }

        /// <summary>Accents saisis décomposés (lettre + accent combinant) recomposés ; texte invalide laissé tel quel.</summary>
        private static string ToComposed(string text)
        {
            try
            {
                return text.Normalize(NormalizationForm.FormC);
            }
            catch (ArgumentException)
            {
                return text;
            }
        }
    }
}
