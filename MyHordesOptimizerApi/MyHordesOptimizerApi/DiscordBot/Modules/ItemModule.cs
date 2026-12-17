using System;
using System.Collections.Generic;
using System.Threading.Tasks;
using Discord;
using Discord.Interactions;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.DiscordBot.Autocomplete;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Services.Caching;

namespace MyHordesOptimizerApi.DiscordBot.Modules
{
    [IntegrationType(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)]
    [CommandContextType(InteractionContextType.Guild, InteractionContextType.BotDm, InteractionContextType.PrivateChannel)]
    public class ItemModule : InteractionModuleBase<SocketInteractionContext>
    {
        private const int MaxDisplayedSearchLength = 100;

        private readonly ILogger<ItemModule> _logger;
        private readonly IMemoryCache _cache;
        private readonly IServiceScopeFactory _scopeFactory;

        public ItemModule(ILogger<ItemModule> logger, IMemoryCache cache, IServiceScopeFactory scopeFactory)
        {
            _logger = logger;
            _cache = cache;
            _scopeFactory = scopeFactory;
        }

        [SlashCommand(name: "item", description: "Item sheet: properties, recipes, how to get it and actions")]
        public async Task ItemAsync(
            [Summary(name: "item", description: "The searched item"), Autocomplete(typeof(ItemAutocompleteHandler))]
            string search,
            [Summary(name: "private-msg", description: "True if the message should not be seen by all")]
            bool privateMsg = false)
        {
            BotTexts texts = Context.Interaction.Texts();
            await DeferAsync(ephemeral: privateMsg);
            try
            {
                List<ItemDto> items = BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Items, fetcher => fetcher.GetItems(null));
                ItemDto? item = ItemCard.Find(items, search, texts.Locale);
                if (item is null)
                {
                    string shown = search.Length <= MaxDisplayedSearchLength ? search : string.Concat(search.AsSpan(0, MaxDisplayedSearchLength - 1), "…");
                    await Context.Interaction.SendEphemeralAsync(texts.ItemNotFound(shown), isDeferredEphemeral: privateMsg);
                    return;
                }

                List<ItemRecipeDto> recipes = BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Recipes, fetcher => fetcher.GetRecipes());
                List<MyHordesOptimizerRuinDto> ruins = BotReferentials.Get(_cache, _scopeFactory, ReferentialCacheKeys.Ruins, fetcher => fetcher.GetRuins(null));
                MessageComponent card = ItemCard.Build(item, recipes, ruins, texts);
                await ModifyOriginalResponseAsync(props =>
                {
                    props.Components = card;
                    props.Flags = MhoCard.Flags;
                    props.AllowedMentions = MhoCard.NoMentions;
                });
            }
            catch (Exception e)
            {
                _logger.LogError(e, "Erreur de /item pour {Search}", search);
                await Context.Interaction.SendEphemeralAsync(texts.GenericError(e.Message), isDeferredEphemeral: privateMsg);
            }
        }
    }
}
