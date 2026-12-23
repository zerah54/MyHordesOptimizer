using Common.Core.Repository.Interfaces;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Serilog;
using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Mime;
using System.Text;
using System.Threading.Tasks;
using System.Web;

namespace MyHordesOptimizerApi.Repository.Abstract
{
    public abstract class AbstractWebApiRepositoryBase : IWebApiRepository
    {
        protected ILogger<AbstractWebApiRepositoryBase> Logger { get; set; }

        protected IHttpClientFactory HttpClientFactory { get; private set; }

        public abstract string HttpClientName { get; }

        protected AbstractWebApiRepositoryBase(ILogger<AbstractWebApiRepositoryBase> logger, IHttpClientFactory httpClientFactory)
        {
            Logger = logger;
            HttpClientFactory = httpClientFactory;
        }

        // Appels asynchrones de bout en bout : l'attente d'une réponse distante (jusqu'au délai du client)
        // ne bloque plus de thread du pool.

        #region Post

        public async Task<TResult> PostAsync<TResult>(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeader = null,
            string mediaTypeIn = MediaTypeNames.Application.Json,
            string? mediaTypeOut = null)
        {
            using var response = await PostAsync(url: url,
                body: body,
                ensureStatusCode: ensureStatusCode,
                customHeaders: customHeader,
                mediaTypeIn: mediaTypeIn);
            var stringResult = await response.Content.ReadAsStringAsync();
            return GetResult<TResult>(mediaTypeOut, stringResult);
        }

        public Task<HttpResponseMessage> PostAsync(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            string mediaTypeIn = MediaTypeNames.Application.Json)
        {
            return SendAsync("POST", url, ensureStatusCode, customHeaders,
                client => client.PostAsync(url, GenerateContent(mediaTypeIn, body)));
        }

        #endregion

        #region Patch

        public async Task<TResult> PatchAsync<TResult>(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeader = null,
            string mediaTypeIn = MediaTypeNames.Application.Json,
            string? mediaTypeOut = null)
        {
            using var response = await PatchAsync(url: url,
                body: body,
                ensureStatusCode: ensureStatusCode,
                customHeaders: customHeader,
                mediaTypeIn: mediaTypeIn);
            var stringResult = await response.Content.ReadAsStringAsync();
            return GetResult<TResult>(mediaTypeOut, stringResult);
        }

        public Task<HttpResponseMessage> PatchAsync(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            string mediaTypeIn = MediaTypeNames.Application.Json)
        {
            return SendAsync("PATCH", url, ensureStatusCode, customHeaders,
                client => client.PatchAsync(url, GenerateContent(mediaTypeIn, body)));
        }

        #endregion

        #region Put

        public async Task<TResult> PutAsync<TResult>(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            string mediaTypeIn = MediaTypeNames.Application.Json,
            string? mediaTypeOut = null)
        {
            using var response = await PutAsync(url: url,
               body: body,
               ensureStatusCode: ensureStatusCode,
               customHeaders: customHeaders,
               mediaTypeIn: mediaTypeIn);
            var stringResult = await response.Content.ReadAsStringAsync();
            return GetResult<TResult>(mediaTypeOut, stringResult);
        }

        public Task<HttpResponseMessage> PutAsync(string url,
            object? body,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            string mediaTypeIn = MediaTypeNames.Application.Json)
        {
            return SendAsync("PUT", url, ensureStatusCode, customHeaders,
                client => client.PutAsync(url, GenerateContent(mediaTypeIn, body)));
        }

        #endregion


        #region Get

        public async Task<TResult> GetAsync<TResult>(string url,
            Dictionary<string, string>? parameters = null,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            string? mediaTypeOut = null,
            TimeSpan? timeout = null)
        {
            using var response = await GetAsync(url: url,
              parameters: parameters,
              ensureStatusCode: ensureStatusCode,
              customHeaders: customHeaders,
              timeout: timeout);
            var stringResult = await response.Content.ReadAsStringAsync();
            return GetResult<TResult>(mediaTypeOut, stringResult);
        }

        public Task<HttpResponseMessage> GetAsync(string url,
            Dictionary<string, string>? parameters = null,
            bool ensureStatusCode = true,
            Dictionary<string, string>? customHeaders = null,
            TimeSpan? timeout = null)
        {
            var query = parameters != null ? QueryHelpers.AddQueryString(url, parameters!) : url;
            return SendAsync("GET", url, ensureStatusCode, customHeaders, client => client.GetAsync(query), timeout);
        }

        #endregion

        private async Task<HttpResponseMessage> SendAsync(string verb,
            string url,
            bool ensureStatusCode,
            Dictionary<string, string>? customHeaders,
            Func<HttpClient, Task<HttpResponseMessage>> send,
            TimeSpan? timeout = null)
        {
            try
            {
                var client = CreateClient();
                if (timeout.HasValue)
                {
                    client.Timeout = timeout.Value;
                }
                AddCustomHeaders(client, customHeaders);
                Logger.LogDebug("{Verb} call initiated [HttpRequestUrl={HttpRequestUrl}]", verb, LogRedaction.Redact(url));
                var response = await send(client);
                Logger.LogDebug("{Verb} call completed [HttpRequestUrl={HttpRequestUrl}] [HttpResponseStatus={HttpResponseStatus}]", verb, LogRedaction.Redact(url), response.StatusCode);

                if (ensureStatusCode)
                {
                    try
                    {
                        await response.EnsureSuccessStatusCodeEnrichedAsync();
                    }
                    catch
                    {
                        response.Dispose();
                        throw;
                    }
                }

                return response;
            }
            catch (TaskCanceledException e)
            {
                var uri = new Uri(url);
                throw new MhoTechnicalException($"Timeout sur l'appel {verb} à l'url {uri.GetLeftPart(UriPartial.Path)} : {e.Message}", e);
            }
        }

        protected virtual void AddCustomHeaders(HttpClient client, Dictionary<string, string>? customHeaders = null)
        {
            if (customHeaders != null)
            {
                foreach (var header in customHeaders)
                {
                    client.DefaultRequestHeaders.Add(header.Key, header.Value);
                }
            }
        }

        #region Utility 

        protected HttpClient CreateClient()
        {
            if (string.IsNullOrWhiteSpace(HttpClientName))
                return HttpClientFactory.CreateClient();

            var client = HttpClientFactory.CreateClient(HttpClientName);
            CustomizeHttpClient(client);
            return client;
        }

        protected virtual void CustomizeHttpClient(HttpClient client)
        {
            // Do nothing here
        }

        protected string AddParameterToQuery(string url, string parameterKey, object parameterValue)
        {
            var uriBulder = new UriBuilder(url);
            var query = HttpUtility.ParseQueryString(uriBulder.Query);
            query[parameterKey] = parameterValue.ToString();
            uriBulder.Query = query.ToString();
            return uriBulder.ToString();
        }


        protected virtual TResult GetResult<TResult>(string? mediaTypeOut, string stringResult)
        {
            switch (mediaTypeOut)
            {
                case MediaTypeNames.Application.Json:
                    return stringResult.FromJson<TResult>();
                case MediaTypeNames.Application.Xml:
                    return stringResult.FromXml<TResult>();
                default:
                    return stringResult.FromJson<TResult>();
            }
        }

        private HttpContent GenerateContent(string mediaTypeName, object? body)
        {
            switch (mediaTypeName)
            {
                case MediaTypeNames.Application.Json:
                    {
                        return GenerateJsonContent(body);
                    }
                case "application/x-www-form-urlencoded":
                    {
                        return body!.ToFormUrlEncodedContent();
                    }
                case MediaTypeNames.Text.Plain:
                    {
                        var stringBody = body?.ToString();
                        if (stringBody == null)
                        {
                            stringBody = string.Empty;
                        }
                        Logger.LogDebug("Request [HttpBody={HttpBody}]", LogRedaction.Redact(stringBody));
                        return new StringContent(stringBody, Encoding.UTF8, mediaTypeName);
                    }
                default:
                    {
                        return GenerateJsonContent(body);
                    }
            }

        }

        protected virtual HttpContent GenerateJsonContent(object? body)
        {
            var stringBody = body?.ToJson();
            if (stringBody == null)
            {
                stringBody = string.Empty;
            }
            Logger.LogDebug("Request [HttpBody={HttpBody}]", LogRedaction.Redact(stringBody));
            return new StringContent(stringBody, Encoding.UTF8, MediaTypeNames.Application.Json);
        }
    }

    #endregion
}
