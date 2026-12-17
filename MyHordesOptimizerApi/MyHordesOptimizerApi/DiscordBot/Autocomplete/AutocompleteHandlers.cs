using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Discord;
using Discord.Interactions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.DiscordBot.Enums;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Services.Caching;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces.Translations;

namespace MyHordesOptimizerApi.DiscordBot.Autocomplete
{
    /// <summary>
    /// Base des suggestions textuelles. Discord exige une réponse en 3 s sans délai possible : les sources ne
    /// lisent que des données déjà en mémoire (ou une requête courte), jamais un chargement distant.
    /// </summary>
    public abstract class TextAutocompleteHandler : AutocompleteHandler
    {
        public override Task<AutocompletionResult> GenerateSuggestionsAsync(IInteractionContext context,
            IAutocompleteInteraction autocompleteInteraction, IParameterInfo parameter, IServiceProvider services)
        {
            Locales? locale = ReadLocaleOption(autocompleteInteraction);
            IEnumerable<string> candidates = GetCandidates(services, locale, autocompleteInteraction);
            List<string> suggestions = AutocompleteRanking.Suggest(candidates, autocompleteInteraction.Data.Current.Value as string);
            return Task.FromResult(AutocompletionResult.FromSuccess(suggestions.Select(value => new AutocompleteResult(value, value))));
        }

        /// <summary>Candidats dans la langue choisie ; null : l'option n'est pas encore renseignée.</summary>
        protected abstract IEnumerable<string> GetCandidates(IServiceProvider services, Locales? locale, IAutocompleteInteraction interaction);

        /// <summary>Option « language » déjà saisie (valeur : nom de l'énumération).</summary>
        private static Locales? ReadLocaleOption(IAutocompleteInteraction interaction)
        {
            object? value = interaction.Data.Options.FirstOrDefault(option => option.Name == "language")?.Value;
            return Enum.TryParse(value?.ToString(), ignoreCase: true, out Locales locale) ? locale : null;
        }

        protected static Locales AuthorLocale(IAutocompleteInteraction interaction) => BotTexts.ParseLocale(interaction.UserLocale);
    }

    /// <summary>Mots du glossaire : ceux de la langue choisie, sinon de toutes.</summary>
    public sealed class GlossaryAutocompleteHandler : TextAutocompleteHandler
    {
        protected override IEnumerable<string> GetCandidates(IServiceProvider services, Locales? locale, IAutocompleteInteraction interaction)
        {
            Dictionary<Locales, List<Data.Glossary.GlossaryModel>> glossary = services.GetRequiredService<IGlossaryService>().GetGlossary();
            return locale is { } chosen
                ? glossary.GetValueOrDefault(chosen)?.Select(entry => entry.Word) ?? []
                : glossary.Values.SelectMany(entries => entries.Select(entry => entry.Word));
        }
    }

    /// <summary>Textes du jeu de la langue choisie, à défaut celle de l'auteur ; rien tant qu'ils ne sont pas chargés.</summary>
    public sealed class TranslationAutocompleteHandler : TextAutocompleteHandler
    {
        protected override IEnumerable<string> GetCandidates(IServiceProvider services, Locales? locale, IAutocompleteInteraction interaction)
        {
            string language = (locale ?? AuthorLocale(interaction)).ToString().ToLowerInvariant();
            return services.GetRequiredService<ITranslationService>().GetLoadedTerms(language);
        }
    }

    /// <summary>Objets obtenus par une recette d'assemblage, dans la langue choisie, à défaut celle de l'auteur.</summary>
    public sealed class RecipeAutocompleteHandler : TextAutocompleteHandler
    {
        private const string CacheKey = "discord:recipe-results";
        private static readonly TimeSpan CacheDuration = TimeSpan.FromHours(1);

        private static readonly object LoadLock = new();
        private static Task? _loading;

        protected override IEnumerable<string> GetCandidates(IServiceProvider services, Locales? locale, IAutocompleteInteraction interaction)
        {
            string language = (locale ?? AuthorLocale(interaction)).ToString().ToLowerInvariant();
            IMemoryCache cache = services.GetRequiredService<IMemoryCache>();
            if (cache.TryGetValue(CacheKey, out Dictionary<string, List<string>>? labelsByLocale) && labelsByLocale is not null)
            {
                return labelsByLocale.GetValueOrDefault(language) ?? [];
            }

            // Chargement des recettes (BDD + mapping) plus long que les 3 s permises : lancé une seule fois en
            // arrière-plan, les frappes suivantes en profitent.
            lock (LoadLock)
            {
                if (_loading is null || _loading.IsCompleted)
                {
                    _loading = Task.Run(() =>
                    {
                        try
                        {
                            cache.Set(CacheKey, LoadLabels(services), CacheDuration);
                        }
                        catch (Exception e)
                        {
                            services.GetRequiredService<ILogger<RecipeAutocompleteHandler>>().LogWarning(e, "Chargement des recettes pour l'autocomplétion impossible");
                        }
                    });
                }
            }
            return [];
        }

        private static Dictionary<string, List<string>> LoadLabels(IServiceProvider services)
        {
            using IServiceScope scope = services.CreateScope();
            return scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>().GetRecipes()
                .Where(recipe => recipe.Type == "Recipe::ManualAnywhere")
                .SelectMany(recipe => recipe.Result)
                .SelectMany(result => result.Item.Label)
                .GroupBy(label => label.Key, label => label.Value)
                .ToDictionary(group => group.Key, group => group.Distinct().ToList());
        }
    }

    /// <summary>Objets par libellé dans la langue de l'auteur ; la valeur est l'id (deux objets peuvent partager un libellé).</summary>
    public sealed class ItemAutocompleteHandler : AutocompleteHandler
    {
        public override Task<AutocompletionResult> GenerateSuggestionsAsync(IInteractionContext context,
            IAutocompleteInteraction autocompleteInteraction, IParameterInfo parameter, IServiceProvider services)
        {
            List<ItemDto>? items = BotReferentials.Peek(services.GetRequiredService<IMemoryCache>(), services.GetRequiredService<IServiceScopeFactory>(),
                ReferentialCacheKeys.Items, fetcher => fetcher.GetItems(null), services.GetRequiredService<ILogger<ItemAutocompleteHandler>>());
            if (items is null)
            {
                return Task.FromResult(AutocompletionResult.FromSuccess());
            }

            string language = BotTexts.ParseLocale(autocompleteInteraction.UserLocale).ToString().ToLowerInvariant();
            ILookup<string, ItemDto> byLabel = items
                .Where(item => item.Label.TryGetValue(language, out string? label) && !string.IsNullOrEmpty(label))
                .ToLookup(item => item.Label[language], StringComparer.OrdinalIgnoreCase);
            List<string> labels = AutocompleteRanking.Suggest(byLabel.Select(group => group.Key), autocompleteInteraction.Data.Current.Value as string);
            return Task.FromResult(AutocompletionResult.FromSuccess(labels
                .SelectMany(label => byLabel[label].Select(item => new AutocompleteResult(label, item.Id.ToString(System.Globalization.CultureInfo.InvariantCulture))))
                .Take(AutocompleteRanking.MaxChoices)));
        }
    }

    /// <summary>Villes connues par id ou par nom, les plus récentes d'abord ; la valeur est l'id MyHordes.</summary>
    public sealed class TownAutocompleteHandler : AutocompleteHandler
    {
        public override async Task<AutocompletionResult> GenerateSuggestionsAsync(IInteractionContext context,
            IAutocompleteInteraction autocompleteInteraction, IParameterInfo parameter, IServiceProvider services)
        {
            string input = autocompleteInteraction.Data.Current.Value?.ToString() ?? "";
            using IServiceScope scope = services.CreateScope();
            List<TownSuggestion> towns = await FindTownsAsync(scope.ServiceProvider.GetRequiredService<MhoContext>(), input);

            BotTexts texts = BotTexts.For(autocompleteInteraction.UserLocale);
            return AutocompletionResult.FromSuccess(towns.Select(town => new AutocompleteResult(
                Truncate(texts.AttackTownChoice(town.MapId, town.Name ?? "?", town.Season, town.Day)), town.MapId)));
        }

        /// <summary>
        /// Villes dont l'id MyHordes commence par la saisie ou dont le nom la contient (25 au plus), ids les plus
        /// récents d'abord. Un id présent sur plusieurs saisons n'est proposé qu'une fois, avec la saison la plus récente.
        /// </summary>
        public static async Task<List<TownSuggestion>> FindTownsAsync(MhoContext dbContext, string input)
        {
            string search = input.Trim();
            // ponytail: LIKE non indexé à chaque frappe ; la table des villes reste de quelques milliers de lignes.
            List<TownSuggestion> towns = await dbContext.Towns
                .Where(town => town.MapId != null)
                .Where(town => search == "" || town.MapId.ToString()!.StartsWith(search) || town.Name!.Contains(search))
                .OrderByDescending(town => town.MapId)
                .ThenByDescending(town => town.Season)
                .Take(AutocompleteRanking.MaxChoices * 2)
                .Select(town => new TownSuggestion(town.MapId!.Value, town.Name, town.Season, town.Day))
                .ToListAsync();
            return towns.DistinctBy(town => town.MapId).Take(AutocompleteRanking.MaxChoices).ToList();
        }

        private static string Truncate(string value) => value.Length <= AutocompleteRanking.MaxLength
            ? value
            : string.Concat(value.AsSpan(0, AutocompleteRanking.MaxLength - 1), "…");
    }

    public sealed record TownSuggestion(int MapId, string? Name, int? Season, int Day);
}
