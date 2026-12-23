using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Simulation de camping massif d'une ville : une suite de nuits (cf. 2026_12_22_town_camping_simulation.sql).</summary>
[Table("TownCampingSimulation")]
[Index("IdTown", Name = "TownCampingSimulation_idTown")]
public partial class TownCampingSimulation
{
    [Key]
    [Column("idTownCampingSimulation", TypeName = "int(11)")]
    public int IdTownCampingSimulation { get; set; }

    /// <summary>Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) — pas de FK.</summary>
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("name")]
    [StringLength(64)]
    public string Name { get; set; } = null!;

    /// <summary>Simulation retenue pour la ville, une seule, garantie par le service.</summary>
    [Column("isRetained")]
    public bool IsRetained { get; set; }

    [Column("idAuthor", TypeName = "int(11)")]
    public int IdAuthor { get; set; }

    [Column("idLastUpdateInfo", TypeName = "int(11)")]
    public int? IdLastUpdateInfo { get; set; }

    [ForeignKey("IdLastUpdateInfo")]
    public virtual LastUpdateInfo? IdLastUpdateInfoNavigation { get; set; }
}
