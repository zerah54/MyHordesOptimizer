using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using FluentAssertions;
using Microsoft.Extensions.DependencyInjection;
using MyHordesOptimizerApi;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;
using MyHordesOptimizerApiIntegrationTests.ApplicationFactory;
using Xunit;

namespace MyHordesOptimizerApiIntegrationTests.Services
{
    public class AddonParamSetServiceTests : IClassFixture<MyHordesOptimizerApplicationFactory>
    {
        private readonly MyHordesOptimizerApplicationFactory _factory;

        public AddonParamSetServiceTests(MyHordesOptimizerApplicationFactory factory)
        {
            _factory = factory;
        }

        private (IAddonParamSetService service, int userId) NewFixture()
        {
            var scope = _factory.Services.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<MhoContext>();
            var service = scope.ServiceProvider.GetRequiredService<IAddonParamSetService>();
            var user = new User { IdUser = new Random().Next(1, int.MaxValue), Name = "set-" + Guid.NewGuid().ToString("N").Substring(0, 8) };
            context.Users.Add(user);
            context.SaveChanges();
            return (service, user.IdUser);
        }

        private const string StyleRules = "[{\"id\":\"r1\",\"tags\":[\"rp\"]}]";

        private IForumStyleSetService StyleService()
            => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IForumStyleSetService>();

        /// <summary>Service sur un contexte neuf : celui de la fixture garde les entités suivies telles qu'avant l'appel.</summary>
        private IAddonParamSetService ParamSetService()
            => _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IAddonParamSetService>();

        private static UpsertForumStyleSetRequestDto StyleReq(string name = "Rouge")
            => new() { Name = name, Rules = JsonDocument.Parse(StyleRules).RootElement };

        private static UpsertAddonParamSetRequestDto Req(string name = "Ville", Dictionary<string, bool>? parameters = null)
            => new() { Name = name, Parameters = parameters ?? new Dictionary<string, bool> { ["update_mho"] = true, ["display_map"] = false } };

        [Fact]
        public void Create_SetValide_LeRetrouveDansGetMine()
        {
            var (service, userId) = NewFixture();

            service.Create(userId, Req("  Ville  "));

            var set = service.GetMine(userId).Should().ContainSingle().Subject;
            set.Name.Should().Be("Ville");
            set.Parameters.Should().BeEquivalentTo(new Dictionary<string, bool> { ["update_mho"] = true, ["display_map"] = false });
        }

        [Theory]
        [InlineData("   ")]
        [InlineData("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa")]
        public void Create_NomInvalide_LeveBadRequest(string name)
        {
            var (service, userId) = NewFixture();

            System.Action act = () => service.Create(userId, Req(name));

            act.Should().Throw<MhoBadRequestException>();
        }

        [Theory]
        [InlineData("Update_MHO")]
        [InlineData("a-b")]
        [InlineData("")]
        public void Create_IdentifiantInvalide_LeveBadRequest(string key)
        {
            var (service, userId) = NewFixture();

            System.Action act = () => service.Create(userId, Req(parameters: new() { [key] = true }));

            act.Should().Throw<MhoBadRequestException>();
        }

        [Fact]
        public void Create_NomDejaPris_LeveConflict()
        {
            var (service, userId) = NewFixture();
            service.Create(userId, Req());

            System.Action act = () => service.Create(userId, Req());

            act.Should().Throw<MhoConflictException>();
        }

        [Fact]
        public void Create_AuDelaDeLaLimite_LeveConflict()
        {
            var (service, userId) = NewFixture();
            for (var i = 0; i < 30; i++) service.Create(userId, Req("s" + i));

            System.Action act = () => service.Create(userId, Req("s30"));

            act.Should().Throw<MhoConflictException>();
        }

        [Fact]
        public void Update_SetDUnAutre_LeveNotFound()
        {
            var (service, userId) = NewFixture();
            var (_, otherId) = NewFixture();
            var set = service.Create(userId, Req());

            System.Action act = () => service.Update(otherId, set.Id, Req("Autre"));

            act.Should().Throw<MhoNotFoundException>();
            service.GetMine(userId).Single().Name.Should().Be("Ville");
        }

        [Fact]
        public void Update_RemplaceNomEtOptions()
        {
            var (service, userId) = NewFixture();
            var set = service.Create(userId, Req());

            var updated = service.Update(userId, set.Id, Req("Désert", new() { ["update_mho"] = false }));

            updated.Name.Should().Be("Désert");
            updated.Parameters.Should().BeEquivalentTo(new Dictionary<string, bool> { ["update_mho"] = false });
        }

        [Fact]
        public void Delete_SetDUnAutre_LeveNotFound()
        {
            var (service, userId) = NewFixture();
            var (_, otherId) = NewFixture();
            var set = service.Create(userId, Req());

            System.Action act = () => service.Delete(otherId, set.Id);

            act.Should().Throw<MhoNotFoundException>();
            service.GetMine(userId).Should().HaveCount(1);
        }

        [Fact]
        public void Create_LienVersSetDeStylesDUnAutre_LeveNotFound()
        {
            var (service, userId) = NewFixture();
            var (_, otherId) = NewFixture();
            var styles = StyleService().Create(otherId, StyleReq());

            System.Action act = () => service.Create(userId, new UpsertAddonParamSetRequestDto { Name = "Ville", Parameters = new(), ForumStyleSetId = styles.Id });

            act.Should().Throw<MhoNotFoundException>();
        }

        [Fact]
        public void Update_LienVersSetDeStyles_EstRenvoye()
        {
            var (service, userId) = NewFixture();
            var styles = StyleService().Create(userId, StyleReq());
            var set = service.Create(userId, Req());

            service.Update(userId, set.Id, new UpsertAddonParamSetRequestDto { Name = "Ville", Parameters = set.Parameters, ForumStyleSetId = styles.Id });

            service.GetMine(userId).Single().ForumStyleSetId.Should().Be(styles.Id);
        }

        [Fact]
        public void SupprimerSetDeStyles_RetireLeLien()
        {
            var (service, userId) = NewFixture();
            var styles = StyleService().Create(userId, StyleReq());
            service.Create(userId, new UpsertAddonParamSetRequestDto { Name = "Ville", Parameters = new(), ForumStyleSetId = styles.Id });

            StyleService().Delete(userId, styles.Id);

            ParamSetService().GetMine(userId).Single().ForumStyleSetId.Should().BeNull();
        }

        [Theory]
        [InlineData("{}")]
        [InlineData("[1]")]
        public void CreateSetDeStyles_ReglesInvalides_LeveBadRequest(string rules)
        {
            var (_, userId) = NewFixture();

            System.Action act = () => StyleService().Create(userId, new UpsertForumStyleSetRequestDto { Name = "Rouge", Rules = JsonDocument.Parse(rules).RootElement });

            act.Should().Throw<MhoBadRequestException>();
        }

        [Fact]
        public void CreateSetDeStyles_RendLesReglesTellesQuelles()
        {
            var (_, userId) = NewFixture();

            StyleService().Create(userId, StyleReq());

            StyleService().GetMine(userId).Single().Rules.GetRawText().Should().Be(StyleRules);
        }

        [Fact]
        public void Delete_SetPossede_LeRetire()
        {
            var (service, userId) = NewFixture();
            var set = service.Create(userId, Req());

            service.Delete(userId, set.Id);

            service.GetMine(userId).Should().BeEmpty();
        }
    }
}
