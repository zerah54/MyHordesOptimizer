using System;
using System.Collections.Generic;
using System.Linq;
using System.Net;
using System.Reflection;
using AutoMapper;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi.Controllers.ActionFillters;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Exception;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.MappingProfiles.Exceptions;
using MyHordesOptimizerApiUnitTests.DiscordBot;

namespace MyHordesOptimizerApiUnitTests.Controllers
{
    public class ApiExceptionFilterTests
    {
        private static ObjectResult Run(Exception exception, string? acceptLanguage = "fr", ILogger<ApiExceptionFilter>? logger = null)
        {
            var mapper = new MapperConfiguration(cfg => cfg.AddProfile<ExceptionMappingProfile>(), NullLoggerFactory.Instance).CreateMapper();
            var filter = new ApiExceptionFilter(logger ?? NullLogger<ApiExceptionFilter>.Instance, mapper);
            var httpContext = new DefaultHttpContext();
            if (acceptLanguage is not null)
            {
                httpContext.Request.Headers.AcceptLanguage = acceptLanguage;
            }
            var context = new ExceptionContext(
                new ActionContext(httpContext, new RouteData(), new ActionDescriptor()),
                new List<IFilterMetadata>())
            { Exception = exception };
            filter.OnException(context);
            return (ObjectResult)context.Result!;
        }

        public static TheoryData<Exception, int> TechnicalExceptions => new()
        {
            { new MhoBadRequestException("détail 123"), 400 },
            { new MhoForbiddenException("détail 123"), 403 },
            { new MhoNotFoundException("détail 123"), 404 },
            { new MhoConflictException("détail 123"), 409 },
            { new MhoLockedException(123), 423 },
            { new MyHordesApiException("détail 123", HttpStatusCode.BadRequest), 400 },
            { new WebApiException("détail 123", "<html>123</html>", HttpStatusCode.BadGateway, null), 424 }
        };

        [Theory]
        [MemberData(nameof(TechnicalExceptions))]
        public void OnException_SansMessageJoueur_RendUnMessageGeneralTraduitSansLeDetail(Exception exception, int status)
        {
            var results = new[] { "fr", "en", "de", "es" }.Select(language => Run(exception, language)).ToList();

            results.Should().OnlyContain(result => result.StatusCode == status);
            results.Select(result => result.Value.Should().BeOfType<string>().Subject).Should().OnlyHaveUniqueItems()
                .And.OnlyContain(message => message.Length > 0 && !message.Contains("123"));
        }

        [Fact]
        public void OnException_SansMessageJoueur_JournaliseLeDetail()
        {
            var logger = new CapturingLogger<ApiExceptionFilter>();

            Run(new MhoForbiddenException("détail 123"), logger: logger);

            logger.Entries.Should().ContainSingle(entry => entry.Level == LogLevel.Warning && entry.Message.Contains("détail 123"));
        }

        [Theory]
        [InlineData("fr-FR,fr;q=0.9,en;q=0.8", "Ce nom est déjà utilisé.")]
        [InlineData("de", "Dieser Name wird bereits verwendet.")]
        [InlineData("es", "Este nombre ya está en uso.")]
        [InlineData("en", "This name is already in use.")]
        [InlineData("it", "This name is already in use.")]
        [InlineData(null, "This name is already in use.")]
        public void OnException_AvecMessageJoueur_LeRendDansLaLangueDemandee(string? acceptLanguage, string expected)
        {
            var result = Run(new MhoConflictException("Un thème porte déjà ce nom.", PlayerMessages.NameTaken), acceptLanguage);

            result.StatusCode.Should().Be(409);
            result.Value.Should().Be(expected);
        }

        [Fact]
        public void OnException_MhoTechnicalException_Repond400AvecMessageJoueurEt500Sans()
        {
            var known = Run(new MhoTechnicalException("détail 123", PlayerMessages.PastDay), "en");
            var unknown = Run(new MhoTechnicalException("détail 123"), "en");

            known.StatusCode.Should().Be(400);
            known.Value.Should().Be("This day is over: it can no longer be edited.");
            unknown.StatusCode.Should().Be(500);
            unknown.Value.Should().BeNull();
        }

        [Fact]
        public void OnException_MhoFunctionalException_TraduitLeMessageDuDto()
        {
            var result = Run(new MhoFunctionalException(PlayerMessages.DeadCitizen("Alice"), FunctionErrorCode.DeadCitizen), "en");

            result.StatusCode.Should().Be(200);
            result.Value.Should().BeOfType<ExceptionDto>().Which.Message.Should().Be("Citizen Alice is dead!");
        }

        /// <summary>Chaque message reprend ses valeurs (nombre, nom) dans les quatre langues.</summary>
        [Fact]
        public void PlayerMessages_SontCompletsDansLesQuatreLangues()
        {
            var fields = typeof(PlayerMessages).GetFields(BindingFlags.Public | BindingFlags.Static).Select(field => (PlayerMessage)field.GetValue(null)!).ToList();
            var methods = typeof(PlayerMessages).GetMethods(BindingFlags.Public | BindingFlags.Static | BindingFlags.DeclaredOnly)
                .Where(method => method.ReturnType == typeof(PlayerMessage) && method.Name is not (nameof(PlayerMessages.ForStatus) or nameof(PlayerMessages.ForToolFailure))).ToList();

            fields.Should().NotBeEmpty();
            methods.Should().NotBeEmpty();
            foreach (var message in fields)
            {
                new[] { message.Fr, message.En, message.De, message.Es }.Should().OnlyContain(text => !string.IsNullOrWhiteSpace(text)).And.OnlyHaveUniqueItems();
            }
            foreach (var method in methods)
            {
                var arguments = method.GetParameters().Select((parameter, index) => parameter.ParameterType == typeof(string) ? (object)$"v{index}v" : 7000 + index).ToArray();
                var message = (PlayerMessage)method.Invoke(null, arguments)!;
                foreach (var text in new[] { message.Fr, message.En, message.De, message.Es })
                {
                    text.Should().ContainAll(arguments.Select(argument => argument.ToString()!), "{0}", method.Name);
                }
            }
        }
    }
}
