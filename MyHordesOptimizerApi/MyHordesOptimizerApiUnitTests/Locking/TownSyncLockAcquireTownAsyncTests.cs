using FluentAssertions;
using MyHordesOptimizerApi.Services.Impl.Locking;
using System;
using System.Threading.Tasks;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Locking
{
    public class TownSyncLockAcquireTownAsyncTests
    {
        private static readonly TimeSpan ShortWait = TimeSpan.FromMilliseconds(300);

        [Fact]
        public async Task AcquireTownAsync_MemeVille_AttendLaLiberation()
        {
            var townSyncLock = new TownSyncLock();
            var first = await townSyncLock.AcquireTownAsync(1);

            var second = townSyncLock.AcquireTownAsync(1);
            (await Task.WhenAny(second, Task.Delay(ShortWait))).Should().NotBeSameAs(second);

            await first.DisposeAsync();
            (await Task.WhenAny(second, Task.Delay(TimeSpan.FromSeconds(5)))).Should().BeSameAs(second);
            await (await second).DisposeAsync();
        }

        [Fact]
        public async Task AcquireTownAsync_VillesDifferentes_NeSeBloquentPas()
        {
            var townSyncLock = new TownSyncLock();
            await using var first = await townSyncLock.AcquireTownAsync(1);

            var other = townSyncLock.AcquireTownAsync(2);

            (await Task.WhenAny(other, Task.Delay(TimeSpan.FromSeconds(5)))).Should().BeSameAs(other);
            await (await other).DisposeAsync();
        }

        [Fact]
        public async Task DisposeAsync_Double_NeLibereQuUneFois()
        {
            var townSyncLock = new TownSyncLock();
            var first = await townSyncLock.AcquireTownAsync(1);
            await first.DisposeAsync();
            await first.DisposeAsync();

            var second = await townSyncLock.AcquireTownAsync(1);
            var third = townSyncLock.AcquireTownAsync(1);

            (await Task.WhenAny(third, Task.Delay(ShortWait))).Should().NotBeSameAs(third, "un double Dispose ne doit pas ouvrir une seconde place");
            await second.DisposeAsync();
            await (await third).DisposeAsync();
        }
    }
}
