using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>État d'une ville un jour donné, enregistré à la première mise à jour du jour (pas de FK vers Town : clés provisoires -mapId).</summary>
[PrimaryKey("IdTown", "Day")]
[Table("TownDayState")]
public partial class TownDayState
{
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("day", TypeName = "int(11)")]
    public int Day { get; set; }

    [Column("isChaos")]
    public bool IsChaos { get; set; }

    [Column("isDevasted")]
    public bool IsDevasted { get; set; }
}
