using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Hubs;
using MyHordesOptimizerApi.Services.Impl.Locks;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Expeditions
{
    /// <summary>Libère périodiquement les verrous de blocs inactifs et en informe les villes concernées.</summary>
    public sealed class ExpeditionLockSweeper : LockSweeperBase<ExpeditionLockKey>
    {
        private readonly IHubContext<ExpeditionsHub> _hubContext;

        public ExpeditionLockSweeper(IHubContext<ExpeditionsHub> hubContext, ExpeditionLockRegistry registry, ILogger<ExpeditionLockSweeper> logger)
            : base(registry, logger)
        {
            _hubContext = hubContext;
        }

        protected override Task BroadcastReleasedAsync(ExpeditionLockKey key)
        {
            var dto = new ExpeditionLockDto { Kind = ExpeditionLockDto.KindName(key.Kind), EntityId = key.EntityId };
            return _hubContext.Clients.Group(key.MapId.ToString())
                .SendAsync(ExpeditionsHubEvent.ExpeditionLockChanged.GetDescription(), dto);
        }
    }
}
