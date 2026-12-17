using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Discord;
using MyHordesOptimizerApi.DiscordBot.Enums;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    /// <summary>
    /// Fiche d'un objet pour /item. Chaque liste est bornée à <see cref="MaxListEntries"/> lignes pour tenir dans
    /// les 4000 caractères d'un message : le détail complet est sur la fiche du site.
    /// </summary>
    public static partial class ItemCard
    {
        public const int MaxListEntries = 8;
        private const string SiteUrl = "https://myhordes-optimizer.web.app";

        [GeneratedRegex("<[^>]+>")]
        private static partial Regex HtmlTag();

        [GeneratedRegex("_#(\\d+)$")]
        private static partial Regex UidSuffix();

        /// <summary>Slug de la fiche sur le site, même règle que <c>itemSlug</c> côté Angular : <c>water_#00</c> → <c>water</c>, <c>kalach_#01</c> → <c>kalach-01</c>.</summary>
        public static string Slug(string uid) => UidSuffix().Replace(uid, match => match.Groups[1].Value == "00" ? "" : $"-{match.Groups[1].Value}");

        public static MessageComponent Build(ItemDto item, IEnumerable<ItemRecipeDto> recipes, IEnumerable<MyHordesOptimizerRuinDto> ruins, BotTexts texts)
        {
            (string body, List<(string Name, string Value)> fields) = Describe(item, recipes, ruins, texts);
            ButtonBuilder link = new ButtonBuilder()
                .WithLabel(texts.ItemSiteLink)
                .WithStyle(ButtonStyle.Link)
                .WithUrl(string.IsNullOrEmpty(item.Uid) ? $"{SiteUrl}/wiki/items" : $"{SiteUrl}/wiki/items/{Slug(item.Uid)}");
            string? thumbnail = string.IsNullOrEmpty(item.Img) ? null : $"{SiteUrl}/img/hordes_img/{item.Img}";
            return MhoCard.Build(Label(item.Label, texts), body, fields, [link], thumbnail);
        }

        public static (string Body, List<(string Name, string Value)> Fields) Describe(ItemDto item,
            IEnumerable<ItemRecipeDto> recipes, IEnumerable<MyHordesOptimizerRuinDto> ruins, BotTexts texts)
        {
            string Name(IDictionary<string, string> label) => Label(label, texts);
            string Percent(double rate) => FormatPercent(rate, texts.Locale);

            var properties = new List<string>();
            if (item.IsHeaver) properties.Add(texts.ItemHeavy);
            if (item.Deco > 0) properties.Add(texts.ItemDeco(item.Deco));
            if (item.Guard != 0) properties.Add(texts.ItemDefense(item.Guard));
            if (item.WatchImpact != 0) properties.Add(texts.ItemWatchSurvival(item.WatchImpact));
            if (item.CatapultEffect is { } catapult)
            {
                properties.Add(texts.ItemCatapult(catapult.Fate switch
                {
                    CatapultFate.Intact => texts.ItemIntact,
                    CatapultFate.Broken => texts.ItemBroken,
                    CatapultFate.Destroyed => texts.ItemDestroyed,
                    _ => $"→ {(catapult.MorphTarget is null ? "?" : Name(catapult.MorphTarget.Label))}"
                }));
            }

            string description = HtmlTag().Replace(Name(item.Description).Replace("<em>", "*").Replace("</em>", "*")
                .Replace("<strong>", "**").Replace("</strong>", "**"), "");
            string body = string.Join("\n\n", new[]
            {
                string.Join("\n", new[] { item.Category is null ? null : $"-# {Name(item.Category.Label)}", description }.Where(part => !string.IsNullOrEmpty(part))),
                string.Join("\n", properties)
            }.Where(part => part.Length > 0));

            var fields = new List<(string Name, string Value)>();
            void AddField(string name, IEnumerable<string> lines)
            {
                List<string> all = lines.ToList();
                if (all.Count == 0) return;
                IEnumerable<string> shown = all.Count > MaxListEntries ? all.Take(MaxListEntries).Append(texts.ItemMore(all.Count - MaxListEntries)) : all;
                fields.Add((name, string.Join("\n", shown)));
            }

            AddField(texts.ItemRecipes, recipes
                .Where(recipe => recipe.Components.Any(component => component.Item.Id == item.Id) || recipe.Result.Any(result => result.Item.Id == item.Id))
                .Select(recipe =>
                    string.Join(" + ", recipe.Components.Select(component => component.Count > 1 ? $"{component.Count} × {Name(component.Item.Label)}" : Name(component.Item.Label)))
                    + " → "
                    + string.Join(" / ", recipe.Result.Select(result => result.Probability < 1 ? $"{Name(result.Item.Label)} ({Percent(result.Probability)})" : Name(result.Item.Label)))));

            var dig = new List<string>();
            if (item.DropRateNotPraf > 0) dig.Add($"{Percent(item.DropRateNotPraf)} {texts.ItemDigNotDepleted}");
            if (item.DropRatePraf > 0) dig.Add($"{Percent(item.DropRatePraf)} {texts.ItemDigDepleted}");
            AddField(texts.ItemDigFrequency, dig.Count > 0 ? dig : [texts.ItemNotDiggable]);

            AddField(texts.ItemRuins, ruins
                .Select(ruin => (Ruin: ruin, Drop: ruin.Drops.FirstOrDefault(drop => drop.Item.Id == item.Id)))
                .Where(entry => entry.Drop is not null)
                .OrderByDescending(entry => entry.Drop!.Probability)
                .Select(entry => $"{Name(entry.Ruin.Label)} ({Percent(entry.Drop!.Probability)})"));

            var opening = new List<string>();
            if (item.OpenedWith is { Count: > 0 }) opening.Add(texts.ItemOpenedBy(string.Join(" / ", item.OpenedWith.Select(opener => Name(opener.Label)))));
            if (item.OpenApCost is { } apCost) opening.Add(texts.ItemOpenCost(apCost, Percent(item.OpenSuccessRate ?? 0)));
            else if (item.OpenedWith is { Count: 0 }) opening.Add(texts.ItemOpensFree);
            if (item.Opens is { Count: > 0 }) opening.Add(texts.ItemOpens(string.Join(", ", item.Opens.Select(opened => Name(opened.Label)))));
            AddField(texts.ItemOpening, opening);

            foreach (ItemActionEffectsDto action in item.ActionEffects ?? [])
            {
                AddField(action.Kind switch
                {
                    ItemActionKind.Open => texts.ItemActionOpen,
                    ItemActionKind.Slaughter => texts.ItemActionSlaughter,
                    ItemActionKind.Purify => texts.ItemActionPurify,
                    ItemActionKind.Attack => texts.ItemActionAttack,
                    _ => texts.ItemActionNightwatch
                }, action.Outcomes.Select(outcome => Outcome(outcome, texts)).OfType<string>());
            }

            return (body, fields);
        }

        /// <summary>
        /// Objet désigné par la saisie : id (valeur de l'autocomplétion), libellé exact dans la langue du lecteur puis
        /// dans une autre, enfin le plus court libellé qui contient la saisie.
        /// </summary>
        public static ItemDto? Find(IReadOnlyCollection<ItemDto> items, string input, Locales locale)
        {
            string search = input.Trim();
            if (int.TryParse(search, NumberStyles.None, CultureInfo.InvariantCulture, out int id) && items.FirstOrDefault(item => item.Id == id) is { } byId)
            {
                return byId;
            }
            string key = GameTermMatcher.Normalize(search);
            if (key.Length == 0)
            {
                return null;
            }
            string language = locale.ToString().ToLowerInvariant();
            string Local(ItemDto item) => GameTermMatcher.Normalize((item.Label.TryGetValue(language, out string? value) ? value ?? "" : ""));
            IEnumerable<string> All(ItemDto item) => item.Label.Values.Where(value => value is not null).Select(GameTermMatcher.Normalize);

            return items.FirstOrDefault(item => Local(item) == key)
                   ?? items.FirstOrDefault(item => All(item).Contains(key))
                   ?? items.Where(item => Local(item).Contains(key)).MinBy(item => Local(item).Length)
                   ?? items.Where(item => All(item).Any(label => label.Contains(key))).MinBy(item => All(item).Min(label => label.Length));
        }

        private static string? Outcome(ActionOutcomeDto outcome, BotTexts texts)
        {
            string? what = outcome.Kind switch
            {
                ActionOutcomeKind.Consumed => null,
                ActionOutcomeKind.Broken => texts.ItemBroken,
                ActionOutcomeKind.Kill => outcome.KillMin is null && outcome.KillMax is null
                    ? texts.ItemAllZombies
                    : outcome.KillMin == outcome.KillMax ? $"{outcome.KillMin} 🧟" : $"{outcome.KillMin ?? 0}–{outcome.KillMax?.ToString() ?? "?"} 🧟",
                _ => outcome.Item is null ? null
                    : outcome.Quantity > 1 ? $"{outcome.Quantity} × {Label(outcome.Item.Label, texts)}" : Label(outcome.Item.Label, texts)
            };
            return what is null || outcome.Probability >= 1 ? what : $"{what} ({FormatPercent(outcome.Probability, texts.Locale)})";
        }

        /// <summary>Libellé dans la langue du lecteur, à défaut le premier renseigné.</summary>
        private static string Label(IDictionary<string, string>? label, BotTexts texts)
        {
            if (label is null) return "";
            return label.TryGetValue(texts.Locale.ToString().ToLowerInvariant(), out string? value) && !string.IsNullOrEmpty(value)
                ? value
                : label.Values.FirstOrDefault(candidate => !string.IsNullOrEmpty(candidate)) ?? "";
        }

        private static string FormatPercent(double rate, Locales locale)
        {
            string number = (rate * 100).ToString("0.##", CultureInfo.GetCultureInfo(locale switch
            {
                Locales.Fr => "fr-FR",
                Locales.De => "de-DE",
                Locales.Es => "es-ES",
                _ => "en-US"
            }));
            return locale == Locales.En ? $"{number}%" : $"{number} %";
        }
    }
}
