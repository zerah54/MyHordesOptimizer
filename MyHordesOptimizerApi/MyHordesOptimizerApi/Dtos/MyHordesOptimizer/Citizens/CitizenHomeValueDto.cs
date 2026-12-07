namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens
{
    public class CitizenHomeValueDto
    {
        public int? HouseLevel { get; set; }
        public bool? HasAlarm { get; set; }
        public int? ChestLevel { get; set; }
        public bool? HasCurtain { get; set; }
        public int? RenfortLevel { get; set; }
        public bool? HasFence { get; set; }
        /// <summary>Barricades à clouer posées : +1 de défense chacune, saisie à la main uniquement.</summary>
        public int? BarricadeCount { get; set; }
        public int? KitchenLevel { get; set; }
        public int? LaboLevel { get; set; }
        public int? RestLevel { get; set; }
        public bool? HasLock { get; set; }
    }
}
