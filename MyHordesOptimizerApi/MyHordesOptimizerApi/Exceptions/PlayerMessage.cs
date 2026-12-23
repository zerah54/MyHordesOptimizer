using Microsoft.AspNetCore.Http;
using MyHordesOptimizerApi.Extensions;

namespace MyHordesOptimizerApi.Exceptions
{
    /// <summary>Message destiné au joueur, dans les quatre langues du jeu.</summary>
    public sealed record PlayerMessage(string Fr, string En, string De, string Es)
    {
        /// <summary>Texte dans la langue demandée par la requête.</summary>
        public string For(HttpRequest request) => In(request.PreferredLanguage());

        /// <summary>Texte dans une langue donnée ; anglais si elle n'est pas prise en charge.</summary>
        public string In(string language) => language switch
        {
            "fr" => Fr,
            "de" => De,
            "es" => Es,
            _ => En
        };
    }
}
