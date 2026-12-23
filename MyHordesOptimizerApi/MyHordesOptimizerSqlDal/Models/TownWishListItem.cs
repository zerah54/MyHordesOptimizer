using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

[PrimaryKey("IdTown", "IdItem", "ZoneMin", "ZoneXpa")]
[Table("TownWishListItem")]
[Index("IdItem", Name = "idItem")]
public partial class TownWishListItem
{
    [Key]
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Key]
    [Column("idItem", TypeName = "int(11)")]
    public int IdItem { get; set; }

    [Column("priority", TypeName = "int(11)")]
    public int? Priority { get; set; }

    /// <summary>Début de la zone, en PA (0 : dès la ville).</summary>
    [Key]
    [Column("zoneMin", TypeName = "int(11)")]
    public int ZoneMin { get; set; }

    /// <summary>Fin de la zone, en PA (0 : sans limite).</summary>
    [Key]
    [Column("zoneXPa", TypeName = "int(11)")]
    public int ZoneXpa { get; set; }

    [Column("count", TypeName = "int(11)")]
    public int? Count { get; set; }

    /// <summary>Strictement inférieur à -1 : ne pas ramener ; toute autre valeur : à ramener.</summary>
    [Column("depot", TypeName = "int(11)")]
    public int? Depot { get; set; }

    [Column("shouldSignal")]
    public bool? ShouldSignal { get; set; }

    /// <summary>Consigne de la ligne (cf. WishListInstructions), null si aucune.</summary>
    [Column("instruction")]
    [MaxLength(32)]
    public string? Instruction { get; set; }

    /// <summary>Uid du TownWishListGroup de la ville auquel la ligne est rattachée, null si hors groupe.</summary>
    [Column("groupUid")]
    [MaxLength(36)]
    public string? GroupUid { get; set; }

    [ForeignKey("IdItem")]
    [InverseProperty("TownWishListItems")]
    public virtual Item IdItemNavigation { get; set; } = null!;

    [ForeignKey("IdTown")]
    [InverseProperty("TownWishListItems")]
    public virtual Town IdTownNavigation { get; set; } = null!;
}
