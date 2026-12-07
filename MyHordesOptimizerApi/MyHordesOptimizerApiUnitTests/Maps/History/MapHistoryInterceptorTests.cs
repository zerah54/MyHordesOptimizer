using FluentAssertions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Impl.Maps.History;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Maps.History
{
    public class MapHistoryInterceptorTests
    {
        [Theory]
        [InlineData(nameof(MapCell.IdLastUpdateInfo))]
        [InlineData(nameof(MapCell.IdFloorLastUpdateInfo))]
        public void DatesDeReleve_NeSuffisentPasASuivreLaCase(string property)
        {
            MapHistoryInterceptor.IsDateOnlyProperty(property).Should().BeTrue();
        }

        [Fact]
        public void ChampDeContenu_SuitLaCase()
        {
            MapHistoryInterceptor.IsDateOnlyProperty(nameof(MapCell.NbZombie)).Should().BeFalse();
        }
    }
}
