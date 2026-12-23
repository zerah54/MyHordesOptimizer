using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models.ExternalTools;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Jobs;
using MyHordesOptimizerApi.Services.Interfaces.ExternalTools;
using Serilog.Context;
using System;
using System.Threading;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Services.Impl.ExternalTools
{
    /// <summary>
    /// Exécute une mise à jour des outils externes hors du cycle de vie de la requête HTTP, pour que
    /// le client puisse en suivre l'avancement outil par outil au lieu d'attendre la fin.
    /// Singleton : l'état survit à la requête qui l'a déclenché. Service hébergé : un arrêt de
    /// l'application attend les mises à jour en cours (délai d'arrêt de l'hôte).
    /// </summary>
    public class ExternalToolsUpdateJobRunner : IHostedService
    {
        private readonly IServiceScopeFactory _scopeFactory;
        private readonly ILogger<ExternalToolsUpdateJobRunner> _logger;
        private readonly ExternalToolsUpdateJobStore _store = new();
        private readonly TrackedBackgroundTasks _running = new();

        public ExternalToolsUpdateJobRunner(IServiceScopeFactory scopeFactory, ILogger<ExternalToolsUpdateJobRunner> logger)
        {
            _scopeFactory = scopeFactory;
            _logger = logger;
        }

        public ExternalToolsUpdateJobState GetState(Guid jobId, int userId)
        {
            return _store.GetState(jobId, userId);
        }

        public Task StartAsync(CancellationToken cancellationToken) => Task.CompletedTask;

        public Task StopAsync(CancellationToken cancellationToken) => _running.WaitAllAsync(_logger, cancellationToken);

        /// <summary>
        /// Démarre une mise à jour en tâche de fond, identifiée par le JobId de l'état retourné.
        /// Plusieurs lancements du même joueur peuvent tourner en parallèle (voir
        /// <see cref="ExternalToolsUpdateJobStore"/>) : le client suit chacun via son propre JobId.
        /// Les unités sont déclarées de façon synchrone : l'état retourné porte donc déjà tous les
        /// outils sollicités, en « pending ».
        /// Le contexte utilisateur est capturé ici — le scope de fond n'a aucune requête HTTP, et
        /// le nom d'utilisateur, posé par JwtActionFilter, serait sinon perdu et écrit à null dans
        /// LastUpdateInfo. TownDetail (le claim JWT courant) est capturé pour la même raison : sans
        /// lui, la détection de dérive de ville du scope de fond compare toujours à null et réémet un
        /// token à chaque appel au lieu de seulement en cas de dérive réelle (voir I2).
        /// </summary>
        public ExternalToolsUpdateJobState TryStart(int userId, string userKey, string? userName, SimpleMeTownDetailDto? townDetail,
            UpdateRequestDto request, string? mhoOrigin, string? mhoAddonVersion, string correlationId, string language = "fr")
        {
            var progress = _store.Reserve(userId, language);

            try
            {
                // Déclaration statique, sans résolution de service : le créneau du joueur est déjà
                // réservé, et toute exception ici le laisserait « en cours » jusqu'à sa péremption.
                ExternalToolsUpdatePlan.Declare(request, progress);
            }
            catch (Exception)
            {
                progress.Complete(DateTime.UtcNow);
                throw;
            }

            _running.Run($"MAJ des outils du joueur {userId}",
                () => RunAsync(progress, userId, userKey, userName, townDetail, request, mhoOrigin, mhoAddonVersion, correlationId));
            return progress.Snapshot();
        }

        /// <summary>
        /// MhoOrigin/MhoAddonVersion/CorrelationId sont capturés ici pour la même raison que
        /// userName ci-dessus : les enrichers Serilog qui les lisent normalement (MyHordesOptimizerEnricher,
        /// WithCorrelationId) lisent le HttpContext de la requête, qui n'existe plus une fois qu'on est
        /// dans ce Task.Run détaché. On les repousse donc nous-mêmes dans le LogContext.
        /// </summary>
        private async Task RunAsync(ExternalToolsUpdateProgress progress,
            int userId,
            string userKey,
            string? userName,
            SimpleMeTownDetailDto? townDetail,
            UpdateRequestDto request,
            string? mhoOrigin,
            string? mhoAddonVersion,
            string correlationId)
        {
            using var _1 = LogContext.PushProperty("MhoOrigin", mhoOrigin);
            using var _2 = LogContext.PushProperty("MhoAddonVersion", mhoAddonVersion);
            using var _3 = LogContext.PushProperty("CorrelationId", correlationId);
            try
            {
                using var scope = _scopeFactory.CreateScope();

                var userInfoProvider = scope.ServiceProvider.GetRequiredService<IUserInfoProvider>();
                userInfoProvider.UserId = userId;
                userInfoProvider.UserKey = userKey;
                userInfoProvider.UserName = userName;
                userInfoProvider.TownDetail = townDetail;

                var externalToolsService = scope.ServiceProvider.GetRequiredService<IExternalToolsService>();
                await externalToolsService.UpdateExternalsTools(request, progress);
            }
            catch (Exception e)
            {
                // Filet pour ce qu'aucune unité n'a rattrapé : aucun outil ne doit rester
                // « pending » une fois le lancement terminé.
                _logger.LogError(e, "Échec de la mise à jour des outils externes du joueur {UserId}", userId);
                progress.FailAllPending(ExternalToolUpdateUnits.Job, PlayerMessages.ForToolFailure(e).In(progress.Language));
            }
            finally
            {
                progress.Complete(DateTime.UtcNow);
            }
        }
    }
}
