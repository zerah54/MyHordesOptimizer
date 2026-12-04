using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>En-tête d'une version de la carte d'une ville (pas de FK vers Town : clés provisoires -mapId).</summary>
[Table("MapHistoryVersion")]
[Index("IdTown", "Day", "IdMapHistoryVersion", Name = "MapHistoryVersion_idTown_day")]
[Index("IdUser", Name = "MapHistoryVersion_idUser")]
public partial class MapHistoryVersion
{
    [Key]
    [Column("idMapHistoryVersion", TypeName = "int(11)")]
    public int IdMapHistoryVersion { get; set; }

    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("day", TypeName = "int(11)")]
    public int Day { get; set; }

    [Column("dateUpdate", TypeName = "datetime")]
    public DateTime DateUpdate { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int? IdUser { get; set; }

    [ForeignKey("IdUser")]
    public virtual User? IdUserNavigation { get; set; }

    public virtual ICollection<MapCellHistory> MapCellHistories { get; set; } = new List<MapCellHistory>();

    public virtual ICollection<MapCitizenHistory> MapCitizenHistories { get; set; } = new List<MapCitizenHistory>();
}
