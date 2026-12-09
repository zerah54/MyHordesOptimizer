using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Gazette d'un jour d'une ville, capturée une fois (pas de FK vers Town : clés provisoires -mapId).</summary>
[PrimaryKey("IdTown", "Day")]
[Table("TownGazette")]
public partial class TownGazette
{
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("day", TypeName = "int(11)")]
    public int Day { get; set; }

    [Column("attack", TypeName = "int(11)")]
    public int? Attack { get; set; }

    [Column("defense", TypeName = "int(11)")]
    public int? Defense { get; set; }

    [Column("waterLost", TypeName = "int(11)")]
    public int? WaterLost { get; set; }

    /// <summary>JSON { uid de bâtiment: niveau }, bâtiments de niveau &gt; 0.</summary>
    [Column("buildingLevels", TypeName = "longtext")]
    public string BuildingLevels { get; set; } = null!;

    /// <summary>JSON [ uid ], bâtiments construits ; null pour une capture antérieure à son enregistrement.</summary>
    [Column("builtBuildingUids", TypeName = "longtext")]
    public string? BuiltBuildingUids { get; set; }

    [Column("idLastUpdateInfo", TypeName = "int(11)")]
    public int? IdLastUpdateInfo { get; set; }
}
