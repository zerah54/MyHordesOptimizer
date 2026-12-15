using System.Threading;
using System.Threading.Tasks;
using Discord;
using Discord.WebSocket;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.DiscordBot.Utility;

namespace MyHordesOptimizerApi.DiscordBot.Services
{
    public class DiscordStartupHostedService : IHostedService
    {
        private readonly DiscordSocketClient _discordSocketClient;
        private readonly IDiscordBotConfiguration _configuration;
        private readonly ILogger<DiscordStartupHostedService> _logger;

        public DiscordStartupHostedService(
            DiscordSocketClient discord,
            IDiscordBotConfiguration configuration,
            ILogger<DiscordStartupHostedService> logger)
        {
            _discordSocketClient = discord;
            _configuration = configuration;
            _logger = logger;

            _discordSocketClient.Log += msg => LogHelper.OnLogAsync(logger, msg);
        }

        /// <summary>Sans jeton (ex. API de dev), le bot reste hors ligne pour ne pas disputer les interactions à la prod.</summary>
        public async Task StartAsync(CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(_configuration.Token))
            {
                _logger.LogInformation("Aucun jeton Discord configuré : bot désactivé");
                return;
            }
            await _discordSocketClient.LoginAsync(TokenType.Bot, _configuration.Token);
            await _discordSocketClient.StartAsync();
        }

        public async Task StopAsync(CancellationToken cancellationToken)
        {
            if (_discordSocketClient.LoginState == LoginState.LoggedOut)
            {
                return;
            }
            await _discordSocketClient.LogoutAsync();
            await _discordSocketClient.StopAsync();
        }
    }
}