using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Nuit de camping massif, une seule par simulation et par jour (cf. 2026_12_21_town_camping_plan.sql et 2026_12_22_town_camping_simulation.sql).</summary>
[Table("TownCampingPlan")]
[Index("IdTown", "Day", Name = "TownCampingPlan_town_day")]
[Index("IdTownCampingSimulation", "Day", Name = "TownCampingPlan_simulation_day", IsUnique = true)]
public partial class TownCampingPlan
{
    [Key]
    [Column("idTownCampingPlan", TypeName = "int(11)")]
    public int IdTownCampingPlan { get; set; }

    /// <summary>Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) — pas de FK.</summary>
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    /// <summary>Simulation de la nuit ; null = nuit passée dont la simulation a été supprimée — pas de FK.</summary>
    [Column("idTownCampingSimulation", TypeName = "int(11)")]
    public int? IdTownCampingSimulation { get; set; }

    [Column("day", TypeName = "int(11)")]
    public int Day { get; set; }

    /// <summary>Nuit de la simulation retenue, une seule par (ville, jour) ; figée une fois le jour passé.</summary>
    [Column("isEffective")]
    public bool IsEffective { get; set; }

    /// <summary>JSON de CampingPlanContentDto.</summary>
    [Column("content", TypeName = "longtext")]
    public string Content { get; set; } = null!;

    /// <summary>Concurrence optimiste : incrémentée à chaque modification.</summary>
    [Column("version", TypeName = "int(11)")]
    [ConcurrencyCheck]
    public int Version { get; set; }

    [Column("idAuthor", TypeName = "int(11)")]
    public int IdAuthor { get; set; }

    [Column("idLastUpdateInfo", TypeName = "int(11)")]
    public int? IdLastUpdateInfo { get; set; }

    [ForeignKey("IdLastUpdateInfo")]
    public virtual LastUpdateInfo? IdLastUpdateInfoNavigation { get; set; }
}
