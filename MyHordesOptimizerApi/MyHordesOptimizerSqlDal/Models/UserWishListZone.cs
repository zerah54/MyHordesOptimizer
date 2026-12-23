using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace MyHordesOptimizerApi.Models;

/// <summary>Zone personnelle d'un utilisateur pour la liste de courses (cf. 2026_12_21_wishlist_zones.sql).</summary>
[Table("UserWishListZone")]
public partial class UserWishListZone
{
    [Key]
    [Column("idUserWishListZone", TypeName = "int(11)")]
    public int IdUserWishListZone { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    [Column("name")]
    public string Name { get; set; } = null!;

    /// <summary>Début de la zone, en PA (0 : dès la ville).</summary>
    [Column("zoneMin", TypeName = "int(11)")]
    public int ZoneMin { get; set; }

    /// <summary>Fin de la zone, en PA (0 : sans limite).</summary>
    [Column("zoneMax", TypeName = "int(11)")]
    public int ZoneMax { get; set; }

    [Column("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}
