using System;
using System.Collections.Generic;
using System.Linq;
using Discord;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    /// <summary>
    /// Réponse du bot en Components V2 : un conteneur rose portant un texte (titre, corps, champs), une vignette
    /// éventuelle et une rangée de boutons. Un tel message ne peut porter ni contenu ni embed : il s'envoie avec
    /// <see cref="Flags"/>, et <see cref="NoMentions"/> car son texte, contrairement à celui d'un embed, notifie.
    /// </summary>
    public static class MhoCard
    {
        /// <summary>Total des textes d'un message en Components V2.</summary>
        public const int MaxTextLength = 4000;

        public const MessageFlags Flags = MessageFlags.ComponentsV2;

        public static AllowedMentions NoMentions => AllowedMentions.None;

        public static MessageComponent Build(string? title, string? body,
            IEnumerable<(string Name, string Value)>? fields = null, IEnumerable<ButtonBuilder>? buttons = null,
            string? thumbnailUrl = null)
        {
            IEnumerable<string> blocks = new[]
                {
                    string.Join("\n", new[] { title is null ? null : $"## {title}", body }.Where(part => !string.IsNullOrEmpty(part)))
                }
                .Concat(fields?.Select(field => $"**{field.Name}**\n{field.Value}") ?? [])
                .Where(block => block.Length > 0);
            string text = string.Join("\n\n", blocks);

            ContainerBuilder container = new ContainerBuilder().WithAccentColor(DiscordBotConsts.MhoColorPink);
            if (text.Length > 0)
            {
                TextDisplayBuilder textDisplay = new TextDisplayBuilder(Truncate(text));
                if (thumbnailUrl is null)
                {
                    container.WithTextDisplay(textDisplay);
                }
                else
                {
                    container.AddComponent(new SectionBuilder()
                        .WithComponents([textDisplay])
                        .WithAccessory(new ThumbnailBuilder(new UnfurledMediaItemProperties(thumbnailUrl), null, false, null)));
                }
            }

            List<ButtonBuilder> buttonList = buttons?.ToList() ?? [];
            if (buttonList.Count > 0)
            {
                container.WithActionRow(new ActionRowBuilder().WithComponents(buttonList.Cast<IMessageComponentBuilder>().ToList()));
            }

            return new ComponentBuilderV2().WithContainer(container).Build();
        }

        /// <summary>Coupe sans séparer une paire de substitution (emoji). Le markdown coupé n'est pas refermé.</summary>
        private static string Truncate(string value)
        {
            if (value.Length <= MaxTextLength)
            {
                return value;
            }
            int length = MaxTextLength - 1;
            if (char.IsHighSurrogate(value[length - 1]))
            {
                length--;
            }
            return string.Concat(value.AsSpan(0, length), "…");
        }
    }
}
