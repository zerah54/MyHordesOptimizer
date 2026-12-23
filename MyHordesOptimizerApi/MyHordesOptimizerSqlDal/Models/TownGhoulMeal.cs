using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

/// <summary>Repas (ou protection) d'une goule un jour donné, pris ou prévu.</summary>
[PrimaryKey("IdTown", "IdUser", "Day", "MealKey")]
[Table("TownGhoulMeal")]
public partial class TownGhoulMeal
{
    /// <summary>Town.IdTown résolu (clé provisoire -mapId possible, migrée par MigrateTownId) : pas de FK.</summary>
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    [Column("day", TypeName = "int(11)")]
    public int Day { get; set; }

    /// <summary>Clé de GhoulMealKeys.</summary>
    [Column("mealKey")]
    [StringLength(16)]
    public string MealKey { get; set; } = null!;
}
