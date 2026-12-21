using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;

namespace MyHordesOptimizerApi.Services.Interfaces;

public interface IAddonParamSetService
{
    List<AddonParamSetDto> GetMine(int userId);
    AddonParamSetDto Create(int userId, UpsertAddonParamSetRequestDto request);
    AddonParamSetDto Update(int userId, int setId, UpsertAddonParamSetRequestDto request);
    void Delete(int userId, int setId);
}
