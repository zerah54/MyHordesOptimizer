using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    public interface IMyHordesOptimizerMapService
    {
        LastUpdateInfoDto UpdateCell(int townId, MyHordesOptimizerCellUpdateDto updateRequest);
        CampImprovementDto UpdateCampImprovement(int townId, CampImprovementUpdateDto request);
        /// <summary>Présence de l'utilisateur courant sur une case, saisie à la main : villes en chaos ou dévastées seulement.</summary>
        void SetMyPosition(int townId, CitizenPositionDto position);
    }
}
