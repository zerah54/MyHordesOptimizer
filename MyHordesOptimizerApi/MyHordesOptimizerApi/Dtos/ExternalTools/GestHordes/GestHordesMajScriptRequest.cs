using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using Newtonsoft.Json;
using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes
{
    /// <summary>
    /// Corps JSON de /majScript : la synchro par l'API MyHordes, puis les relevés de la case courante.
    /// Coordonnées absolues ; un relevé absent laisse la valeur connue de Gest'Hordes.
    /// </summary>
    public class GestHordesMajScriptRequest
    {
        [JsonProperty("key")]
        public string Key { get; set; } = null!;

        [JsonProperty("x")]
        public int X { get; set; }

        [JsonProperty("y")]
        public int Y { get; set; }

        /// <summary>Niveau de fouille vu par le Fouineur : 0 épuisée … 3 abondante.</summary>
        [JsonProperty("fouille_lvl", NullValueHandling = NullValueHandling.Ignore)]
        public int? FouilleLvl { get; set; }

        /// <summary>Niveau de balisage vu par l'Éclaireur (0-3).</summary>
        [JsonProperty("balisage_lvl", NullValueHandling = NullValueHandling.Ignore)]
        public int? BalisageLvl { get; set; }

        /// <summary>Estimation de zombies des cases voisines ; une direction à null n'a pas été lue.</summary>
        [JsonProperty("estimation_zombie", NullValueHandling = NullValueHandling.Ignore)]
        public ScoutNextCellsDto? EstimationZombie { get; set; }

        /// <summary>État des cases voisines (true = épuisée) ; une direction à null n'a pas été lue.</summary>
        [JsonProperty("regeneration_zone", NullValueHandling = NullValueHandling.Ignore)]
        public ScavNextCellsDto? RegenerationZone { get; set; }

        /// <summary>Total des zombies tués sur la case : Gest'Hordes y aligne ses marqueurs.</summary>
        [JsonProperty("zombie_kill", NullValueHandling = NullValueHandling.Ignore)]
        public int? ZombieKill { get; set; }

        /// <summary>Sol de la case (chaos) ; une liste vide est ignorée par Gest'Hordes.</summary>
        [JsonProperty("items", NullValueHandling = NullValueHandling.Ignore)]
        public List<GestHordesMajScriptItem>? Items { get; set; }

        /// <summary>Zombies vivants sur la case (chaos).</summary>
        [JsonProperty("nbr_zombie", NullValueHandling = NullValueHandling.Ignore)]
        public int? NbrZombie { get; set; }

        /// <summary>Case épuisée d'après la note de MyHordes (chaos).</summary>
        [JsonProperty("zone_epuisee", NullValueHandling = NullValueHandling.Ignore)]
        public bool? ZoneEpuisee { get; set; }

        /// <summary>Ids MyHordes des joueurs présents sur la case, joueur compris (chaos).</summary>
        [JsonProperty("player_list", NullValueHandling = NullValueHandling.Ignore)]
        public List<int>? PlayerList { get; set; }
    }
}
