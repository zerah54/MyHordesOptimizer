using System;
using System.Collections.Generic;
using FluentAssertions;
using MyHordesOptimizerApi.Serilog;
using Sentry;
using Sentry.Protocol;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Securite
{
    /// <summary>Rien de ce qui part vers Sentry ne doit porter une clé joueur ou un jeton en clair.</summary>
    public class SentryRedactionTests
    {
        private const string Jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl";

        [Fact]
        public void Evenement_masque_url_query_entetes_message_et_extras()
        {
            var sentryEvent = new SentryEvent(new InvalidOperationException("appel échoué : userkey=USERSECRET"))
            {
                Message = new SentryMessage { Message = "Échec pour userKey=USERSECRET", Formatted = "Échec pour userKey=USERSECRET" }
            };
            sentryEvent.Request.Url = "https://api.myhordesoptimizer.fr/Fetcher/Me?userKey=USERSECRET&townId=12";
            sentryEvent.Request.QueryString = "?userKey=USERSECRET&townId=12";
            sentryEvent.Request.Headers["Authorization"] = $"Bearer {Jwt}";
            sentryEvent.Request.Headers["Mho-Token"] = Jwt;
            sentryEvent.SetExtra("HttpRequestUrl", "https://myhord.es/api/x/json/me?appkey=APPSECRET");
            sentryEvent.SetExtra("TownId", 12);
            sentryEvent.SentryExceptions = new[] { new SentryException { Type = "System.InvalidOperationException", Value = "appel échoué : userkey=USERSECRET" } };

            var redacted = SentryRedaction.RedactEvent(sentryEvent, new SentryHint());

            redacted.Request.Url.Should().Be("https://api.myhordesoptimizer.fr/Fetcher/Me?userKey=***&townId=12");
            redacted.Request.QueryString.Should().Be("?userKey=***&townId=12");
            redacted.Request.Headers["Authorization"].Should().NotContain(Jwt);
            redacted.Request.Headers["Mho-Token"].Should().Be("***");
            redacted.Message!.Message.Should().Be("Échec pour userKey=***");
            redacted.Message.Formatted.Should().Be("Échec pour userKey=***");
            redacted.Extra["HttpRequestUrl"].Should().Be("https://myhord.es/api/x/json/me?appkey=***");
            redacted.Extra["TownId"].Should().Be(12);
            redacted.SentryExceptions.Should().ContainSingle().Which.Value.Should().Be("appel échoué : userkey=***");
        }

        [Fact]
        public void FilDAriane_masque_le_message_et_l_url_d_un_appel_sortant()
        {
            var breadcrumb = new Breadcrumb(
                "GET https://myhord.es/api/x/json/me?userkey=USERSECRET",
                "http",
                new Dictionary<string, string> { ["url"] = "https://myhord.es/api/x/json/me?userkey=USERSECRET", ["method"] = "GET" },
                "http.client",
                BreadcrumbLevel.Info);

            var redacted = SentryRedaction.RedactBreadcrumb(breadcrumb, new SentryHint());

            redacted.Message.Should().Be("GET https://myhord.es/api/x/json/me?userkey=***");
            redacted.Data!["url"].Should().Be("https://myhord.es/api/x/json/me?userkey=***");
            redacted.Data["method"].Should().Be("GET");
            redacted.Type.Should().Be("http");
            redacted.Category.Should().Be("http.client");
            redacted.Level.Should().Be(BreadcrumbLevel.Info);
        }
    }
}
