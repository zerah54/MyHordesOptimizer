using System.Collections.Generic;
using System.Net;
using System.Threading.Tasks;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Repository.Interfaces;

namespace MyHordesOptimizerApiIntegrationTests.Fakes
{
    /// <summary>Simule une réponse MyHordes en erreur (429/503) sur GetMe, pour tester le repli BDD.</summary>
    public class ThrowingMyHordesApiRepository : IMyHordesApiRepository
    {
        private readonly HttpStatusCode _statusCode;
        private readonly string _message;

        public ThrowingMyHordesApiRepository(HttpStatusCode statusCode, string message)
        {
            _statusCode = statusCode;
            _message = message;
        }

        public Task<Dictionary<string, MyHordesItem>> GetItemsAsync() => Task.FromResult<Dictionary<string, MyHordesItem>>(new());
        public Task<MyHordesUserDetailsDto> GetMeAsync() => throw new MyHordesApiException(_message, _statusCode);
        public Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync() => throw new MyHordesApiException(_message, _statusCode);
        public Task<MyHordesUserDetailsDto> GetMeIdentityAsync() => throw new MyHordesApiException(_message, _statusCode);
        public Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId) => throw new MyHordesApiException(_message, _statusCode);
        public Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids) => Task.FromResult<List<MyHordesUserDto>>(new());
        public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync() => Task.FromResult<Dictionary<string, MyHordesApiPictoDto>>(new());
        public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync() => Task.FromResult<Dictionary<string, MyHordesApiRuinDto>>(new());
        public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync() => Task.FromResult(new Dictionary<string, MyHordesApiBuildingDto>());
        public Task<List<int>> GetTownListAsync(int? season = null) => Task.FromResult<List<int>>(new());
        public Task<List<int>> GetAlphaTownListAsync() => Task.FromResult<List<int>>(new());
        public Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids) => Task.FromResult<List<MyHordesTownDetailsDto>>(new());
        public Task<MyHordesMap> GetMapDetailsAsync(int mapId) => Task.FromResult<MyHordesMap>(null!);
    }
}
