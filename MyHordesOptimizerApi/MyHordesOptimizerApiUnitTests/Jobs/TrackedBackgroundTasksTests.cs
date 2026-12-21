using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi.Services.Impl.Jobs;
using System;
using System.Threading;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Jobs
{
    public class TrackedBackgroundTasksTests
    {
        [Fact]
        public async Task WaitAllAsync_AttendLaFinDesTachesEnCours()
        {
            var tasks = new TrackedBackgroundTasks();
            var release = new TaskCompletionSource();
            var finished = false;
            tasks.Run("job", async () =>
            {
                await release.Task;
                finished = true;
            });

            var wait = tasks.WaitAllAsync(NullLogger.Instance, CancellationToken.None);
            (await Task.WhenAny(wait, Task.Delay(200))).Should().NotBeSameAs(wait, "la tâche n'est pas finie");
            release.SetResult();
            await wait;

            finished.Should().BeTrue();
        }

        [Fact]
        public async Task WaitAllAsync_DelaiDArretDepasse_RendLaMainSansAttendre()
        {
            var tasks = new TrackedBackgroundTasks();
            var release = new TaskCompletionSource();
            tasks.Run("job", () => release.Task);
            using var shutdown = new CancellationTokenSource(TimeSpan.FromMilliseconds(100));

            var act = () => tasks.WaitAllAsync(NullLogger.Instance, shutdown.Token);

            await act.Should().CompleteWithinAsync(TimeSpan.FromSeconds(5));
            release.SetResult();
        }

        [Fact]
        public async Task WaitAllAsync_SansTache_RendLaMainAussitot()
        {
            var tasks = new TrackedBackgroundTasks();
            tasks.Run("job", () => Task.CompletedTask);
            await Task.Delay(50);

            var act = () => tasks.WaitAllAsync(NullLogger.Instance, CancellationToken.None);

            await act.Should().CompleteWithinAsync(TimeSpan.FromSeconds(1));
        }
    }
}
