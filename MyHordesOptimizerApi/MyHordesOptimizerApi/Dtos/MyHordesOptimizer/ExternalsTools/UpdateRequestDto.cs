using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Bags;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Chest;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Digs;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.HeroicAction;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Home;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using Newtonsoft.Json;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools
{
    public class UpdateRequestDto
    {
        [JsonProperty("map")]
        public UpdateRequestMapDto? Map { get; set; }
        [JsonProperty("bags")]
        public UpdateBagsRequestDto? Bags { get; set; }
        [JsonProperty("townDetails")]
        public UpdateTownDetailsDto TownDetails { get; set; } = null!;
        [JsonProperty("heroicActions")]
        public UpdateHeroicActionsDto? HeroicActions { get; set; }
        [JsonProperty("amelios")]
        public UpdateHomeDto? Amelios { get; set; }
        [JsonProperty("chest")]
        public Chest.UpdateChestDto? Chest { get; set; }
        [JsonProperty("status")]
        public UpdateStatusDto? Status { get; set; }
        [JsonProperty("successedDig")]
        public UpdateSuccesDigDto? SuccessedDig { get; set; }
        /// <summary>Zones d'âmes relevées par le chaman : null = rien envoyé (zones intactes), liste vide = toutes supprimées.</summary>
        [JsonProperty("souls")]
        public List<UpdateSoulAnchorDto>? Souls { get; set; }
    }
}
