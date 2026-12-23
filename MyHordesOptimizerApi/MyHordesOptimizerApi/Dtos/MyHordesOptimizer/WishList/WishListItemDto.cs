using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;
using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer
{
    public class WishListItemDto
    {
        public ItemDto Item { get; set; } = null!;
        public int Count { get; set; }
        public int BankCount { get; set; }
        public int BagCount { get; set; }
        /// <summary>Pseudos des citoyens vivants dont le sac contient l'objet.</summary>
        public List<string> BagCitizens { get; set; } = new List<string>();
        public int ChestCount { get; set; }
        /// <summary>Pseudos des citoyens vivants dont le coffre contient l'objet.</summary>
        public List<string> ChestCitizens { get; set; } = new List<string>();
        /// <summary>Quantité posée sur les cases de la carte (toutes cases de la ville confondues).</summary>
        public int MapCellItemCount { get; set; }
        public int Priority { get; set; }
        /// <summary>Début de la zone, en PA (0 : dès la ville).</summary>
        public int ZoneMin { get; set; }
        public int ZoneXPa { get; set; }
        public int Depot { get; set; }
        public bool ShouldSignal { get; set; }
        /// <summary>Consigne (cf. WishListInstructions), null si aucune.</summary>
        public string? Instruction { get; set; }
        public bool IsWorkshop { get; set; }
        /// <summary>Uid du groupe de la liste auquel l'objet appartient, null si hors groupe.</summary>
        public string? GroupUid { get; set; }
    }
}
