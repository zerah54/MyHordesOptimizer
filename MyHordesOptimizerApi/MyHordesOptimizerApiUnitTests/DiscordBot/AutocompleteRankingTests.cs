using System.Collections.Generic;
using System.Linq;
using FluentAssertions;
using MyHordesOptimizerApi.DiscordBot.Utility;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    public class AutocompleteRankingTests
    {
        [Fact]
        public void Filtre_sans_casse_ni_accents_et_place_les_debuts_de_mot_en_tete()
        {
            string[] candidates = { "Planche tordue", "Écrou", "Tôle", "Pile écrasée", "Ecrou rouillé" };

            List<string> result = AutocompleteRanking.Suggest(candidates, "ecr");

            result.Should().Equal("Écrou", "Ecrou rouillé", "Pile écrasée");
        }

        [Fact]
        public void Ligatures_equivalentes_a_leurs_lettres()
        {
            AutocompleteRanking.Suggest(["Œuf", "Bœuf séché", "Planche"], "oeuf").Should().Equal("Œuf", "Bœuf séché");
        }

        [Fact]
        public void Saisie_vide_propose_les_premiers_par_ordre_alphabetique()
        {
            List<string> result = AutocompleteRanking.Suggest(new[] { "b", "a", "c" }, "  ");

            result.Should().Equal("a", "b", "c");
        }

        [Fact]
        public void Respecte_les_limites_Discord_25_choix_de_100_caracteres_sans_doublon()
        {
            IEnumerable<string> candidates = Enumerable.Range(0, 40).Select(i => $"terme {i:D2}")
                .Append(new string('x', 101))
                .Append("terme 00")
                .Append("TERME 00")
                .Append("");

            List<string> result = AutocompleteRanking.Suggest(candidates, null);

            result.Should().HaveCount(AutocompleteRanking.MaxChoices);
            result.Should().OnlyHaveUniqueItems();
            result.Should().NotContain(value => value.Length > AutocompleteRanking.MaxLength || value.Length == 0);
            result.Count(value => value.ToLowerInvariant() == "terme 00").Should().Be(1);
        }
    }
}
