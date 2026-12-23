using Microsoft.AspNetCore.SignalR;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Services.Interfaces;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    public class CampingPlanBroadcaster : ICampingPlanBroadcaster
    {
        private readonly IHubContext<CampingPlansHub> _hubContext;

        public CampingPlanBroadcaster(IHubContext<CampingPlansHub> hubContext)
        {
            _hubContext = hubContext;
        }

        public Task DaySavedAsync(int mapId, CampingDayDto day, string? exceptConnectionId)
        {
            return SendAsync(mapId, CampingPlansHubEvent.DaySaved, day, exceptConnectionId);
        }

        public Task DayDeletedAsync(int mapId, CampingDeletedDayDto day, string? exceptConnectionId)
        {
            return SendAsync(mapId, CampingPlansHubEvent.DayDeleted, day, exceptConnectionId);
        }

        public Task SimulationsChangedAsync(int mapId, string? exceptConnectionId)
        {
            return SendAsync(mapId, CampingPlansHubEvent.SimulationsChanged, new object(), exceptConnectionId);
        }

        private Task SendAsync(int mapId, CampingPlansHubEvent hubEvent, object payload, string? exceptConnectionId)
        {
            var group = mapId.ToString();
            var clients = exceptConnectionId is null ? _hubContext.Clients.Group(group) : _hubContext.Clients.GroupExcept(group, exceptConnectionId);
            return clients.SendAsync(hubEvent.GetDescription(), payload);
        }
    }
}
