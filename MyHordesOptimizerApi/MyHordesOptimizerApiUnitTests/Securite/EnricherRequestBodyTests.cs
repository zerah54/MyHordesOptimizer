using System.Collections.Generic;
using System.IO;
using System.Text;
using FluentAssertions;
using Microsoft.AspNetCore.Http;
using MyHordesOptimizerApi.Serilog;
using Serilog;
using Serilog.Core;
using Serilog.Events;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Securite
{
    /// <summary>Attacher le corps à un log ne ferme plus le corps de la requête.</summary>
    public class EnricherRequestBodyTests
    {
        private sealed class ListSink : ILogEventSink
        {
            public List<LogEvent> Events { get; } = new();
            public void Emit(LogEvent logEvent) => Events.Add(logEvent);
        }

        [Fact]
        public void Le_corps_reste_lisible_apres_deux_logs()
        {
            const string body = "{\"townId\":7772}";
            var context = new DefaultHttpContext();
            context.Request.Method = "POST";
            context.Request.Path = "/externaltools/update/start";
            context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(body));
            var sink = new ListSink();
            var logger = new LoggerConfiguration()
                .Enrich.With(new MyHordesOptimizerEnricher(new HttpContextAccessor { HttpContext = context }))
                .WriteTo.Sink(sink)
                .CreateLogger();

            logger.Warning("premier");
            logger.Error("second");

            sink.Events.Should().HaveCount(2);
            sink.Events.Should().OnlyContain(logEvent => logEvent.Properties.ContainsKey("Body") && logEvent.Properties["Body"].ToString().Contains("7772"));
            context.Request.Body.CanRead.Should().BeTrue();
            new StreamReader(context.Request.Body).ReadToEnd().Should().Be(body);
        }
    }
}
