using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Repository.Interfaces
{
    public interface IMyHordesApiRepository
    {
        Task<Dictionary<string, MyHordesItem>> GetItemsAsync();
        Task<MyHordesUserDetailsDto> GetMeAsync();
        Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync();
        /// <summary>Gazette du jour seule (2e appel minimal de la MAJ outils).</summary>
        Task<MyHordesUserDetailsDto> GetGazetteAsync() => Task.FromResult(new MyHordesUserDetailsDto());
        Task<MyHordesUserDetailsDto> GetMeIdentityAsync();
        Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId);
        Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids);
        Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync();
        Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync();
        Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync();
        Task<List<int>> GetTownListAsync(int? season = null);
        /// <summary>Villes de saison nulle : <c>/json/townlist?season=a</c>.</summary>
        Task<List<int>> GetAlphaTownListAsync();
        Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids);
        Task<MyHordesMap> GetMapDetailsAsync(int mapId);
    }
}
