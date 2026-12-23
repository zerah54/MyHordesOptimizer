using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace MyHordesOptimizerApi.Models;

/// <summary>Réglages du suivi des goules d'une ville.</summary>
[Table("TownGhoulSetting")]
public partial class TownGhoulSetting
{
    /// <summary>Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK.</summary>
    [Key]
    [DatabaseGenerated(DatabaseGeneratedOption.None)]
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    /// <summary>Premier jour prévu en chaos ou dévasté ; null = aucun. L'état réel (TownDayState) prime.</summary>
    [Column("chaosDay", TypeName = "int(11)")]
    public int? ChaosDay { get; set; }
}
