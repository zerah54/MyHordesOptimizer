using System.Collections.Generic;
using System.Linq;
using Discord;
using FluentAssertions;
using MyHordesOptimizerApi.DiscordBot.Localization;
using MyHordesOptimizerApi.DiscordBot.Utility;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    public class ItemCardTests
    {
        private static Dictionary<string, string> L(string fr) => new() { ["fr"] = fr, ["en"] = fr + " (en)", ["es"] = fr + " (es)", ["de"] = fr + " (de)" };

        private static ItemDto Item(int id, string label) => new()
        {
            Id = id, Uid = label, Img = $"item/item_{id}.gif", Label = L(label),
            Category = new CategoryDto { Label = L("Divers") },
            Description = L("Rien de spécial."),
            Properties = [], Actions = []
        };

        private static ItemSummaryDto Summary(string label) => new() { Uid = label, Img = "", Label = L(label) };

        private static ItemRecipeDto Recipe(IEnumerable<(ItemDto Item, int Count)> components, IEnumerable<(ItemDto Item, double Probability)> results) => new()
        {
            Name = "r", Type = "Recipe::ManualAnywhere",
            Components = components.Select(c => new ItemComponentRecipeDto { Item = c.Item, Count = c.Count }).ToList(),
            Result = results.Select(r => new ItemResultDto { Item = r.Item, Probability = r.Probability }).ToList()
        };

        private static (string Body, List<(string Name, string Value)> Fields) Describe(ItemDto item,
            IEnumerable<ItemRecipeDto>? recipes = null, IEnumerable<MyHordesOptimizerRuinDto>? ruins = null)
            => ItemCard.Describe(item, recipes ?? [], ruins ?? [], BotTexts.Fr);

        private static string Field(ItemDto item, string name, IEnumerable<ItemRecipeDto>? recipes = null, IEnumerable<MyHordesOptimizerRuinDto>? ruins = null)
            => Describe(item, recipes, ruins).Fields.Should().ContainSingle(field => field.Name == name).Subject.Value;

        [Fact]
        public void Categorie_description_et_proprietes()
        {
            ItemDto item = Item(1, "Coffre-fort");
            item.Description = L("Un <em>gros</em> coffre.");
            item.IsHeaver = true;
            item.Deco = 3;
            item.Guard = 17;
            item.WatchImpact = -5;
            item.CatapultEffect = new CatapultEffectDto { Fate = CatapultFate.Transformed, MorphTarget = Summary("Débris métalliques") };

            Describe(item).Body.Should().Be(
                "-# Divers\nUn *gros* coffre.\n\n" +
                "Objet encombrant\nObjet de décoration (+3)\nDéfense : +17\nChances de survie en veille : -5 %\nCatapulte : → Débris métalliques");
        }

        [Fact]
        public void Recettes_dans_les_deux_sens_avec_quantites_et_probabilites()
        {
            ItemDto plank = Item(1, "Planche tordue");
            ItemDto water = Item(2, "Ration d’eau");
            ItemDto cement = Item(3, "Sac de ciment");
            ItemDto concrete = Item(4, "Pavés de béton");
            ItemDto other = Item(5, "Autre");

            string recipes = Field(cement, "Recettes", [
                Recipe([(water, 1), (cement, 2)], [(concrete, 1)]),
                Recipe([(plank, 1)], [(cement, 0.25), (other, 0.75)]),
                Recipe([(plank, 1)], [(other, 1)]),
            ]);

            recipes.Should().Be("Ration d’eau + 2 × Sac de ciment → Pavés de béton\nPlanche tordue → Sac de ciment (25 %) / Autre (75 %)");
        }

        [Fact]
        public void Listes_bornees()
        {
            ItemDto item = Item(1, "Planche");
            List<ItemRecipeDto> recipes = Enumerable.Range(10, 12).Select(id => Recipe([(item, 1)], [(Item(id, $"Objet {id}"), 1)])).ToList();

            string value = Field(item, "Recettes", recipes);

            value.Split('\n').Should().HaveCount(ItemCard.MaxListEntries + 1).And.EndWith("… et 4 autres");
        }

        [Fact]
        public void Fouille_et_batiments_tries_par_probabilite()
        {
            ItemDto item = Item(1, "Planche tordue");
            item.DropRateNotPraf = 0.1307;
            ItemDto otherItem = Item(2, "Autre");
            List<MyHordesOptimizerRuinDto> ruins =
            [
                new() { Label = L("Hangar"), Drops = [new ItemResultDto { Item = item, Probability = 0.05 }] },
                new() { Label = L("Scierie"), Drops = [new ItemResultDto { Item = item, Probability = 0.4 }] },
                new() { Label = L("Bunker"), Drops = [new ItemResultDto { Item = otherItem, Probability = 1 }] },
            ];

            Field(item, "Fréquence en fouille").Should().Be("13,07 % par fouille réussie sur une zone non épuisée");
            Field(item, "Bâtiments", ruins: ruins).Should().Be("Scierie (40 %)\nHangar (5 %)");
            Field(Item(3, "Rien"), "Fréquence en fouille").Should().Be("Introuvable en fouille");
        }

        [Fact]
        public void Ouverture_et_actions()
        {
            ItemDto item = Item(1, "Coffre-fort");
            item.OpenedWith = [Summary("Pied-de-biche"), Summary("Tournevis")];
            item.OpenApCost = 1;
            item.OpenSuccessRate = 0.05;
            item.Opens = [Summary("Boîte")];
            item.ActionEffects =
            [
                new ItemActionEffectsDto
                {
                    Kind = ItemActionKind.Open,
                    Outcomes =
                    [
                        new ActionOutcomeDto { Kind = ActionOutcomeKind.Consumed, Probability = 1 },
                        new ActionOutcomeDto { Kind = ActionOutcomeKind.Produced, Probability = 0.5, Item = Summary("Ceinture"), Quantity = 2 },
                        new ActionOutcomeDto { Kind = ActionOutcomeKind.Broken, Probability = 0.25 },
                    ]
                },
                new ItemActionEffectsDto
                {
                    Kind = ItemActionKind.Attack,
                    Outcomes = [new ActionOutcomeDto { Kind = ActionOutcomeKind.Kill, Probability = 1 }]
                },
            ];

            Field(item, "Ouverture").Should().Be("Ouvert par : Pied-de-biche / Tournevis\n1 PA, 5 % de réussite\nOuvre : Boîte");
            Field(item, "Ouvrir").Should().Be("2 × Ceinture (50 %)\nCassé (25 %)");
            Field(item, "Attaquer avec").Should().Be("tous les zombies");
        }

        [Fact]
        public void Ouverture_gratuite_et_sections_vides_absentes()
        {
            ItemDto item = Item(1, "Boîte");
            item.OpenedWith = [];

            (string _, List<(string Name, string Value)> fields) = Describe(item);

            fields.Select(field => field.Name).Should().Equal("Fréquence en fouille", "Ouverture");
            fields[1].Value.Should().Be("Peut être ouvert gratuitement");
        }

        [Fact]
        public void Objet_charge_tient_dans_la_carte_sans_troncature()
        {
            string longLabel = new('x', 40);
            ItemDto item = Item(1, longLabel);
            // Deux fois le pire objet réel (« Produits pharmaceutiques », ~1900 caractères mesurés le 2026-12-16).
            item.Description = L(new string('d', 400));
            item.OpenedWith = Enumerable.Range(0, 3).Select(_ => Summary(longLabel)).ToList();
            item.ActionEffects = new[] { ItemActionKind.Open, ItemActionKind.Attack }
                .Select(kind => new ItemActionEffectsDto
                {
                    Kind = kind,
                    Outcomes = Enumerable.Range(0, 20).Select(_ => new ActionOutcomeDto { Kind = ActionOutcomeKind.Produced, Probability = 0.123, Item = Summary(longLabel), Quantity = 2 }).ToList()
                }).ToList();
            List<ItemRecipeDto> recipes = Enumerable.Range(0, 20).Select(_ => Recipe([(item, 2), (Item(2, longLabel), 3)], [(Item(4, longLabel), 0.5)])).ToList();
            List<MyHordesOptimizerRuinDto> ruins = Enumerable.Range(0, 20).Select(_ => new MyHordesOptimizerRuinDto { Label = L(longLabel), Drops = [new ItemResultDto { Item = item, Probability = 0.1 }] }).ToList();

            MessageComponent card = ItemCard.Build(item, recipes, ruins, BotTexts.Fr);

            string text = string.Concat(((ContainerComponent)card.Components.Single()).Components
                .SelectMany(component => component is SectionComponent section ? section.Components : [component])
                .OfType<TextDisplayComponent>().Select(display => display.Content));
            text.Length.Should().BeLessThan(MhoCard.MaxTextLength);
        }

        [Fact]
        public void Vignette_et_lien_vers_la_fiche_du_site()
        {
            ItemDto item = Item(42, "Planche");
            item.Uid = "wood2_#00";
            MessageComponent card = ItemCard.Build(item, [], [], BotTexts.Fr);
            ContainerComponent container = (ContainerComponent)card.Components.Single();

            container.Components.OfType<SectionComponent>().Single().Accessory.Should().BeOfType<ThumbnailComponent>()
                .Which.Media.Url.Should().Be("https://myhordes-optimizer.web.app/img/hordes_img/item/item_42.gif");
            container.Components.OfType<ActionRowComponent>().Single().Components.OfType<ButtonComponent>().Single()
                .Url.Should().Be("https://myhordes-optimizer.web.app/wiki/items/wood2");
        }

        [Fact]
        public void Lien_vers_le_catalogue_pour_un_objet_sans_uid()
        {
            ItemDto item = Item(42, "Planche");
            item.Uid = null!;
            ContainerComponent container = (ContainerComponent)ItemCard.Build(item, [], [], BotTexts.Fr).Components.Single();

            container.Components.OfType<ActionRowComponent>().Single().Components.OfType<ButtonComponent>().Single()
                .Url.Should().Be("https://myhordes-optimizer.web.app/wiki/items");
        }

        [Theory]
        [InlineData("water_#00", "water")]
        [InlineData("kalach_#01", "kalach-01")]
        [InlineData("noodle_prints_#02", "noodle_prints-02")]
        public void Slug_de_la_fiche_comme_sur_le_site(string uid, string slug)
        {
            ItemCard.Slug(uid).Should().Be(slug);
        }

        [Theory]
        [InlineData("2", 2)]
        [InlineData("ration d'eau", 1)]
        [InlineData("water ration", 1)]
        [InlineData("planche", 3)]
        [InlineData("tordue", 3)]
        [InlineData("introuvable", null)]
        [InlineData("oeuf", 4)]
        [InlineData(" ", null)]
        public void Objet_par_id_libelle_exact_puis_partiel(string input, int? expectedId)
        {
            List<ItemDto> items = [Item(1, "Ration d’eau"), Item(2, "Planche"), Item(3, "Planche tordue"), Item(4, "Œuf")];
            items[0].Label["en"] = "Water Ration";
            items[1].Label["fr"] = "Planche tordue (copie)";

            (ItemCard.Find(items, input, MyHordesOptimizerApi.DiscordBot.Enums.Locales.Fr)?.Id).Should().Be(expectedId);
        }
    }
}
