using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Ghouls;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Services.Impl.Ghouls;
using System;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Ghouls
{
    public class GhoulRequestValidatorTests
    {
        [Fact]
        public void Un_repas_se_cumule_avec_devorer_ronger_et_la_protection()
        {
            var keys = GhoulRequestValidator.ValidateMeals(new[] { "hmeat", "devour", "corpse", "protection", "hmeat" });

            keys.Should().BeEquivalentTo("hmeat", "devour", "corpse", "protection");
        }

        [Theory]
        [InlineData("hmeat", "cadaver")]
        [InlineData("bone_meat", "hmeat")]
        [InlineData("steak")]
        public void Deux_repas_ou_un_repas_inconnu_sont_refuses(params string[] meals)
        {
            Action act = () => GhoulRequestValidator.ValidateMeals(meals);

            act.Should().Throw<MhoBadRequestException>();
        }

        [Theory]
        [InlineData(0, null)]
        [InlineData(366, null)]
        [InlineData(5, 4)]
        public void Une_goule_incoherente_est_refusee(int startDay, int? endDay)
        {
            Action act = () => GhoulRequestValidator.ValidateGhoul(new GhoulRequestDto { StartDay = startDay, EndDay = endDay });

            act.Should().Throw<MhoBadRequestException>();
        }

        [Fact]
        public void Une_goule_suivie_un_seul_jour_est_acceptee()
        {
            Action act = () => GhoulRequestValidator.ValidateGhoul(new GhoulRequestDto { StartDay = 5, EndDay = 5 });

            act.Should().NotThrow();
        }

        [Fact]
        public void Le_jour_de_chaos_est_facultatif_mais_borne()
        {
            Action empty = () => GhoulRequestValidator.ValidateSettings(new GhoulSettingsDto());
            Action invalid = () => GhoulRequestValidator.ValidateSettings(new GhoulSettingsDto { ChaosDay = 0 });

            empty.Should().NotThrow();
            invalid.Should().Throw<MhoBadRequestException>();
        }
    }
}
