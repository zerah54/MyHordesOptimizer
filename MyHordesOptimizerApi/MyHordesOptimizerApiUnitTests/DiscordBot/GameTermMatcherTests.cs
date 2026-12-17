using System.Collections.Generic;
using FluentAssertions;
using MyHordesOptimizerApi.DiscordBot.Utility;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    public class GameTermMatcherTests
    {
        private static Dictionary<string, string> Label(string fr, string en, string es, string de)
            => new() { ["fr"] = fr, ["en"] = en, ["es"] = es, ["de"] = de };

        private static readonly List<IDictionary<string, string>> Labels =
        [
            Label("Planche tordue", "Twisted Plank", "Tabla retorcida", "Verbogenes Holzbrett"),
            Label("Planche", "Plank", "Tabla", "Brett"),
            Label("Ferraille", "Scrap Metal", "Chatarra", "Metallschrott"),
            Label("Ration d’eau", "Water Ration", "Ración de agua", "Ration Wasser"),
            Label("Sac de ciment", "Bag of Cement", "Saco de cemento", "Zementsack"),
            Label("Pile", "Battery", "Pila", "Batterie"),
            Label("Œuf", "Egg", "Huevo", "Ei"),
        ];

        [Fact]
        public void Termes_dans_l_ordre_du_message_le_plus_long_l_emporte()
        {
            GameTermMatcher.Find("J'ai une planche tordue, de la FERRAILLE et une planche", Labels, "en")
                .Should().Equal(
                    new GameTermMatch("Planche tordue", "Twisted Plank"),
                    new GameTermMatch("Ferraille", "Scrap Metal"),
                    new GameTermMatch("Planche", "Plank"));
        }

        [Fact]
        public void Sans_accents_ni_apostrophe_typographique_et_dans_toute_langue()
        {
            GameTermMatcher.Find("ration d'eau et zementsack", Labels, "en")
                .Should().Equal(
                    new GameTermMatch("Ration d’eau", "Water Ration"),
                    new GameTermMatch("Zementsack", "Bag of Cement"));
        }

        [Fact]
        public void Mots_entiers_seulement_et_sans_terme_court()
        {
            // « pile » dans « empiler », « ei » dans « Seife » : aucun terme.
            GameTermMatcher.Find("Il faut empiler, ei, Seife", Labels, "fr").Should().BeEmpty();
        }

        [Fact]
        public void Mot_court_ecrit_exactement_sinon_ignore()
        {
            // « des » (article) n'est pas l'objet « Dés », ni « can » le verbe l'objet « Can » ; « Pile » écrit tel quel l'est.
            List<IDictionary<string, string>> labels = [.. Labels, Label("Dés", "Dice", "Dados", "Würfel"), Label("Boîte de conserve", "Can", "Lata", "Dose")];

            GameTermMatcher.Find("des zombies, I can go, une pile", labels, "fr").Should().BeEmpty();
            GameTermMatcher.Find("Dés et Pile", labels, "en").Should().Equal(new GameTermMatch("Dés", "Dice"), new GameTermMatch("Pile", "Battery"));
        }

        [Fact]
        public void Accents_decomposes_ligatures_et_retours_a_la_ligne()
        {
            List<IDictionary<string, string>> labels = [.. Labels, Label("Pile électrique", "Electric battery", "Pila eléctrica", "Elektrische Batterie")];

            GameTermMatcher.Find("Ration\nd'eau, pile e\u0301lectrique, Oeuf", labels, "en")
                .Should().Equal(
                    new GameTermMatch("Ration d’eau", "Water Ration"),
                    new GameTermMatch("Pile électrique", "Electric battery"),
                    new GameTermMatch("Œuf", "Egg"));
        }

        [Fact]
        public void Liens_mentions_et_emojis_ignores()
        {
            GameTermMatcher.Find("<@123> <:planche:456> https://x.fr/ferraille <#789>", Labels, "en").Should().BeEmpty();
        }

        [Fact]
        public void Terme_deja_dans_la_langue_cible_et_doublons_ecartes()
        {
            GameTermMatcher.Find("Water Ration, 😀 ferraille, Ferraille", Labels, "en")
                .Should().Equal(new GameTermMatch("Ferraille", "Scrap Metal"));
        }
    }
}
