using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using MyHordesOptimizerApi.Controllers.ActionFillters;
using MyHordesOptimizerApi.Providers.Impl;
using System.Collections.Generic;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Securite
{
    /// <summary>Les origines de confiance passent sans contrôle de version minimale de l'addon ; toute autre origine y est soumise.</summary>
    public class MhoHeaderActionFilterTests
    {
        private sealed class FakeController
        {
            public void Act() { }
        }

        private static ActionExecutingContext Execute(string origin, string version = "1.0.0", string? acceptLanguage = null)
        {
            var httpContext = new DefaultHttpContext();
            httpContext.Request.Headers["Mho-Origin"] = origin;
            httpContext.Request.Headers["Mho-Addon-Version"] = version;
            httpContext.Request.Headers.AcceptLanguage = acceptLanguage;

            var descriptor = new ControllerActionDescriptor
            {
                ActionName = "Act",
                MethodInfo = typeof(FakeController).GetMethod(nameof(FakeController.Act))!
            };
            var context = new ActionExecutingContext(
                new ActionContext(httpContext, new RouteData(), descriptor),
                new List<IFilterMetadata>(),
                new Dictionary<string, object?>(),
                new FakeController());

            var configuration = new ConfigurationBuilder()
                .AddInMemoryCollection(new Dictionary<string, string?> { ["MhoVersionControl:FakeController:Act"] = "99.0.0" })
                .Build();

            new MhoHeaderActionFilter(new MhoHeadersProvider(), configuration).OnActionExecuting(context);
            return context;
        }

        [Theory]
        [InlineData("website")]
        [InlineData("zen-hordes")]
        [InlineData("gh-updater")]
        public void OnActionExecuting_OrigineDeConfiance_PasseSansControleDeVersion(string origin)
        {
            Execute(origin).Result.Should().BeNull();
        }

        [Fact]
        public void OnActionExecuting_OrigineInconnue_EstSoumiseAuControleDeVersion()
        {
            Execute("autre").Result.Should().BeOfType<BadRequestObjectResult>();
        }

        [Theory]
        [InlineData("fr-FR,fr;q=0.9,en;q=0.8", "trop ancienne")]
        [InlineData("en-US,en;q=0.9", "too old")]
        [InlineData("de-AT,de;q=0.9,en;q=0.8", "zu alt")]
        [InlineData("es-ES,es;q=0.9", "demasiado antigua")]
        [InlineData("en;q=0.5,de;q=0.9", "zu alt")]
        [InlineData("it-IT,it;q=0.9,es;q=0.8", "demasiado antigua")]
        [InlineData("it", "too old")]
        [InlineData("*", "too old")]
        [InlineData("pas;une=langue;;", "too old")]
        [InlineData(null, "too old")]
        public void OnActionExecuting_VersionTropAncienne_ExpliqueDansLaLangueDuNavigateur(string? acceptLanguage, string expected)
        {
            var message = Execute("mho-addon", acceptLanguage: acceptLanguage).Result.Should().BeOfType<BadRequestObjectResult>().Which.Value.Should().BeOfType<string>().Which;

            message.Should().ContainAll("1.0.0", "99.0.0", "about:addons", expected).And.NotContain("FakeController");
        }

        [Theory]
        [InlineData("fr", "rechargez la page")]
        [InlineData("en", "reload the page")]
        [InlineData("de", "Laden Sie die Seite neu")]
        [InlineData("es", "recargue la página")]
        public void OnActionExecuting_VersionIllisible_DemandeDeRechargerLaPage(string acceptLanguage, string expected)
        {
            var message = Execute("mho-addon", "undefined", acceptLanguage).Result.Should().BeOfType<BadRequestObjectResult>().Which.Value.Should().BeOfType<string>().Which;

            message.Should().Contain(expected).And.NotContain("undefined");
        }
    }
}
