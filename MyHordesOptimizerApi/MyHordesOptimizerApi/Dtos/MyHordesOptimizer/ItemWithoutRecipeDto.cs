using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using System;
using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer
{
    public class ItemWithoutRecipeDto
    {
        public string Uid { get; set; } = null!;
        public string Img { get; set; } = null!;

        /// <summary>
        /// Icône de l'objet cassé, ou null quand le jeu n'en prévoit pas de distincte — auquel cas
        /// c'est <see cref="Img"/> qui s'affiche. 20 objets sur 383 en ont une.
        /// </summary>
        public string ImgBroken { get; set; } = null!;
        public IDictionary<string, string> Label { get; set; } = null!;
        public int Id { get; set; }
        public CategoryDto Category { get; set; } = null!;
        public int Deco { get; set; }
        public bool IsHeaver { get; set; }
        public int Guard { get; set; }
        public IDictionary<string, string> Description { get; set; }

        public IEnumerable<string> Properties { get; set; } = null!;
        public IEnumerable<string> Actions { get; set; } = null!;

        /// <summary>
        /// Objets permettant d'ouvrir celui-ci. <c>null</c> si ce n'est pas un contenant, liste
        /// vide si contenant sans outil requis, liste peuplée sinon.
        /// </summary>
        public List<ItemSummaryDto> OpenedWith { get; set; } = null!;

        /// <summary>Contenants que cet objet permet d'ouvrir. Vide s'il n'en ouvre aucun.</summary>
        public List<ItemSummaryDto> Opens { get; set; } = new List<ItemSummaryDto>();

        /// <summary>
        /// Coût en PA d'une tentative d'ouverture sans outil, quand le contenant a un risque
        /// d'échec (ex. coffre-fort, coffre d'architecte scellé). <c>null</c> si l'ouverture ne
        /// coûte rien ou nécessite un outil.
        /// </summary>
        public int? OpenApCost { get; set; }

        /// <summary>Chance de réussite (0..1) associée à <see cref="OpenApCost"/>.</summary>
        public double? OpenSuccessRate { get; set; }

        /// <summary>
        /// Coût en PC de l'alternative réservée au métier Technicien à l'outil requis, si elle
        /// existe (ex. ouvrir une conserve sans ouvre-boîte). <c>null</c> sinon.
        /// </summary>
        public int? TechnicianOpenCpCost { get; set; }

        /// <summary>Effet catapulte réel de l'objet. <c>null</c> si l'objet n'est pas catapultable.</summary>
        public CatapultEffectDto CatapultEffect { get; set; } = null!;

        /// <summary>Ouvrir, Découper, Purifier, Attaquer et devenir en veille, avec leurs issues probabilisées.</summary>
        public List<ItemActionEffectsDto> ActionEffects { get; set; } = new();

        /// <summary>
        /// Arme à charges : nombre de tirs obtenus à la recharge, avec leur probabilité, posé sur la
        /// forme vide et sur ses formes chargées. <c>null</c> sinon.
        /// </summary>
        public List<ChargeChanceDto>? ReloadCharges { get; set; }

        /// <summary>Bonus (ou malus, si négatif) en points de % de chances de survie en veille de nuit. 0 si aucun impact.</summary>
        public int WatchImpact { get; set; }

        /// <summary>Rang dans les inventaires du jeu (0 = en tête) : rang de tri des fixtures décroissant, puis ordre de création.</summary>
        public int InventoryOrder { get; set; }

        /// <summary>Emplacements de sac gagnés en portant l'objet. <c>null</c> si ce n'est pas une extension de sac.</summary>
        public int? BagCapacityBonus { get; set; }

        /// <summary>Extensions de sac de même type, l'objet compris, dont une seule peut être portée. <c>null</c> sans extension de sac.</summary>
        public List<ItemSummaryDto>? BagExclusiveGroup { get; set; }

        public int WishListCount { get; set; }
        public int BankCount { get; set; }
        /// <summary>Quantité totale dans les sacs des citoyens vivants de la ville.</summary>
        public int BagCount { get; set; }
        /// <summary>Quantité totale dans les coffres des citoyens vivants de la ville.</summary>
        public int ChestCount { get; set; }
        /// <summary>Quantité posée sur les cases de la carte (toutes cases de la ville confondues).</summary>
        public int MapCellItemCount { get; set; }

        public double DropRatePraf { get; set; }
        public double DropRateNotPraf { get; set; }

        public ItemWithoutRecipeDto()
        {
            Description = new Dictionary<string, string>();
        }

        public override bool Equals(object? obj)
        {
            return obj is ItemDto item &&
                   Id == item.Id;
        }

        public override int GetHashCode()
        {
            return HashCode.Combine(Id);
        }
    }
}
