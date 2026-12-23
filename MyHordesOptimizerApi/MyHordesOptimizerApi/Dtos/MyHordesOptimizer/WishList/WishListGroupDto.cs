using System.ComponentModel.DataAnnotations;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList
{
    public class WishListGroupDto
    {
        public string Uid { get; set; } = null!;
        public string Name { get; set; } = null!;
        public int Priority { get; set; }
        /// <summary>Début de la zone, en PA. Obligatoire : un ancien onglet du site, qui ne l'envoie pas, écraserait les zones.</summary>
        [Required]
        public int? ZoneMin { get; set; }
        public int ZoneXPa { get; set; }
        public int Depot { get; set; }
        public int Count { get; set; }
    }
}
