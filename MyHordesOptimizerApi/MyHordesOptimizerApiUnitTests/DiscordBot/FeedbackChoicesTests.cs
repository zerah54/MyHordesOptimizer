using System.Collections.Generic;
using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    public class FeedbackChoicesTests
    {
        [Fact]
        public void Tags_du_forum_retrouves_par_nom_sans_casse_ni_accents()
        {
            (ulong, string)[] available = { (1, "site"), (2, "Genant"), (3, "Firefox"), (4, "Autre chose") };

            IReadOnlyList<ulong> ids = FeedbackChoices.ResolveTagIds(available, new[] { "site", "annoying", "firefox" });

            ids.Should().Equal(1UL, 2UL, 3UL);
        }

        [Fact]
        public void Choix_inconnu_ou_tag_absent_ignore()
        {
            (ulong, string)[] available = { (1, "Site") };

            IReadOnlyList<ulong> ids = FeedbackChoices.ResolveTagIds(available, new[] { "forge", "bot", "site" });

            ids.Should().Equal(1UL);
        }

        [Fact]
        public void Valeurs_et_tags_uniques()
        {
            IEnumerable<FeedbackChoice> all = FeedbackChoices.Tools.Concat(FeedbackChoices.Severities).Concat(FeedbackChoices.Platforms);

            all.Select(choice => choice.Value).Should().OnlyHaveUniqueItems();
            all.Select(choice => choice.TagName).Should().OnlyHaveUniqueItems();
        }

        [Theory]
        [MemberData(nameof(BotTextsTests.AllTexts), MemberType = typeof(BotTextsTests))]
        public void Libelles_renseignes_dans_chaque_langue(BotTexts texts)
        {
            IEnumerable<FeedbackChoice> all = FeedbackChoices.Tools.Concat(FeedbackChoices.Severities).Concat(FeedbackChoices.Platforms);

            all.Select(choice => choice.Label(texts)).Should().NotContain(label => string.IsNullOrWhiteSpace(label));
        }
    }
}
