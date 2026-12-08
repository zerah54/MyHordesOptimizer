using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Gazette
{
    public class TownGazetteDayDto
    {
        public int Day { get; set; }
        public int? Attack { get; set; }
        public int? Defense { get; set; }
        public int? WaterLost { get; set; }
        public bool Captured { get; set; }
        public List<GazetteEvolutionDto> Evolutions { get; set; } = new();
        public int? EvolutionsSinceDay { get; set; }
        public string? RegenDirection { get; set; }
        public int? RegenLevel { get; set; }
        public int? RegenRate { get; set; }
        public List<GazetteDeathDto> Deaths { get; set; } = new();
    }

    public class GazetteEvolutionDto
    {
        public string BuildingUid { get; set; } = null!;
        public int Level { get; set; }
    }

    public class GazetteDeathDto
    {
        public int UserId { get; set; }
        public string Name { get; set; } = null!;
        public CauseOfDeathDto? CauseOfDeath { get; set; }
    }
}
