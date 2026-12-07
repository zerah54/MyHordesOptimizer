using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using Microsoft.EntityFrameworkCore;

namespace MyHordesOptimizerApi.Models;

[PrimaryKey("IdTown", "IdUser")]
[Table("TownCitizen")]
[Index("IdLastUpdateChamanic", Name = "TownCitizen_fk_last_update_chamanic")]
[Index("IdBag", Name = "idBag")]
[Index("IdChest", Name = "idChest")]
[Index("IdLastUpdateInfoChest", Name = "idLastUpdateInfoChest")]
[Index("IdLastUpdateInfo", Name = "idLastUpdateInfo")]
[Index("IdLastUpdateInfoGhoulStatus", Name = "idLastUpdateInfoGhoulStatus")]
[Index("IdLastUpdateInfoHeroicAction", Name = "idLastUpdateInfoHeroicAction")]
[Index("IdLastUpdateInfoHome", Name = "idLastUpdateInfoHome")]
[Index("IdLastUpdateInfoStatus", Name = "idLastUpdateInfoStatus")]
[Index("IdUser", Name = "idUser")]
public partial class TownCitizen
{
    [Key]
    [Column("idTown", TypeName = "int(11)")]
    public int IdTown { get; set; }

    [Key]
    [Column("idUser", TypeName = "int(11)")]
    public int IdUser { get; set; }

    /// <summary>
    /// Nom sous lequel le joueur est apparu dans cette ville : son alias quand la ville a
    /// l'option `features.citizen_alias`, sinon son pseudo. L'API ne distingue jamais les deux
    /// (`getAlias() ?? getUser()->getName()`), on stocke donc le nom brut : l'alias se déduit à
    /// la lecture par comparaison avec Users.name. Ne vaut que pour les morts, un joueur vivant
    /// étant toujours renvoyé sous son vrai pseudo.
    /// </summary>
    [Column("nameInTown")]
    [StringLength(255)]
    public string? NameInTown { get; set; }

    [Column("homeMessage", TypeName = "text")]
    public string? HomeMessage { get; set; }

    [Column("jobName", TypeName = "text")]
    public string? JobName { get; set; }

    [Column("jobUID")]
    [StringLength(255)]
    [MySqlCharSet("utf8mb3")]
    [MySqlCollation("utf8mb3_general_ci")]
    public string? JobUid { get; set; }

    [Column("positionX", TypeName = "int(11)")]
    public int? PositionX { get; set; }

    [Column("positionY", TypeName = "int(11)")]
    public int? PositionY { get; set; }

    [Column("dead")]
    public bool? Dead { get; set; }

    [Column("isShunned")]
    public bool? IsShunned { get; set; }

    // [Key] conservé volontairement bien que la PK soit désormais (IdTown, IdUser) :
    // UpdateAllButKeysProperties s'appuie sur cet attribut pour ne jamais écraser
    // cette valeur avec le 0 des TownCitizen partiels construits à la volée.
    // La PK EF est définie par [PrimaryKey] sur la classe et le HasKey du MhoContext.
    [Key]
    [Column("idLastUpdateInfo", TypeName = "int(11)")]
    public int IdLastUpdateInfo { get; set; }

    [Column("idBag", TypeName = "int(11)")]
    public int? IdBag { get; set; }

    [Column("idChest", TypeName = "int(11)")]
    public int? IdChest { get; set; }

    [Column("idLastUpdateInfoChest", TypeName = "int(11)")]
    public int? IdLastUpdateInfoChest { get; set; }

    [Column("hasRescue")]
    public bool? HasRescue { get; set; }

    [Column("APAGcharges", TypeName = "int(11)")]
    public int? Apagcharges { get; set; }

    [Column("hasUppercut")]
    public bool? HasUppercut { get; set; }

    [Column("hasSecondWind")]
    public bool? HasSecondWind { get; set; }

    [Column("hasLuckyFind")]
    public bool? HasLuckyFind { get; set; }

    [Column("hasCheatDeath")]
    public bool? HasCheatDeath { get; set; }

    [Column("hasHeroicReturn")]
    public bool? HasHeroicReturn { get; set; }

    [Column("hasBreakThrough")]
    public bool? HasBreakThrough { get; set; }

    [Column("hasBrotherInArms")]
    public bool? HasBrotherInArms { get; set; }

    [Column("idLastUpdateInfoHeroicAction", TypeName = "int(11)")]
    public int? IdLastUpdateInfoHeroicAction { get; set; }

    [Column("houseDefense", TypeName = "int(11)")]
    public int? HouseDefense { get; set; }

    [Column("houseLevel", TypeName = "int(11)")]
    public int? HouseLevel { get; set; }

    [Column("hasAlarm")]
    public bool? HasAlarm { get; set; }

    [Column("chestLevel", TypeName = "int(11)")]
    public int? ChestLevel { get; set; }

    [Column("hasCurtain")]
    public bool? HasCurtain { get; set; }

    [Column("renfortLevel", TypeName = "int(11)")]
    public int? RenfortLevel { get; set; }

    [Column("hasFence")]
    public bool? HasFence { get; set; }

    [Column("barricadeCount", TypeName = "int(11)")]
    public int? BarricadeCount { get; set; }

    [Column("kitchenLevel", TypeName = "int(11)")]
    public int? KitchenLevel { get; set; }

    [Column("laboLevel", TypeName = "int(11)")]
    public int? LaboLevel { get; set; }

    [Column("hasLock")]
    public bool? HasLock { get; set; }

    [Column("restLevel", TypeName = "int(11)")]
    public int? RestLevel { get; set; }

    [Column("idLastUpdateInfoHome", TypeName = "int(11)")]
    public int? IdLastUpdateInfoHome { get; set; }

    [Column("isCleanBody")]
    public bool? IsCleanBody { get; set; }

    [Column("isCamper")]
    public bool? IsCamper { get; set; }

    [Column("isAddict")]
    public bool? IsAddict { get; set; }

    [Column("isDrugged")]
    public bool? IsDrugged { get; set; }

    [Column("isDrunk")]
    public bool? IsDrunk { get; set; }

    [Column("isGhoul")]
    public bool? IsGhoul { get; set; }

    [Column("ghoulVoracity", TypeName = "int(11)")]
    public int? GhoulVoracity { get; set; }

    [Column("idLastUpdateInfoGhoulStatus", TypeName = "int(11)")]
    public int? IdLastUpdateInfoGhoulStatus { get; set; }

    [Column("isQuenched")]
    public bool? IsQuenched { get; set; }

    [Column("isConvalescent")]
    public bool? IsConvalescent { get; set; }

    [Column("isSated")]
    public bool? IsSated { get; set; }

    [Column("isCheatingDeathActive")]
    public bool? IsCheatingDeathActive { get; set; }

    [Column("isHungOver")]
    public bool? IsHungOver { get; set; }

    [Column("isImmune")]
    public bool? IsImmune { get; set; }

    [Column("isInfected")]
    public bool? IsInfected { get; set; }

    [Column("isTerrorised")]
    public bool? IsTerrorised { get; set; }

    [Column("isThirsty")]
    public bool? IsThirsty { get; set; }

    [Column("isDesy")]
    public bool? IsDesy { get; set; }

    [Column("isTired")]
    public bool? IsTired { get; set; }

    [Column("isHeadWounded")]
    public bool? IsHeadWounded { get; set; }

    [Column("isHandWounded")]
    public bool? IsHandWounded { get; set; }

    [Column("isArmWounded")]
    public bool? IsArmWounded { get; set; }

    [Column("isLegWounded")]
    public bool? IsLegWounded { get; set; }

    [Column("isEyeWounded")]
    public bool? IsEyeWounded { get; set; }

    [Column("isFootWounded")]
    public bool? IsFootWounded { get; set; }

    [Column("idLastUpdateInfoStatus", TypeName = "int(11)")]
    public int? IdLastUpdateInfoStatus { get; set; }

    [Required]
    [Column("isImmuneToSoul")]
    public bool? IsImmuneToSoul { get; set; }

    [Column("nbPotionChamanique", TypeName = "int(11)")]
    public int? NbPotionChamanique { get; set; }

    [Column("idLastUpdateChamanic", TypeName = "int(11)")]
    public int? IdLastUpdateChamanic { get; set; }

    /// <summary>
    /// Campings déjà effectués dans la ville. MyHordes ne l'expose pas : saisi à la main.
    /// <c>null</c> tant que rien n'est saisi, servi comme 0. Reste nullable : les synchros recopient le citoyen
    /// avec <c>UpdateAllButKeysProperties(..., ignoreNull: true)</c>, un 0 par défaut écraserait la saisie.
    /// </summary>
    [Column("campingCount", TypeName = "int(11)")]
    public int? CampingCount { get; set; }

    /// <summary>
    /// Chaussures équipées (+1 PE de départ), déclarées par le citoyen dans la liste des citoyens ou envoyées par le script.
    /// <c>null</c> tant que rien n'est déclaré, servi comme <c>false</c>. Reste nullable : les synchros recopient le citoyen
    /// avec <c>UpdateAllButKeysProperties(..., ignoreNull: true)</c>, un <c>false</c> par défaut écraserait la valeur déclarée.
    /// </summary>
    [Column("shoesEquipped")]
    public bool? ShoesEquipped { get; set; }

    /// <summary>
    /// Niveaux des groupes de capacités héroïques (S, U, P, E, R) : 0 aucun, 1 à 4. Le jeu les fige à
    /// l'arrivée en ville. Saisis à la main, <c>null</c> si inconnus.
    /// </summary>
    [Column("heroSkillLevelS", TypeName = "int(11)")]
    public int? HeroSkillLevelS { get; set; }

    [Column("heroSkillLevelU", TypeName = "int(11)")]
    public int? HeroSkillLevelU { get; set; }

    [Column("heroSkillLevelP", TypeName = "int(11)")]
    public int? HeroSkillLevelP { get; set; }

    [Column("heroSkillLevelE", TypeName = "int(11)")]
    public int? HeroSkillLevelE { get; set; }

    [Column("heroSkillLevelR", TypeName = "int(11)")]
    public int? HeroSkillLevelR { get; set; }

    [ForeignKey("IdBag")]
    [InverseProperty("TownCitizens")]
    public virtual Bag? IdBagNavigation { get; set; }

    [ForeignKey("IdChest")]
    [InverseProperty("TownCitizens")]
    public virtual Chest? IdChestNavigation { get; set; }

    [ForeignKey("IdLastUpdateInfoChest")]
    [InverseProperty("TownCitizenIdLastUpdateInfoChestNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateInfoChestNavigation { get; set; }

    [ForeignKey("IdLastUpdateChamanic")]
    [InverseProperty("TownCitizenIdLastUpdateChamanicNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateChamanicNavigation { get; set; }

    [ForeignKey("IdLastUpdateInfoGhoulStatus")]
    [InverseProperty("TownCitizenIdLastUpdateInfoGhoulStatusNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateInfoGhoulStatusNavigation { get; set; }

    [ForeignKey("IdLastUpdateInfoHeroicAction")]
    [InverseProperty("TownCitizenIdLastUpdateInfoHeroicActionNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateInfoHeroicActionNavigation { get; set; }

    [ForeignKey("IdLastUpdateInfoHome")]
    [InverseProperty("TownCitizenIdLastUpdateInfoHomeNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateInfoHomeNavigation { get; set; }

    [ForeignKey("IdLastUpdateInfo")]
    [InverseProperty("TownCitizenIdLastUpdateInfoNavigations")]
    public virtual LastUpdateInfo IdLastUpdateInfoNavigation { get; set; } = null!;

    [ForeignKey("IdLastUpdateInfoStatus")]
    [InverseProperty("TownCitizenIdLastUpdateInfoStatusNavigations")]
    public virtual LastUpdateInfo? IdLastUpdateInfoStatusNavigation { get; set; }

    [ForeignKey("IdTown")]
    [InverseProperty("TownCitizens")]
    public virtual Town IdTownNavigation { get; set; } = null!;

    [ForeignKey("IdUser")]
    [InverseProperty("TownCitizens")]
    public virtual User IdUserNavigation { get; set; } = null!;
}
