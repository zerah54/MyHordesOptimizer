using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.Citizen;
using MyHordesOptimizerApi.Dtos.ExternalTools.GestHordes.MajCase;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Repository.Interfaces.ExternalTools
{
    public interface IGestHordesRepository
    {
        /// <summary>Mise à jour /majScript ; avec une case, ses relevés partent dans le même appel.</summary>
        Task UpdateAsync(GestHordesMajScriptRequest? cell);
        Task UpdateGHZoneRegenAsync(string sessid, List<dynamic> cellToUpdate);
        Task UpdateCitizenAsync(GestHordesMajCitizenRequest ghUpdateCitizenRequest);
        Task UpdateCellItemAsync(GestHordesMajCaseRequestDto request);
    }
}
