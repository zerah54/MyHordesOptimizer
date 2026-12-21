using Microsoft.AspNetCore.Http;
using MyHordesOptimizerApi.Providers.Interfaces;
using Serilog.Core;
using Serilog.Events;
using System;
using System.IO;
using System.Text.RegularExpressions;

namespace MyHordesOptimizerApi.Serilog
{
    public class MyHordesOptimizerEnricher : ILogEventEnricher
    {
        private const string LoggedBodyItemKey = "Mho.LoggedRequestBody";

        protected readonly IHttpContextAccessor HttpContextAccessor;

        public MyHordesOptimizerEnricher(IHttpContextAccessor httpContextAccessor)
        {
            HttpContextAccessor = httpContextAccessor;
        }

        public void Enrich(LogEvent logEvent, ILogEventPropertyFactory factory)
        {
            if (HttpContextAccessor.HttpContext != null)
            {
                var mhoAddonVersion = HttpContextAccessor.HttpContext.Request.Headers[IMhoHeadersProvider.Mho_Addon_Version_Header_Name].ToString();
                var mhoOrigin = HttpContextAccessor.HttpContext.Request.Headers[IMhoHeadersProvider.Mho_Origin_Header_Name].ToString();
                var mhoAddonVersionProperty = factory.CreateProperty("MhoAddonVersion", mhoAddonVersion);
                var mhoOriginProperty = factory.CreateProperty("MhoOrigin", mhoOrigin);
                logEvent.AddPropertyIfAbsent(mhoAddonVersionProperty);
                logEvent.AddPropertyIfAbsent(mhoOriginProperty);

                var query = new QueryString(LogRedaction.Redact(HttpContextAccessor.HttpContext.Request.QueryString.Value));
                var queryProperty = factory.CreateProperty("Query", query);
                logEvent.AddPropertyIfAbsent(queryProperty);

                if ((logEvent.Level == LogEventLevel.Warning || logEvent.Level == LogEventLevel.Error) && !CarriesSeeds(HttpContextAccessor.HttpContext.Request))
                {
                    var requestBody = GetRedactedBody(HttpContextAccessor.HttpContext);
                    if (requestBody != null)
                    {
                        var bodyProperty = factory.CreateProperty("Body", requestBody);
                        logEvent.AddPropertyIfAbsent(bodyProperty);
                    }
                }
            }
        }

        /// <summary>
        /// Corps de la requête, compacté et masqué, lu une seule fois par requête puis mis en cache dans
        /// HttpContext.Items. Le lecteur laisse le flux ouvert : le fermer rendait le corps illisible pour
        /// la suite de la requête (logs suivants compris).
        /// </summary>
        private static string? GetRedactedBody(HttpContext httpContext)
        {
            lock (httpContext.Items)
            {
                if (httpContext.Items.TryGetValue(LoggedBodyItemKey, out var cached))
                {
                    return cached as string;
                }
                string? requestBody = null;
                try
                {
                    var request = httpContext.Request;
                    request.Body.Position = 0;
                    using var streamReader = new StreamReader(request.Body, leaveOpen: true);
                    var rawBody = streamReader.ReadToEndAsync().GetAwaiter().GetResult();
                    request.Body.Position = 0;
                    requestBody = LogRedaction.Redact(Regex.Replace(rawBody, @"\s+|\\n|\\r", string.Empty));
                }
                catch (Exception)
                {
                    // Corps non rembobinable ou requête terminée : le log part sans le corps.
                }
                httpContext.Items[LoggedBodyItemKey] = requestBody;
                return requestBody;
            }
        }

        /// <summary>Le corps de POST AttaqueEstimation/Refinement porte des seeds d'estimation : jamais journalisé.</summary>
        private static bool CarriesSeeds(HttpRequest request) =>
            HttpMethods.IsPost(request.Method) && request.Path.Value?.Contains("/Refinement", StringComparison.OrdinalIgnoreCase) == true;
    }
}
