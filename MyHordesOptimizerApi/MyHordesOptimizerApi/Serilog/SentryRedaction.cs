using Sentry;
using Sentry.Protocol;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Serilog
{
    /// <summary>
    /// Passe tout ce qui part vers Sentry par <see cref="LogRedaction"/> : URL et query de la requête,
    /// en-têtes, message, exceptions, extras et fils d'Ariane (dont les appels HTTP sortants, qui portent la clé joueur).
    /// </summary>
    public static class SentryRedaction
    {
        public static SentryEvent RedactEvent(SentryEvent sentryEvent, SentryHint hint)
        {
            SentryRequest request = sentryEvent.Request;
            request.Url = LogRedaction.Redact(request.Url);
            request.QueryString = LogRedaction.Redact(request.QueryString);
            foreach (string header in request.Headers.Keys.ToList())
            {
                request.Headers[header] = LogRedaction.Redact(request.Headers[header])!;
            }

            if (sentryEvent.Message is not null)
            {
                sentryEvent.Message.Message = LogRedaction.Redact(sentryEvent.Message.Message);
                sentryEvent.Message.Formatted = LogRedaction.Redact(sentryEvent.Message.Formatted);
            }

            foreach (SentryException exception in sentryEvent.SentryExceptions ?? Enumerable.Empty<SentryException>())
            {
                exception.Value = LogRedaction.Redact(exception.Value);
            }

            foreach (KeyValuePair<string, object?> extra in sentryEvent.Extra.ToList())
            {
                if (extra.Value is string text)
                {
                    sentryEvent.SetExtra(extra.Key, LogRedaction.Redact(text));
                }
            }

            return sentryEvent;
        }

        public static Breadcrumb RedactBreadcrumb(Breadcrumb breadcrumb, SentryHint hint)
        {
            Dictionary<string, string>? data = breadcrumb.Data?.ToDictionary(entry => entry.Key, entry => LogRedaction.Redact(entry.Value)!);
            return new Breadcrumb(LogRedaction.Redact(breadcrumb.Message), breadcrumb.Type, data, breadcrumb.Category, breadcrumb.Level);
        }
    }
}
