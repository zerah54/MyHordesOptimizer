using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>État JSON d'une case à une version de la carte.</summary>
[PrimaryKey("IdMapHistoryVersion", "X", "Y")]
[Table("MapCellHistory")]
[Index("IdTown", "X", "Y", "IdMapHistoryVersion", Name = "MapCellHistory_idTown_x_y")]
public partial class MapCellHistory
{
    [Column("idMapHistoryVersion", TypeName = "int(11)")]
    public int IdMapHistoryVersion { get; set; }

    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("x", TypeName = "int(11)")]
    public int X { get; set; }

    [Column("y", TypeName = "int(11)")]
    public int Y { get; set; }

    [Column("state", TypeName = "longtext")]
    public string State { get; set; } = null!;

    [ForeignKey("IdMapHistoryVersion")]
    [InverseProperty("MapCellHistories")]
    public virtual MapHistoryVersion IdMapHistoryVersionNavigation { get; set; } = null!;
}
