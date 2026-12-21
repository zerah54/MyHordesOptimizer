using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;

namespace MyHordesOptimizerApi.Services.Interfaces;

public interface IForumStyleSetService
{
    List<ForumStyleSetDto> GetMine(int userId);
    ForumStyleSetDto Create(int userId, UpsertForumStyleSetRequestDto request);
    ForumStyleSetDto Update(int userId, int setId, UpsertForumStyleSetRequestDto request);
    void Delete(int userId, int setId);
}
