using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.DiscordBot.Utility
{
    /// <summary>
    /// Référentiels du jeu lus par le bot, dans les mêmes entrées de cache que FetcherController :
    /// l'invalidation après import (ReferentialCacheKeys) vaut donc aussi pour le bot.
    /// </summary>
    public static class BotReferentials
    {
        private static readonly TimeSpan CacheDuration = TimeSpan.FromHours(4);

        public static List<T> Get<T>(IMemoryCache cache, IServiceScopeFactory scopeFactory, string cacheKey,
            Func<IMyHordesFetcherService, IEnumerable<T>> load)
        {
            return cache.GetOrCreate(cacheKey, entry =>
            {
                entry.SetAbsoluteExpiration(CacheDuration);
                using IServiceScope scope = scopeFactory.CreateScope();
                return load(scope.ServiceProvider.GetRequiredService<IMyHordesFetcherService>()).ToList();
            })!;
        }

        private static readonly Dictionary<string, Task> Loading = new();
        private static readonly Dictionary<string, DateTime> LastFailure = new();
        private static readonly TimeSpan RetryDelay = TimeSpan.FromSeconds(10);

        /// <summary>
        /// Référentiel déjà en cache, sans attendre : sinon null, et un seul chargement est lancé en arrière-plan
        /// (autocomplétion, qui doit répondre en 3 s). Après un échec, pas de nouvel essai avant <see cref="RetryDelay"/>.
        /// </summary>
        public static List<T>? Peek<T>(IMemoryCache cache, IServiceScopeFactory scopeFactory, string cacheKey,
            Func<IMyHordesFetcherService, IEnumerable<T>> load, ILogger logger)
        {
            if (cache.TryGetValue(cacheKey, out List<T>? loaded))
            {
                return loaded;
            }
            lock (Loading)
            {
                bool recentFailure = LastFailure.TryGetValue(cacheKey, out DateTime failedAt) && DateTime.UtcNow - failedAt < RetryDelay;
                if (!recentFailure && (!Loading.TryGetValue(cacheKey, out Task? loading) || loading.IsCompleted))
                {
                    Loading[cacheKey] = Task.Run(() =>
                    {
                        try
                        {
                            Get(cache, scopeFactory, cacheKey, load);
                        }
                        catch (Exception e)
                        {
                            logger.LogWarning(e, "Chargement du référentiel {CacheKey} impossible", cacheKey);
                            lock (Loading)
                            {
                                LastFailure[cacheKey] = DateTime.UtcNow;
                            }
                        }
                    });
                }
            }
            return null;
        }
    }
}
