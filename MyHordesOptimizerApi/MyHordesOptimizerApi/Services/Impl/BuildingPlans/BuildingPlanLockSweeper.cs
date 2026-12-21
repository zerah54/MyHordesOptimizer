using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Services.Impl.Locks;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.BuildingPlans
{
    /// <summary>Libère périodiquement les verrous inactifs et en informe les villes concernées.</summary>
    public sealed class BuildingPlanLockSweeper : LockSweeperBase<PlanLockKey>
    {
        private readonly IHubContext<BuildingPlansHub> _hubContext;

        public BuildingPlanLockSweeper(IHubContext<BuildingPlansHub> hubContext, BuildingPlanLockRegistry registry, ILogger<BuildingPlanLockSweeper> logger)
            : base(registry, logger)
        {
            _hubContext = hubContext;
        }

        protected override Task BroadcastReleasedAsync(PlanLockKey key)
        {
            return _hubContext.Clients.Group(key.MapId.ToString())
                .SendAsync(BuildingPlansHubEvent.PlanLockChanged.GetDescription(), new PlanLockDto { PlanId = key.PlanId });
        }
    }
}
