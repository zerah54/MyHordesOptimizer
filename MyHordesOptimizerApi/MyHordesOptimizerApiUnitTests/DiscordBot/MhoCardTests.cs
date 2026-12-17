using System.Collections.Generic;
using System.Linq;
using Discord;
using FluentAssertions;
using MyHordesOptimizerApi.DiscordBot.Utility;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    public class MhoCardTests
    {
        private static ContainerComponent Container(MessageComponent message) =>
            message.Components.Should().ContainSingle().Which.Should().BeOfType<ContainerComponent>().Subject;

        private static string Text(MessageComponent message) =>
            Container(message).Components.OfType<TextDisplayComponent>().Should().ContainSingle().Subject.Content;

        [Fact]
        public void Titre_corps_et_champs_dans_un_conteneur_rose()
        {
            MessageComponent card = MhoCard.Build("Titre", "Corps", new[] { ("Champ", "Valeur") });

            Container(card).AccentColor.Should().Be(DiscordBotConsts.MhoColorPink);
            Text(card).Should().Be("## Titre\nCorps\n\n**Champ**\nValeur");
        }

        [Fact]
        public void Texte_tronque_a_4000_caracteres_au_total()
        {
            MessageComponent card = MhoCard.Build("Titre", new string('x', 5000));

            Text(card).Should().HaveLength(MhoCard.MaxTextLength).And.EndWith("…");
        }

        [Fact]
        public void Troncature_ne_coupe_pas_un_emoji_en_deux()
        {
            string body = new string('x', MhoCard.MaxTextLength - 2) + "😀😀";

            string text = Text(MhoCard.Build(null, body));

            text.Should().EndWith("x…").And.HaveLength(MhoCard.MaxTextLength - 1);
        }

        [Fact]
        public void Vignette_a_cote_du_texte()
        {
            MessageComponent card = MhoCard.Build(null, "Corps", thumbnailUrl: "https://cdn.example.org/avatar.png");

            SectionComponent section = Container(card).Components.OfType<SectionComponent>().Should().ContainSingle().Subject;
            section.Components.OfType<TextDisplayComponent>().Should().ContainSingle().Which.Content.Should().Be("Corps");
            section.Accessory.Should().BeOfType<ThumbnailComponent>().Which.Media.Url.Should().Be("https://cdn.example.org/avatar.png");
        }

        [Fact]
        public void Boutons_dans_le_conteneur_sans_texte_vide()
        {
            ButtonBuilder button = new ButtonBuilder().WithLabel("Site").WithUrl("https://example.org").WithStyle(ButtonStyle.Link);

            MessageComponent card = MhoCard.Build(null, null, buttons: new[] { button });

            IReadOnlyCollection<IMessageComponent> children = Container(card).Components;
            children.OfType<TextDisplayComponent>().Should().BeEmpty();
            children.OfType<ActionRowComponent>().Should().ContainSingle()
                .Which.Components.OfType<ButtonComponent>().Should().ContainSingle().Which.Label.Should().Be("Site");
        }
    }
}
