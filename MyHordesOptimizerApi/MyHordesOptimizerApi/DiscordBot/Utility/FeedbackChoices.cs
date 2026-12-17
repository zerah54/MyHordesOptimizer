using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using MyHordesOptimizerApi.DiscordBot.Localization;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    /// <summary>Choix d'un formulaire de retour : valeur transmise, nom du tag du forum, libellé dans la langue de l'auteur.</summary>
    public sealed record FeedbackChoice(string Value, string TagName, Func<BotTexts, string> Label);

    /// <summary>Choix fermés de /bug et /suggestion, reportés en tags sur le post du forum.</summary>
    public static class FeedbackChoices
    {
        public const string ToolInputId = "tool";
        public const string SeverityInputId = "severity";
        public const string PlatformInputId = "platform";

        public static readonly IReadOnlyList<FeedbackChoice> Tools =
        [
            new("site", "Site", t => t.FeedbackToolSite),
            new("script", "Script", t => t.FeedbackToolScript),
            new("extension", "Extension", t => t.FeedbackToolExtension),
            new("bot", "Bot Discord", t => t.FeedbackToolBot)
        ];

        public static readonly IReadOnlyList<FeedbackChoice> Severities =
        [
            new("blocking", "Bloquant", t => t.FeedbackSeverityBlocking),
            new("annoying", "Gênant", t => t.FeedbackSeverityAnnoying),
            new("minor", "Mineur", t => t.FeedbackSeverityMinor)
        ];

        public static readonly IReadOnlyList<FeedbackChoice> Platforms =
        [
            new("chrome", "Chrome", _ => "Chrome"),
            new("firefox", "Firefox", _ => "Firefox"),
            new("edge", "Edge", _ => "Edge"),
            new("safari", "Safari", _ => "Safari"),
            new("mobile", "Mobile", t => t.FeedbackPlatformMobile),
            new("other", "Autre", t => t.FeedbackPlatformOther)
        ];

        /// <summary>
        /// Ids des tags du forum nommés comme les choix retenus (sans casse ni accents). Un tag absent du forum est
        /// ignoré : le post est créé sans lui.
        /// </summary>
        public static IReadOnlyList<ulong> ResolveTagIds(IEnumerable<(ulong Id, string Name)> availableTags, IEnumerable<string> selectedValues)
        {
            CompareInfo compare = CultureInfo.InvariantCulture.CompareInfo;
            List<(ulong Id, string Name)> tags = availableTags.ToList();
            return selectedValues
                .Select(value => Tools.Concat(Severities).Concat(Platforms).FirstOrDefault(choice => choice.Value == value))
                .OfType<FeedbackChoice>()
                .Select(choice => tags.FirstOrDefault(tag =>
                    compare.Compare(tag.Name, choice.TagName, CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) == 0))
                .Where(tag => tag.Name is not null)
                .Select(tag => tag.Id)
                .ToList();
        }
    }
}
