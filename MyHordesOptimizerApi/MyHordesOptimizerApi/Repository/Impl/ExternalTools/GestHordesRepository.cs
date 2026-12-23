using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Configuration.Interfaces.ExternalTools;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.Citizen;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.MajCase;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Abstract;
using MyHordesOptimizerApi.Repository.Interfaces.ExternalTools;
using Newtonsoft.Json.Linq;
using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Repository.Impl.ExternalTools
{
    public class GestHordesRepository : AbstractWebApiRepositoryBase, IGestHordesRepository
    {
        public override string HttpClientName => nameof(GestHordesRepository);
        protected IUserInfoProvider UserKeyProvider { get; private set; }
        protected IGestHordesConfiguration GestHordesConfiguration { get; private set; }


        public GestHordesRepository(ILogger<GestHordesRepository> logger,
           IHttpClientFactory httpClientFactory,
           IUserInfoProvider userKeyProvider,
           IGestHordesConfiguration gestHordesConfiguration
           ) : base(logger, httpClientFactory)
        {
            UserKeyProvider = userKeyProvider;
            GestHordesConfiguration = gestHordesConfiguration;
        }

        public async Task UpdateGHZoneRegenAsync(string sessid, List<dynamic> cellToUpdate)
        {
            var majHeaders = new Dictionary<string, string>()
            {
                {"Cookie", $"gh_session_id={sessid}" },
            };
            majHeaders.Add("X-Requested-With", "XMLHttpRequest");
            majHeaders.Add("X-Source", "MyHordes Optimizer");
            foreach(var cell in cellToUpdate)
            {
                var cellAsJObject = cell as JObject;
                var body = cellAsJObject!.ToObject<Dictionary<string, object>>();
                await base.PostAsync<GestHordesUpdateCaseResponse>(url: $"{GestHordesConfiguration.Url}/{GestHordesConfiguration.MajCasePath}", body: body, customHeader: majHeaders, mediaTypeIn : "application/x-www-form-urlencoded");
            }
        }

        public async Task UpdateAsync(GestHordesMajScriptRequest? cell)
        {
            var customHeaders = new Dictionary<string, string>() { };
            customHeaders.Add("X-Source", "MyHordes Optimizer");
            var majUrl = $"{GestHordesConfiguration.Url}/{GestHordesConfiguration.MajPath}";
            // Gest'Hordes ne lit les relevés de case que dans un corps JSON
            if (cell != null)
            {
                cell.Key = UserKeyProvider.UserKey!;
                EnsureAccepted(await base.PostAsync<GestHordesMajResponse>(url: majUrl, body: cell, customHeader: customHeaders));
                return;
            }
            var majBody = new GestHordesMajRequest()
            {
                Key = UserKeyProvider.UserKey!
            };
            EnsureAccepted(await base.PostAsync<GestHordesMajResponse>(url: majUrl, body: majBody, customHeader: customHeaders, mediaTypeIn : "application/x-www-form-urlencoded"));
        }

        /// <summary>Gest'Hordes répond 200 même quand il refuse la mise à jour : seul `retour` le dit.</summary>
        private static void EnsureAccepted(GestHordesMajResponse? response)
        {
            if (response?.Retour != 1)
            {
                throw new MhoTechnicalException(PlayerMessages.ToolRefusedUpdate("Gest'Hordes", response?.Lib));
            }
        }


        public async Task UpdateCitizenAsync(GestHordesMajCitizenRequest ghUpdateCitizenRequest)
        {
            var customHeaders = new Dictionary<string, string>() { };
            customHeaders.Add("X-Source", "MyHordes Optimizer");
            await base.PostAsync<GestHordesMajResponse>(url: $"{GestHordesConfiguration.Url}/{GestHordesConfiguration.MajCitizenPath}", body: ghUpdateCitizenRequest, customHeader: customHeaders);
        }

        protected override void CustomizeHttpClient(HttpClient client)
        {
            base.CustomizeHttpClient(client);
        }

        public async Task UpdateCellItemAsync(GestHordesMajCaseRequestDto request)
        {
            request.UserKey = UserKeyProvider.UserKey!;
            var majUrl = $"{GestHordesConfiguration.Url}/{GestHordesConfiguration.MajCasePath}";
            var customHeaders = new Dictionary<string, string>() { };
            customHeaders.Add("X-Source", "MyHordes Optimizer");
            using var response = await base.PostAsync(url: majUrl, body: request, customHeaders: customHeaders);
        }
    }
}
