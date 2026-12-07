using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Zone d'âmes signalée par le chaman : carré {x-1, x} x {y-1, y} dont la case marquée est (X, Y), créée à CreatedAt.</summary>
[PrimaryKey("IdTown", "X", "Y")]
[Table("MapSoulZone")]
public partial class MapSoulZone
{
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("x", TypeName = "int(11)")]
    public int X { get; set; }

    [Column("y", TypeName = "int(11)")]
    public int Y { get; set; }

    [Column("createdAt", TypeName = "datetime")]
    public DateTime CreatedAt { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int? IdUser { get; set; }

    [ForeignKey("IdTown")]
    [InverseProperty("MapSoulZones")]
    public virtual Town IdTownNavigation { get; set; } = null!;
}
