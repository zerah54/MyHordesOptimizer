using Newtonsoft.Json;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map
{
    /// <summary>Présence saisie d'un citoyen sur une case.</summary>
    public class CitizenPositionDto
    {
        [JsonProperty("x")]
        public int X { get; set; }

        [JsonProperty("y")]
        public int Y { get; set; }

        /// <summary>false : le citoyen n'est plus sur la case (position inconnue s'il y est encore).</summary>
        [JsonProperty("present")]
        public bool Present { get; set; } = true;
    }
}
