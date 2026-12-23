using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Configuration;
using MyHordesOptimizerApi.Attributes;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Providers.Interfaces;
using System;
using System.Text.RegularExpressions;

namespace MyHordesOptimizerApi.Controllers.ActionFillters
{
    public class MhoHeaderActionFilter : IActionFilter
    {
        protected readonly IMhoHeadersProvider MhoHeaderProvider;
        protected readonly IConfiguration Configuration;

        public MhoHeaderActionFilter(IMhoHeadersProvider mhoHeaderProvider, IConfiguration configuration)
        {
            MhoHeaderProvider = mhoHeaderProvider;
            Configuration = configuration;
        }

        public void OnActionExecuting(ActionExecutingContext context)
        {
            var controllerActionDescription = context.ActionDescriptor as ControllerActionDescriptor;
            if (controllerActionDescription != null &&
                controllerActionDescription.MethodInfo.IsDefined(typeof(AllowExternalAccessAttribute), inherit: true))
            {
                MhoHeaderProvider.MhoOrigin = IMhoHeadersProvider.Mho_Allowed_Origin;

                return;
            }

            // 1. Récupération et stockage des en-têtes
            context.HttpContext.Request.Headers.TryGetValue(IMhoHeadersProvider.Mho_Origin_Header_Name, out var origin);
            context.HttpContext.Request.Headers.TryGetValue(IMhoHeadersProvider.Mho_Addon_Version_Header_Name, out var addon_version);

            MhoHeaderProvider.MhoOrigin = origin;
            MhoHeaderProvider.MhoAddonVersion = addon_version;

            // 2. VÉRIFICATION GLOBALE
            // Bloque si l'origine est manquante, ou si c'est l'addon mais sans sa version
            if (MhoHeaderProvider.MhoOrigin == null || (MhoHeaderProvider.MhoOrigin == IMhoHeadersProvider.Mho_Addon_Origin && MhoHeaderProvider.MhoAddonVersion == null))
            {
                context.Result = new BadRequestObjectResult("No Mho-Origin or Mho-Origin is 'addon' without Mho-Addon-Version");
                return;
            }

            // 3. PASSE-DROIT
            // Si l'origine est de confiance, on valide la requête immédiatement sans checker la suite
            if (MhoHeaderProvider.MhoOrigin == IMhoHeadersProvider.Mho_Site_Origin // Website
                || MhoHeaderProvider.MhoOrigin == IMhoHeadersProvider.Mho_Allowed_Origin // Exceptions
                || MhoHeaderProvider.MhoOrigin == IMhoHeadersProvider.Mho_ZenHordes_Origin // ZenHordes
                || MhoHeaderProvider.MhoOrigin == IMhoHeadersProvider.Mho_GhUpdater_Origin) // GH Updater
            {
                return;
            }

            // 4. VÉRIFICATION DE LA VERSION MINIMALE (Uniquement si configurée)
            // L'addon affiche ces refus tels quels au joueur : texte simple, sans HTML.
            var controllerName = context.Controller.GetType().Name;
            var methodName = controllerActionDescription?.ActionName;
            var expectedAddonVersion = Configuration.GetValue<string>($"MhoVersionControl:{controllerName}:{methodName}");

            if (expectedAddonVersion != null)
            {
                try
                {
                    var incomingAddonVersionMatch = Regex.Matches(addon_version!, @"\d+");
                    if (incomingAddonVersionMatch.Count != 3)
                    {
                        context.Result = new BadRequestObjectResult(UnreadableVersionMessage(context.HttpContext.Request.PreferredLanguage()));
                        return;
                    }

                    var incomingVersionVersion = new Version(addon_version!);
                    var expectedVersionVersion = new Version(expectedAddonVersion);

                    var result = expectedVersionVersion.CompareTo(incomingVersionVersion);
                    if (result > 0)
                    {
                        context.Result = new BadRequestObjectResult(OutdatedVersionMessage(context.HttpContext.Request.PreferredLanguage(), addon_version!, expectedAddonVersion));
                        return;
                    }
                }
                catch (Exception e)
                {
                    context.Result = new BadRequestObjectResult($"Error while verifying version (incoming : {addon_version}, expected {expectedAddonVersion}) for Controller {controllerName} and method {methodName} : {e.Message}");
                }
            }
        }

        private static string UnreadableVersionMessage(string language) => language switch
        {
            "fr" => "Version de MyHordes Optimizer illisible : rechargez la page.",
            "de" => "Die Version von MyHordes Optimizer konnte nicht gelesen werden: Laden Sie die Seite neu.",
            "es" => "No se puede leer la versión de MyHordes Optimizer: recargue la página.",
            _ => "Unable to read the MyHordes Optimizer version: reload the page."
        };

        private static string OutdatedVersionMessage(string language, string current, string expected) => language switch
        {
            "fr" => $"Votre version de MyHordes Optimizer ({current}) est trop ancienne, il faut au moins la {expected} : mettez-la à jour, puis rechargez la page. Sur Firefox, la mise à jour attend peut-être votre accord dans about:addons.",
            "de" => $"Ihre Version von MyHordes Optimizer ({current}) ist zu alt, mindestens {expected} ist erforderlich: Aktualisieren Sie sie und laden Sie dann die Seite neu. In Firefox wartet das Update möglicherweise auf Ihre Zustimmung unter about:addons.",
            "es" => $"Su versión de MyHordes Optimizer ({current}) es demasiado antigua, se necesita al menos la {expected}: actualícela y luego recargue la página. En Firefox, es posible que la actualización esté esperando su autorización en about:addons.",
            _ => $"Your MyHordes Optimizer version ({current}) is too old, {expected} or later is required: update it, then reload the page. On Firefox, the update may be waiting for your approval in about:addons."
        };

        public void OnActionExecuted(ActionExecutedContext context)
        {
            // our code after action executes
        }

    }
}
