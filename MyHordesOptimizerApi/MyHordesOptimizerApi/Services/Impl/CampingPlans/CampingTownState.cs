using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using System.Collections.Generic;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>Ce que le calcul d'une nuit lit de la ville.</summary>
    /// <param name="Devastated">Dévastation réelle la nuit calculée ; null = pas encore connue, celle prévue dans le plan compte.</param>
    public sealed record CampingTownState(TownType TownType, int Day, bool? Devastated, bool Phare,
        IReadOnlyDictionary<(int X, int Y), CampingCellState> Cells, IReadOnlyDictionary<int, CampingCitizenState> Citizens);

    /// <summary>Case de la carte ; l'aménagement est celui du jour de sa saisie, sans la perte des nuits suivantes.</summary>
    public sealed record CampingCellState(int Distance, int Zombies, CampingBuildingState? Building, int? ImprovementLevel, int? ImprovementDay);

    /// <summary>Bâtiment d'une case ; <paramref name="BuryCount"/> à 0 une fois déterré, <paramref name="Capacity"/> à -1 sans limite de places.</summary>
    public sealed record CampingBuildingState(int Bonus, int Capacity, int BuryCount);

    /// <param name="CampingCount">Campings saisis sur la liste des citoyens.</param>
    /// <param name="CampItems">Objets de camping intacts dans le sac.</param>
    public sealed record CampingCitizenState(string? JobUid, bool IsDead, int CampingCount, int? RecluseLevel, int CampItems, bool Vest);
}
