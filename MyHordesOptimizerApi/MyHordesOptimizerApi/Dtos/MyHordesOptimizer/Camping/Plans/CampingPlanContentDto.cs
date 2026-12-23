using System.Collections.Generic;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans
{
    /// <summary>Contenu JSON d'un plan de camping ; stocké tel quel dans <c>TownCampingPlan.Content</c>.</summary>
    public class CampingPlanContentDto
    {
        /// <summary>Phare construit ; null = état réel de la ville.</summary>
        public bool? Phare { get; set; }
        /// <summary>Dévastation prévue, tant que l'état réel de la ville ce jour-là n'est pas connu.</summary>
        public bool? Devastated { get; set; }
        /// <summary>Les campeurs se cachent de nuit (à partir de 19 h).</summary>
        public bool Night { get; set; } = true;
        /// <summary>Lieux, un par case.</summary>
        public List<CampingSpotDto> Spots { get; set; } = new();
    }

    /// <summary>Lieu de camping : une case et ses campeurs, dans l'ordre où ils se cachent.</summary>
    public class CampingSpotDto
    {
        /// <summary>Identifiant dans le plan, attribué par l'API.</summary>
        public int Id { get; set; }
        /// <summary>Case, dans le repère de la carte (<c>MapCell.X</c>, <c>MapCell.Y</c>).</summary>
        public int X { get; set; }
        public int Y { get; set; }
        /// <summary>Nom du groupe ; null = nom de la case.</summary>
        public string? Label { get; set; }
        /// <summary>Préparation du lieu terminée.</summary>
        public bool IsDone { get; set; }
        /// <summary>Aménagement au début du jour, en points ; null = déduit de la case et des nuits précédentes.</summary>
        public int? PreviousImprovement { get; set; }
        /// <summary>Améliorations simples prévues.</summary>
        public int Improvements { get; set; }
        /// <summary>Objets de défense à installer.</summary>
        public int DefenseObjects { get; set; }
        /// <summary>Zombies sur la case ; null = nombre connu de la carte.</summary>
        public int? Zombies { get; set; }
        public string? Instructions { get; set; }
        public List<CampingSpotCamperDto> Campers { get; set; } = new();
    }

    public class CampingSpotCamperDto
    {
        /// <summary>Identifiant du citoyen (<c>User.IdUser</c>), présent dans un seul lieu du plan.</summary>
        public int UserId { get; set; }
        public bool Tomb { get; set; }
        /// <summary>Objets de camping portés ; null = ceux du sac.</summary>
        public int? Objects { get; set; }
        /// <summary>Tenue de camouflage portée ; null = d'après le sac.</summary>
        public bool? Vest { get; set; }
        public string? Instructions { get; set; }
    }
}
