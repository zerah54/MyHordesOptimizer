using System.IO;
using Discord.Interactions;
using FluentAssertions;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    /// <summary>Noms localisés des commandes, lus dans les fichiers du bot (DiscordBot/Assets).</summary>
    public class CommandLocalizationTests
    {
        private static readonly string AssetsPath = Path.Combine(
            "..", "..", "..", "..", "MyHordesOptimizerApi", "DiscordBot", "Assets");

        [Theory]
        [InlineData("Translate game terms", "fr", "Traduire les termes du jeu")]
        [InlineData("Translate game terms", "de", "Spielbegriffe übersetzen")]
        [InlineData("Translate game terms", "es-ES", "Traducir términos del juego")]
        [InlineData("item", "fr", "objet")]
        public void Nom_de_commande_localise(string command, string locale, string expected)
        {
            var manager = new JsonLocalizationManager(AssetsPath, "messages");

            manager.GetAllNames([command], LocalizationTarget.Command)
                .Should().ContainKey(locale).WhoseValue.Should().Be(expected);
        }
    }
}
