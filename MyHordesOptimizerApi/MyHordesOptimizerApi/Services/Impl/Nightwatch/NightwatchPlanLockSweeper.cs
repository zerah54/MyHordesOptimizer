using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Services.Impl.Locks;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Nightwatch
{
    /// <summary>Libère périodiquement les verrous inactifs et en informe les villes concernées.</summary>
    public sealed class NightwatchPlanLockSweeper : LockSweeperBase<NightwatchPlanLockKey>
    {
        private readonly IHubContext<NightwatchPlansHub> _hubContext;

        public NightwatchPlanLockSweeper(IHubContext<NightwatchPlansHub> hubContext, NightwatchPlanLockRegistry registry, ILogger<NightwatchPlanLockSweeper> logger)
            : base(registry, logger)
        {
            _hubContext = hubContext;
        }

        protected override Task BroadcastReleasedAsync(NightwatchPlanLockKey key)
        {
            return _hubContext.Clients.Group(key.MapId.ToString())
                .SendAsync(NightwatchPlansHubEvent.PlanLockChanged.GetDescription(), new PlanLockDto { PlanId = key.PlanId });
        }
    }
}
