using Microsoft.Extensions.Logging;
using System;
using System.Collections.Concurrent;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.Jobs
{
    /// <summary>
    /// Tâches de fond lancées hors requête HTTP. À l'arrêt de l'application, elles sont attendues
    /// jusqu'au délai d'arrêt de l'hôte ; celles qui tournent encore ensuite sont journalisées.
    /// </summary>
    public sealed class TrackedBackgroundTasks
    {
        private readonly ConcurrentDictionary<Task, string> _running = new();

        /// <summary>Lance <paramref name="work"/> sur le pool ; <paramref name="description"/> sert au journal d'arrêt.</summary>
        public void Run(string description, Func<Task> work)
        {
            var task = Task.Run(work);
            _running[task] = description;
            // Enregistrée après l'ajout : une tâche déjà finie est retirée quand même.
            _ = task.ContinueWith(finished => _running.TryRemove(finished, out _), CancellationToken.None,
                TaskContinuationOptions.ExecuteSynchronously, TaskScheduler.Default);
        }

        public async Task WaitAllAsync(ILogger logger, CancellationToken cancellationToken)
        {
            var running = _running.Keys.ToArray();
            if (running.Length == 0)
            {
                return;
            }
            logger.LogInformation("Arrêt : attente de {Count} tâche(s) de fond", running.Length);
            try
            {
                await Task.WhenAll(running).WaitAsync(cancellationToken);
            }
            catch (OperationCanceledException)
            {
                foreach (var description in _running.Values)
                {
                    logger.LogWarning("Arrêt : tâche de fond interrompue avant sa fin : {Job}", description);
                }
            }
        }
    }
}
