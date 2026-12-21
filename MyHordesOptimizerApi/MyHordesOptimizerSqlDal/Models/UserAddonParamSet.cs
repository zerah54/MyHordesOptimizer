using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace MyHordesOptimizerApi.Models;

[Table("UserAddonParamSet")]
public partial class UserAddonParamSet
{
    [Key]
    [Column("idUserAddonParamSet", TypeName = "int(11)")]
    public int IdUserAddonParamSet { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    [Column("name")]
    public string Name { get; set; } = null!;

    /// <summary>Dictionnaire identifiant d'option -> activée, sérialisé en JSON.</summary>
    [Column("parameters", TypeName = "text")]
    public string Parameters { get; set; } = null!;

    /// <summary>Set de styles forum appliqué avec ce set d'options ; null = aucun.</summary>
    [Column("idForumStyleSet", TypeName = "int(11)")]
    public int? IdForumStyleSet { get; set; }

    [Column("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}
