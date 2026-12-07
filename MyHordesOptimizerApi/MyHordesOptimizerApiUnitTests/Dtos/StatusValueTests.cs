using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Status;
using MyHordesOptimizerApi.Extensions;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Dtos
{
    public class StatusValueTests
    {
        [Fact]
        public void Desy_IsReadFromTheGameKeyThirst2()
        {
            StatusValue.Desy.GetDescription().Should().Be("thirst2");
        }
    }
}
