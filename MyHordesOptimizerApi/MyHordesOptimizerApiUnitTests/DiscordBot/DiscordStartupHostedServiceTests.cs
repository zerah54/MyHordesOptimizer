using Discord;
using Discord.WebSocket;
using FluentAssertions;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.DiscordBot.Services;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.DiscordBot
{
    /// <summary>
    /// Sans jeton configuré (ex. API de dev), le bot ne se connecte pas : sinon deux instances
    /// répondent aux mêmes interactions et se les disputent (erreurs 10062 / 40060).
    /// </summary>
    public class DiscordStartupHostedServiceTests
    {
        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("  ")]
        public async Task Sans_jeton_le_bot_ne_se_connecte_pas(string? token)
        {
            using DiscordSocketClient client = new();
            DiscordStartupHostedService service = new(client, new FakeConfiguration(token), new CapturingLogger<DiscordStartupHostedService>());

            await service.StartAsync(CancellationToken.None);
            LoginState stateAfterStart = client.LoginState;
            ConnectionState connectionAfterStart = client.ConnectionState;
            await service.StopAsync(CancellationToken.None);

            stateAfterStart.Should().Be(LoginState.LoggedOut);
            connectionAfterStart.Should().Be(ConnectionState.Disconnected);
        }

        private sealed class FakeConfiguration(string? token) : IDiscordBotConfiguration
        {
            public string? Token { get; } = token;
            public ulong SupportGuildId => 0;
            public ulong SuggestionsChannelId => 0;
            public ulong BugsChannelId => 0;
        }
    }
}
