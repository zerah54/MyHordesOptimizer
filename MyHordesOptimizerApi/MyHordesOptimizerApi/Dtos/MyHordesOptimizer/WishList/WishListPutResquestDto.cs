using System.ComponentModel.DataAnnotations;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList
{
    public class WishListPutResquestDto
    {
        public int Id { get; set; }
        public int Priority { get; set; }
        /// <summary>Début de la zone, en PA. Obligatoire : un ancien onglet du site, qui ne l'envoie pas, écraserait les zones.</summary>
        [Required]
        public int? ZoneMin { get; set; }
        public int ZoneXPa { get; set; }
        public int Depot { get; set; }
        public bool ShouldSignal { get; set; }
        public int Count { get; set; }
        /// <summary>Consigne (cf. WishListInstructions), null si aucune.</summary>
        public string? Instruction { get; set; }
        /// <summary>Uid du groupe auquel l'objet est rattaché, null si hors groupe.</summary>
        public string? GroupUid { get; set; }
    }
}
