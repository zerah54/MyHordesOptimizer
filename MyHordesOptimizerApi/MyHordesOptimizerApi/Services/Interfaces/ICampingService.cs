using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    public interface ICampingService
    {
        CampingOddsDto CalculateCamping(CampingParametersDto campingParametersDto);
        CampingGroupResultDto CalculateGroup(CampingGroupParametersDto group);
        CampingBonusDto GetBonus();
        List<CampingResultDto> GetResults();
        /// <summary>Places pour se cacher dans un bâtiment : limitées à 3 tant qu'il est enseveli ; -1 sans limite.</summary>
        int GetBuildingCampingCapacity(int capacity, int buryCount);
    }
}
