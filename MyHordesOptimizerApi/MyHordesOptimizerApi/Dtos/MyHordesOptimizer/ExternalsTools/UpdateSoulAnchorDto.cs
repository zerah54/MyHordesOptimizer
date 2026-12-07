using Newtonsoft.Json;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools
{
    /// <summary>Case d'ancrage d'une zone d'âmes, relative à la ville (comme <c>UpdateCellInfoDto</c>).</summary>
    public class UpdateSoulAnchorDto
    {
        [JsonProperty("x")]
        public int X { get; set; }
        [JsonProperty("y")]
        public int Y { get; set; }
    }
}
