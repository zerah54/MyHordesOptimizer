using MyHordesOptimizerApi.Exceptions;
using System.Net.Http;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Extensions
{
    public static class HttpResponseMessageExtensions
    {
        /// <summary>Comme EnsureSuccessStatusCode, avec le corps de la réponse en erreur ; lu seulement en cas d'échec.</summary>
        public static async Task EnsureSuccessStatusCodeEnrichedAsync(this HttpResponseMessage response)
        {
            if (response.IsSuccessStatusCode)
            {
                return;
            }
            var content = await response.Content.ReadAsStringAsync();
            try
            {
                response.EnsureSuccessStatusCode();
            }
            catch (HttpRequestException e)
            {
                throw new WebApiException(e.Message, content, response.StatusCode, e);
            }
        }
    }
}
