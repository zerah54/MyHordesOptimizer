using System.Collections.Generic;
using System.Text.Json.Serialization;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans
{
    /// <summary>Calcul d'une nuit de camping : chances de chacun, aménagement de chaque case, coût.</summary>
    public class CampingNightDto
    {
        public int Day { get; set; }
        /// <summary>Phare retenu pour le calcul.</summary>
        public bool Phare { get; set; }
        /// <summary>Dévastation retenue pour le calcul.</summary>
        public bool Devastated { get; set; }
        /// <summary>Ville réellement dévastée ce jour-là : le plan n'y change plus rien.</summary>
        public bool IsTownDevastated { get; set; }
        public int CampersCount { get; set; }
        public double ExpectedSurvivors { get; set; }
        /// <summary>Campeurs dont la chance n'atteint pas leur plafond.</summary>
        public int CampersBelowCap { get; set; }
        /// <summary>PA de camping : améliorations, objets de défense installés et tombes.</summary>
        public int ActionPoints { get; set; }
        public CampingStockDto CampItems { get; set; } = new();
        public CampingStockDto DefenseObjects { get; set; } = new();
        public List<CampingSpotNightDto> Spots { get; set; } = new();
    }

    /// <summary>Objets prévus dans le plan, face à ceux de la ville.</summary>
    public class CampingStockDto
    {
        public int Planned { get; set; }
        public int Bags { get; set; }
        public int Chests { get; set; }
        public int Bank { get; set; }
        /// <summary>Au sol, dans le désert.</summary>
        public int Map { get; set; }
    }

    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum CampingImprovementSource
    {
        /// <summary>Rien de connu : compté à 0.</summary>
        None,
        /// <summary>Aménagement saisi sur la case de la carte.</summary>
        Cell,
        /// <summary>Reste des nuits précédentes du plan.</summary>
        Plan,
        /// <summary>Saisi dans le plan.</summary>
        Manual
    }

    /// <summary>Consigne qui découle du plan d'un lieu.</summary>
    [JsonConverter(typeof(JsonStringEnumConverter))]
    public enum CampingHint
    {
        /// <summary>Installer les objets de défense avant les améliorations simples : le jeu les refuse à partir de 50 points.</summary>
        DefenseObjectsFirst,
        /// <summary>Finir au contraire par eux : posés en premier, ils feraient refuser une amélioration prévue.</summary>
        DefenseObjectsLast,
        /// <summary>Campeurs interchangeables : la tombe revient au dernier qui se cache, quel qu'il soit.</summary>
        LastTakesTomb,
        /// <summary>De même pour les objets de camping.</summary>
        LastTakesObjects,
        LastTakesTombAndObjects
    }

    public class CampingSpotNightDto
    {
        public int SpotId { get; set; }
        public int Distance { get; set; }
        public int Zombies { get; set; }
        /// <summary>Places dans le bâtiment : 0 sans bâtiment, -1 sans limite.</summary>
        public int Capacity { get; set; }
        /// <summary>Aménagement au début du jour, en points.</summary>
        public int PreviousImprovement { get; set; }
        public CampingImprovementSource PreviousImprovementSource { get; set; }
        /// <summary>Aménagement de la nuit, une fois le prévu réalisé.</summary>
        public int Improvement { get; set; }
        /// <summary>Aménagement restant le lendemain.</summary>
        public int NextImprovement { get; set; }
        /// <summary>Aménagements prévus que le jeu refusera (case déjà à 50 points), objets de défense posés en premier.</summary>
        public int RefusedImprovements { get; set; }
        public double ExpectedSurvivors { get; set; }
        /// <summary>Ordre de cachette qui sauve plus de monde (identifiants des citoyens) ; vide si l'ordre actuel est le meilleur.</summary>
        public List<int> BestOrder { get; set; } = new();
        public double BestExpectedSurvivors { get; set; }
        public List<CampingHint> Hints { get; set; } = new();
        public List<CampingCamperNightDto> Campers { get; set; } = new();
    }

    public class CampingCamperNightDto
    {
        public int UserId { get; set; }
        /// <summary>Mort : hors du calcul.</summary>
        public bool IsDead { get; set; }
        /// <summary>Campings déjà faits avant cette nuit : ceux du citoyen, plus <see cref="PlannedNights"/>.</summary>
        public int Campings { get; set; }
        /// <summary>Nuits du plan antérieures à celle-ci où le citoyen campe.</summary>
        public int PlannedNights { get; set; }
        public int Objects { get; set; }
        public bool Vest { get; set; }
        /// <summary>Niveau de Repos ; null = inconnu, compté sans Campeur pro ni plafond relevé.</summary>
        public int? RecluseLevel { get; set; }
        /// <summary>Null pour un mort.</summary>
        public CampingOddsDto? Odds { get; set; }
    }
}
