using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordes;
using Newtonsoft.Json;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Dtos
{
    /// <summary>En chaos, MyHordes renvoie la position de la ville pour chaque citoyen : elle ne doit pas être lue.</summary>
    public class MyHordesMapChaosPositionsTests
    {
        private static MyHordesMap Parse(string city)
        {
            var map = JsonConvert.DeserializeObject<MyHordesMap>("{\"city\":" + city + ",\"citizens\":[{\"id\":1,\"x\":7,\"y\":9}]}")!;
            map.ForgetChaosPositions();
            return map;
        }

        [Fact]
        public void Forget_ChaosTown_CitizenPositionsUnknown()
        {
            var citizen = Parse("{\"chaos\":true}").Citizens![0];

            citizen.X.Should().BeNull();
            citizen.Y.Should().BeNull();
        }

        [Fact]
        public void Forget_DevastatedTown_CitizenPositionsUnknown()
        {
            var citizen = Parse("{\"chaos\":false,\"devast\":true}").Citizens![0];

            citizen.X.Should().BeNull();
            citizen.Y.Should().BeNull();
        }

        [Fact]
        public void Forget_NormalTown_CitizenPositionsKept()
        {
            var citizen = Parse("{\"chaos\":false,\"devast\":false}").Citizens![0];

            citizen.X.Should().Be(7);
            citizen.Y.Should().Be(9);
        }
    }
}
