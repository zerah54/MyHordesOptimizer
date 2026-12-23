using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Goule déclarée à la main dans le suivi d'une ville (cf. 2026_12_21_town_ghoul.sql). Jamais relevée ni déduite.</summary>
[PrimaryKey("IdTown", "IdUser")]
[Table("TownGhoul")]
public partial class TownGhoul
{
    /// <summary>Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK.</summary>
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    /// <summary>Jour de goulification, ou premier jour suivi.</summary>
    [Column("startDay", TypeName = "int(11)")]
    public int StartDay { get; set; }

    /// <summary>Dernier jour suivi (goule morte ou guérie) ; null = suivi en cours.</summary>
    [Column("endDay", TypeName = "int(11)")]
    public int? EndDay { get; set; }
}
