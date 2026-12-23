using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Net.Mime;
using System.Threading.Tasks;

namespace Common.Core.Repository.Interfaces
{
    public interface IWebApiRepository
    {
        Task<TResult> PostAsync<TResult>(string url, object? body, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, string mediaTypeIn = MediaTypeNames.Application.Json, string? mediaTypeOut = null);
        Task<HttpResponseMessage> PostAsync(string url, object? body, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, string mediaTypeIn = MediaTypeNames.Application.Json);
        Task<TResult> PutAsync<TResult>(string url, object? body, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, string mediaTypeIn = MediaTypeNames.Application.Json, string? mediaTypeOut = null);
        Task<HttpResponseMessage> PutAsync(string url, object? body, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, string mediaTypeIn = MediaTypeNames.Application.Json);
        Task<TResult> GetAsync<TResult>(string url, Dictionary<string, string>? parameters = null, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, string? mediaTypeOut = null, TimeSpan? timeout = null);
        Task<HttpResponseMessage> GetAsync(string url, Dictionary<string, string>? parameters = null, bool ensureStatusCode = true, Dictionary<string, string>? customHeaders = null, TimeSpan? timeout = null);
    }
}
