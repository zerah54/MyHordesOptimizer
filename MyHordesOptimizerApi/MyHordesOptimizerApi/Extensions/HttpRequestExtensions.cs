using Microsoft.AspNetCore.Http;
using System.Linq;

namespace MyHordesOptimizerApi.Extensions
{
    public static class HttpRequestExtensions
    {
        /// <summary>Première langue prise en charge parmi celles demandées (Accept-Language) ; anglais à défaut.</summary>
        public static string PreferredLanguage(this HttpRequest request)
        {
            return request.GetTypedHeaders().AcceptLanguage
                .OrderByDescending(language => language.Quality ?? 1)
                .Select(language => language.Value.ToString().Split('-')[0].ToLowerInvariant())
                .FirstOrDefault(language => language is "fr" or "en" or "de" or "es") ?? "en";
        }
    }
}
