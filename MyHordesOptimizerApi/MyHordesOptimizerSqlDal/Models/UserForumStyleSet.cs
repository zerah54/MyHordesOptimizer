using System;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace MyHordesOptimizerApi.Models;

[Table("UserForumStyleSet")]
public partial class UserForumStyleSet
{
    [Key]
    [Column("idUserForumStyleSet", TypeName = "int(11)")]
    public int IdUserForumStyleSet { get; set; }

    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    [Column("name")]
    public string Name { get; set; } = null!;

    /// <summary>Règles de style des titres du forum, tableau JSON défini par l'addon.</summary>
    [Column("rules", TypeName = "mediumtext")]
    public string Rules { get; set; } = null!;

    [Column("updatedAt")]
    public DateTime UpdatedAt { get; set; }
}
