using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Discord;
using Discord.Interactions;
using Discord.WebSocket;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;

namespace MyHordesOptimizerApi.DiscordBot.Modules
{
    [IntegrationType(ApplicationIntegrationType.GuildInstall, ApplicationIntegrationType.UserInstall)]
    [CommandContextType(InteractionContextType.Guild, InteractionContextType.BotDm, InteractionContextType.PrivateChannel)]
    public class FeedbacksModule : InteractionModuleBase<SocketInteractionContext>
    {
        private readonly DiscordSocketClient _discordSocketClient;
        private readonly IDiscordBotConfiguration _configuration;
        private readonly ILogger<FeedbacksModule> _logger;

        public FeedbacksModule(
            DiscordSocketClient discord, 
            IDiscordBotConfiguration configuration, 
            ILogger<FeedbacksModule> logger
            )
        {
            _discordSocketClient = discord;
            _configuration = configuration;
            _logger = logger;
        }

        [SlashCommand(name: "suggestion", description: "Post a suggestion in our ideas box")]
        public async Task PostSuggestionAsync()
        {
            BotTexts texts = Context.Interaction.Texts();
            try
            {
                await RespondWithModalAsync(BuildModal("suggestion_modal", texts.FeedbackSuggestionModalTitle,
                    SuggestionModal.TitleInputId, texts.FeedbackSuggestionTitleLabel,
                    SuggestionModal.DetailsInputId, texts.FeedbackSuggestionDetailsLabel)
                    .AddSelectMenu(texts.FeedbackToolLabel, BuildSelect(FeedbackChoices.ToolInputId, FeedbackChoices.Tools, texts))
                    .Build());
            }
            catch (Exception e)
            {
                _logger.LogError(e, "Échec de l'envoi du retour Discord");
                await RespondAsync(texts.GenericError(e.Message), ephemeral: true);
            }
        }
        
        [ModalInteraction(customId: "suggestion_modal")]
        public async Task OnSuggestionModalValidationAsync(SuggestionModal suggestionModal)
        {
            await PublishAsync(_configuration.SuggestionsChannelId, suggestionModal.SuggestionTitle,
                suggestionModal.SuggestionDetails, Context.Interaction.Texts().FeedbackSuggestionPosted);
        }
        
        [SlashCommand(name: "bug", description: "Report a bug")]
        public async Task PostBugAsync()
        {
            BotTexts texts = Context.Interaction.Texts();
            try
            {
                await RespondWithModalAsync(BuildModal("bug_modal", texts.FeedbackBugModalTitle,
                    BugModal.TitleInputId, texts.FeedbackBugTitleLabel,
                    BugModal.DetailsInputId, texts.FeedbackBugDetailsLabel)
                    .AddSelectMenu(texts.FeedbackToolLabel, BuildSelect(FeedbackChoices.ToolInputId, FeedbackChoices.Tools, texts))
                    .AddSelectMenu(texts.FeedbackSeverityLabel, BuildSelect(FeedbackChoices.SeverityInputId, FeedbackChoices.Severities, texts))
                    .AddSelectMenu(texts.FeedbackPlatformLabel, BuildSelect(FeedbackChoices.PlatformInputId, FeedbackChoices.Platforms, texts))
                    .Build());
            }
            catch (Exception e)
            {
                _logger.LogError(e, "Échec de l'envoi du retour Discord");
                await RespondAsync(texts.GenericError(e.Message), ephemeral: true);
            }
        }
        
        [ModalInteraction(customId: "bug_modal")]
        public async Task OnBugModalValidationAsync(BugModal bugModal)
        {
            await PublishAsync(_configuration.BugsChannelId, bugModal.BugTitle, bugModal.BugDetails, Context.Interaction.Texts().FeedbackBugPosted);
        }

        /// <summary>
        /// Publie le retour dans le forum puis le confirme à son auteur ; en cas d'échec, l'auteur est prévenu.
        /// </summary>
        private async Task PublishAsync(ulong forumChannelId, string title, string details, string postedMessage)
        {
            await DeferAsync(ephemeral: true);
            try
            {
                await CreatePostAsync(forumChannelId, title, $"{details}\n\n-- {Context.User.Mention}");
                await ModifyOriginalResponseAsync(props => props.Content = postedMessage);
            }
            catch (Exception e)
            {
                _logger.LogError(e, "Publication du retour impossible");
                await Context.Interaction.SendEphemeralAsync(Context.Interaction.Texts().GenericError(e.Message), isDeferredEphemeral: true);
            }
        }

        /// <summary>
        /// Crée le post du forum, avec pour tags les choix fermés du formulaire (cf. <see cref="FeedbackChoices"/>).
        /// </summary>
        private async Task CreatePostAsync(ulong forumChannelId, string title, string text)
        {
            SocketForumChannel forum = _discordSocketClient.GetGuild(_configuration.SupportGuildId).GetForumChannel(forumChannelId);
            List<string> selectedValues = ((SocketModal)Context.Interaction).Data.Components
                .Where(component => component.Type == ComponentType.SelectMenu)
                .SelectMany(component => component.Values ?? [])
                .ToList();
            IReadOnlyList<ulong> tagIds = FeedbackChoices.ResolveTagIds(forum.Tags.Select(tag => (tag.Id, tag.Name)), selectedValues);
            if (tagIds.Count < selectedValues.Count)
            {
                _logger.LogWarning("Tags absents du forum {Forum} pour les choix {Choices} : post créé sans eux", forum.Name, string.Join(", ", selectedValues));
            }
            ForumTag[] tags = forum.Tags.Where(tag => tagIds.Contains(tag.Id)).ToArray();
            await forum.CreatePostAsync(title: title, text: text, tags: tags);
        }

        private static SelectMenuBuilder BuildSelect(string customId, IEnumerable<FeedbackChoice> choices, BotTexts texts)
        {
            return new SelectMenuBuilder()
                .WithCustomId(customId)
                .WithMinValues(1)
                .WithMaxValues(1)
                .WithOptions(choices.Select(choice => new SelectMenuOptionBuilder(choice.Label(texts), choice.Value)).ToList());
        }

        /// <summary>
        /// Formulaire titre + détails dans la langue de l'auteur. Les identifiants des champs sont ceux que lisent
        /// <see cref="SuggestionModal"/> et <see cref="BugModal"/> à la soumission.
        /// </summary>
        private static ModalBuilder BuildModal(string customId, string title, string titleInputId, string titleLabel, string detailsInputId, string detailsLabel)
        {
            return new ModalBuilder()
                .WithTitle(title)
                .WithCustomId(customId)
                .AddTextInput(titleLabel, titleInputId, TextInputStyle.Short, placeholder: titleLabel,
                    maxLength: FeedbackModalLimits.TitleMaxLength, required: true)
                .AddTextInput(detailsLabel, detailsInputId, TextInputStyle.Paragraph, placeholder: detailsLabel,
                    maxLength: FeedbackModalLimits.DetailsMaxLength, required: true);
        }
    }

    public static class FeedbackModalLimits
    {
        public const int TitleMaxLength = 100;
        public const int DetailsMaxLength = 1750;
    }

    // Les classes IModal ci-dessous lisent les formulaires soumis (par identifiant de champ). Les formulaires
    // affichés sont construits par FeedbacksModule.BuildModal, dans la langue de l'auteur.

    public class SuggestionModal : IModal
    {
        public const string TitleInputId = "Titre de la suggestion";
        public const string DetailsInputId = "Détails de la suggestion";

        public string Title => "Envoyer une suggestion";

        [InputLabel("Titre de la suggestion")]
        [ModalTextInput(placeholder: "Titre de la suggestion",  customId: TitleInputId, style: TextInputStyle.Short, maxLength: FeedbackModalLimits.TitleMaxLength)]
        public string SuggestionTitle { get; set; } = null!;

        [InputLabel("Détails de la suggestion")]
        [ModalTextInput(placeholder: "Détails de la suggestion", customId: DetailsInputId, style: TextInputStyle.Paragraph, maxLength: FeedbackModalLimits.DetailsMaxLength)]
        public string SuggestionDetails { get; set; } = null!;
    }

    public class BugModal : IModal
    {
        public const string TitleInputId = "Titre du bug";
        public const string DetailsInputId = "Détails de bug";

        public string Title => "Signaler un bug";

        [InputLabel("Titre du bug")]
        [ModalTextInput(placeholder: "Titre du bug",  customId: TitleInputId, style: TextInputStyle.Short, maxLength: FeedbackModalLimits.TitleMaxLength)]
        public string BugTitle { get; set; } = null!;

        [InputLabel("Détails du bug")]
        [ModalTextInput(placeholder: "Détails du bug", customId: DetailsInputId, style: TextInputStyle.Paragraph, maxLength: FeedbackModalLimits.DetailsMaxLength)]
        public string BugDetails { get; set; } = null!;
    }
}