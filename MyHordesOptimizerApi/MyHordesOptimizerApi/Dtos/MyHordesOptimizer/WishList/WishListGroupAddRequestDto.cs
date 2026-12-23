using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList
{
    public class WishListGroupAddRequestDto
    {
        public string Name { get; set; } = null!;
        public List<int> ItemIds { get; set; } = null!;
        /// <summary>Début de la zone, en PA (0 : dès la ville).</summary>
        public int ZoneMin { get; set; }
        public int ZoneXPa { get; set; }
        public int Count { get; set; }
    }
}
