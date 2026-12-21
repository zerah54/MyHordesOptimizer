using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Locks
{
    /// <summary>Libère périodiquement les verrous inactifs d'un registre et en informe les villes concernées.</summary>
    public abstract class LockSweeperBase<TKey> : BackgroundService where TKey : notnull
    {
        public static readonly TimeSpan Period = TimeSpan.FromSeconds(5);

        private readonly InMemoryLockRegistry<TKey> _registry;
        private readonly ILogger _logger;

        protected LockSweeperBase(InMemoryLockRegistry<TKey> registry, ILogger logger)
        {
            _registry = registry;
            _logger = logger;
        }

        /// <summary>Diffuse la libération du verrou <paramref name="key"/> à sa ville.</summary>
        protected abstract Task BroadcastReleasedAsync(TKey key);

        protected override async Task ExecuteAsync(CancellationToken stoppingToken)
        {
            using var timer = new PeriodicTimer(Period);
            try
            {
                while (await timer.WaitForNextTickAsync(stoppingToken))
                {
                    try
                    {
                        await SweepOnceAsync();
                    }
                    catch (Exception e)
                    {
                        _logger.LogError(e, "{Sweeper} sweep failed", GetType().Name);
                    }
                }
            }
            catch (OperationCanceledException)
            {
            }
        }

        public async Task SweepOnceAsync()
        {
            foreach (var key in _registry.ExpireIdle())
            {
                // Les clés sont déjà retirées du registre : un échec de diffusion est perdu, il est donc journalisé
                // sans empêcher la diffusion des autres.
                try
                {
                    await BroadcastReleasedAsync(key);
                }
                catch (Exception e)
                {
                    _logger.LogError(e, "{Sweeper} broadcast failed for {Key}", GetType().Name, key);
                }
            }
        }
    }
}
