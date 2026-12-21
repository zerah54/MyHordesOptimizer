using Newtonsoft.Json;

namespace MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes
{
    /// <summary>Objet au sol envoyé à /majScript, identifié par son id MyHordes.</summary>
    public class GestHordesMajScriptItem
    {
        [JsonProperty("item_id")]
        public int ItemId { get; set; }

        [JsonProperty("nombre")]
        public int Nombre { get; set; }

        [JsonProperty("broken")]
        public bool Broken { get; set; }
    }
}
