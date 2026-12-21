using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Locking
{
    /// <summary>
    /// Exclusion mutuelle des écritures de synchronisation de ville.
    /// <para>
    /// Remplace l'ancien verrou global unique (<c>MyHordesFetcherService.Lock</c>), qui sérialisait
    /// TOUTES les synchronisations du serveur : au pic de connexions la file dépassait le délai de
    /// nginx et l'API renvoyait des 502. Deux synchronisations ne se gênent que si elles portent sur
    /// la MÊME ville, ce que traduit le verrou par ville.
    /// </para>
    /// <para>
    /// Un traitement qui écrit sur plusieurs villes les verrouille toutes via <see cref="AcquireTownsAsync"/>,
    /// dans un ordre fixe. L'ancien verrou global exclusif (AcquireAllTownsAsync) n'avait plus d'appelant :
    /// retiré avec sa couche lecteur/écrivain, qui interbloquait avec une prise imbriquée de plusieurs villes.
    /// </para>
    /// </summary>
    public sealed class TownSyncLock
    {
        /// <summary>
        /// Un sémaphore par ville. Jamais retiré : une entrée pèse quelques dizaines d'octets et le
        /// nombre de villes vues par une instance reste de l'ordre du millier, alors qu'un retrait
        /// concurrent d'un sémaphore en cours d'acquisition serait une source de bugs subtils.
        /// </summary>
        private readonly ConcurrentDictionary<int, SemaphoreSlim> _townGates = new();

        /// <summary>
        /// Réserve l'écriture sur une ville ; les autres villes continuent de se synchroniser en parallèle.
        /// </summary>
        public async Task<IAsyncDisposable> AcquireTownAsync(int townId)
        {
            var townGate = _townGates.GetOrAdd(townId, _ => new SemaphoreSlim(1, 1));
            await townGate.WaitAsync();
            return new Releaser(townGate);
        }

        /// <summary>
        /// Réserve l'écriture sur un ensemble précis de villes (import de l'historique d'un joueur :
        /// touche plusieurs villes, mais toujours les mêmes, connues à l'avance). Trie et déduplique
        /// avant d'acquérir chaque verrou de ville un par un via <see cref="AcquireTownAsync"/> : l'ordre
        /// fixe est ce qui exclut l'interblocage entre deux appels concurrents aux ensembles qui se
        /// chevauchent, sans bloquer les villes hors de cet ensemble.
        /// </summary>
        public async Task<IAsyncDisposable> AcquireTownsAsync(IEnumerable<int> townIds)
        {
            var sortedIds = townIds.Distinct().OrderBy(id => id).ToList();
            var acquired = new List<IAsyncDisposable>(sortedIds.Count);
            try
            {
                foreach (var townId in sortedIds)
                {
                    acquired.Add(await AcquireTownAsync(townId));
                }
            }
            catch
            {
                for (var i = acquired.Count - 1; i >= 0; i--)
                {
                    await acquired[i].DisposeAsync();
                }
                throw;
            }
            return new MultiReleaser(acquired);
        }

        private sealed class Releaser : IAsyncDisposable
        {
            private readonly SemaphoreSlim _townGate;
            private int _released;

            public Releaser(SemaphoreSlim townGate)
            {
                _townGate = townGate;
            }

            public ValueTask DisposeAsync()
            {
                if (Interlocked.Exchange(ref _released, 1) == 0)
                {
                    _townGate.Release();
                }
                return ValueTask.CompletedTask;
            }
        }

        private sealed class MultiReleaser : IAsyncDisposable
        {
            private readonly List<IAsyncDisposable> _locks;
            private bool _released;

            public MultiReleaser(List<IAsyncDisposable> locks)
            {
                _locks = locks;
            }

            public async ValueTask DisposeAsync()
            {
                if (_released)
                {
                    return;
                }
                _released = true;
                for (var i = _locks.Count - 1; i >= 0; i--)
                {
                    await _locks[i].DisposeAsync();
                }
            }
        }
    }

    /// <summary>
    /// Pont synchrone pour les nombreuses méthodes d'écriture de ce dépôt qui ne sont pas async.
    /// Sans SynchronizationContext sous Kestrel, bloquer le thread appelant le temps de l'acquisition
    /// est sans risque de deadlock (même principe que <c>ReadAsStringAsync().Result</c>, déjà utilisé
    /// ailleurs dans le dépôt pour adapter une API async à un appelant synchrone).
    /// </summary>
    /// <remarks>
    /// Le thread reste bloqué pendant toute l'attente. Passer ces méthodes en async de bout en bout
    /// (interfaces + contrôleurs) si la pression sur le thread pool le justifie un jour.
    /// </remarks>
    public static class TownSyncLockSyncExtensions
    {
        public static IDisposable AcquireTownBlocking(this TownSyncLock townSyncLock, int townId)
        {
            var townLock = townSyncLock.AcquireTownAsync(townId).GetAwaiter().GetResult();
            return new BlockingReleaser(townLock);
        }

        private sealed class BlockingReleaser : IDisposable
        {
            private readonly IAsyncDisposable _inner;
            public BlockingReleaser(IAsyncDisposable inner) => _inner = inner;
            // La libération d'un verrou de ville est synchrone (ValueTask déjà terminée) : aucun blocage ici.
            public void Dispose() => _inner.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
    }
}
