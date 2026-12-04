using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Position et état d'un citoyen à une version de la carte.</summary>
[PrimaryKey("IdMapHistoryVersion", "IdUser")]
[Table("MapCitizenHistory")]
[Index("IdTown", "IdUser", "IdMapHistoryVersion", Name = "MapCitizenHistory_idTown_idUser")]
public partial class MapCitizenHistory
{
    [Column("idMapHistoryVersion", TypeName = "int(11)")]
    public int IdMapHistoryVersion { get; set; }

    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    [Column("positionX", TypeName = "int(11)")]
    public int? PositionX { get; set; }

    [Column("positionY", TypeName = "int(11)")]
    public int? PositionY { get; set; }

    [Column("dead")]
    public bool? Dead { get; set; }

    [ForeignKey("IdMapHistoryVersion")]
    [InverseProperty("MapCitizenHistories")]
    public virtual MapHistoryVersion IdMapHistoryVersionNavigation { get; set; } = null!;
}
