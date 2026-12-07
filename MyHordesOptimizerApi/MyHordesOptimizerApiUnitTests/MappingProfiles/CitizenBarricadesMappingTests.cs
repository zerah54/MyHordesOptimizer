using AutoMapper;
using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Citizens;
using MyHordesOptimizerApi.MappingProfiles.Citizens;
using MyHordesOptimizerApi.Models;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.MappingProfiles
{
    /// <summary>Barricades à clouer posées chez soi : saisies à la main dans la maison, servies avec elle, absentes d'une saisie qui ne les cite pas.</summary>
    public class CitizenBarricadesMappingTests
    {
        private static IMapper NewMapper()
        {
            return new MapperConfiguration(cfg => cfg.AddMaps(typeof(CitizenMappingProfile).Assembly), NullLoggerFactory.Instance).CreateMapper();
        }

        [Fact]
        public void BarricadesEnBase_ServiesDansLaMaison()
        {
            var citizen = new TownCitizen
            {
                IdTown = 1,
                IdUser = 7,
                IdTownNavigation = new Town { IdTown = 1 },
                IdUserNavigation = new User { IdUser = 7, Name = "Bob" },
                BarricadeCount = 3
            };

            NewMapper().Map<CitizenDto>(citizen).Home.Content.BarricadeCount.Should().Be(3);
        }

        [Fact]
        public void SaisieDeLaMaison_EcritLesBarricades()
        {
            NewMapper().Map<TownCitizen>(new CitizenHomeValueDto { BarricadeCount = 2 }).BarricadeCount.Should().Be(2);
        }

        [Fact]
        public void SaisieSansBarricades_NeLesTouchePas()
        {
            NewMapper().Map<TownCitizen>(new CitizenHomeValueDto { KitchenLevel = 1 }).BarricadeCount.Should().BeNull();
        }
    }
}
