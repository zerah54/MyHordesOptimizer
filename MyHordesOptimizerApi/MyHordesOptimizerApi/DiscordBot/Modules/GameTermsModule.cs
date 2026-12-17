using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Discord;
using Discord.Interactions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;
using MyHordesOptimizerApi.Services.Caching;

namespace MyHordesOptimizerApi.DiscordBot.Modules
{
    /// <summary>Menu contextuel d'un message : termes du jeu qu'il contient, traduits pour qui clique (réponse éphémère).</summary>
    [IntegrationType(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)]
    [CommandContextType(InteractionContextType.Guild, InteractionContextType.BotDm, InteractionContextType.PrivateChannel)]
    public class GameTermsModule : InteractionModuleBase<SocketInteractionContext>
    {
        // Au-delà, le texte risquerait la troncature de MhoCard au milieu d'un gras.
        private const int MaxShownTerms = 40;

        private readonly ILogger<GameTermsModule> _logger;
        private readonly IMemoryCache _cache;
        private readonly IServiceScopeFactory _scopeFactory;

        public GameTermsModule(ILogger<GameTermsModule> logger, IMemoryCache cache, IServiceScopeFactory scopeFactory)
        {
            _logger = logger;
            _cache = cache;
            _scopeFactory = scopeFactory;
        }

        [MessageCommand("Translate game terms")]
        public async Task TranslateGameTermsAsync(IMessage message)
        {
            BotTexts texts = Context.Interaction.Texts();
            await DeferAsync(ephemeral: true);
            try
            {
                // Objets, chantiers, bâtiments et pouvoirs : libellés alignés dans les 4 langues, sans le bruit des textes d'interface.
                IEnumerable<IDictionary<string, string>> labels =
                    BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Items, fetcher => fetcher.GetItems(null)).Select(item => item.Label)
                    .Concat(BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Buildings, fetcher => fetcher.GetBuildings()).Select(building => building.Label))
                    .Concat(BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Ruins, fetcher => fetcher.GetRuins(null)).Select(ruin => ruin.Label))
                    .Concat(BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.HeroSkills, fetcher => fetcher.GetHeroSkills()).Select(skill => (IDictionary<string, string>)skill.Label))
                    .Where(label => label is not null);

                // Texte du message et de ses embeds (messages de bots) ; les composants V2 ne sont pas lus.
                string text = string.Join("\n", new[] { message.Content }
                    .Concat(message.Embeds.SelectMany(embed => new[] { embed.Title, embed.Description }
                        .Concat(embed.Fields.SelectMany(field => new[] { field.Name, field.Value })))));
                IReadOnlyList<GameTermMatch> matches = GameTermMatcher.Find(text, labels, texts.Locale.ToString().ToLowerInvariant());
                if (matches.Count == 0)
                {
                    await ModifyOriginalResponseAsync(props => props.Content = texts.GameTermsNone);
                    return;
                }

                IEnumerable<string> lines = matches.Take(MaxShownTerms).Select(match => $"**{match.Source}** → {match.Target}");
                if (matches.Count > MaxShownTerms)
                {
                    lines = lines.Append(texts.ItemMore(matches.Count - MaxShownTerms));
                }
                MessageComponent card = MhoCard.Build(texts.GameTermsTitle, string.Join("\n", lines));
                await ModifyOriginalResponseAsync(props =>
                {
                    props.Components = card;
                    props.Flags = MhoCard.Flags;
                    props.AllowedMentions = MhoCard.NoMentions;
                });
            }
            catch (Exception e)
            {
                _logger.LogError(e, "Erreur de la traduction des termes d'un message");
                await Context.Interaction.SendEphemeralAsync(texts.GenericError(e.Message), isDeferredEphemeral: true);
            }
        }
    }
}
