using FluentAssertions;
using MyHordesOptimizerApi.Hubs;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Hubs
{
    public class TownPresenceRegistryTests
    {
        [Fact]
        public void Join_RenvoieLesUtilisateursDistinctsDeLaVille()
        {
            var registry = new TownPresenceRegistry();
            registry.Join(1, "c1", 10);
            registry.Join(2, "c9", 99);

            var users = registry.Join(1, "c2", 10);

            users.Should().Equal(10);
            registry.IsPresent(1, "c1").Should().BeTrue();
            registry.IsPresent(1, "c9").Should().BeFalse();
        }

        [Fact]
        public void Leave_ConnexionAbsente_RenvoieNull()
        {
            var registry = new TownPresenceRegistry();
            registry.Join(1, "c1", 10);

            registry.Leave(1, "inconnue").Should().BeNull();
            registry.Leave(2, "c1").Should().BeNull();
        }

        [Fact]
        public void Leave_DerniereConnexion_RetireLaVilleEtRenvoieUneListeVide()
        {
            var registry = new TownPresenceRegistry();
            registry.Join(1, "c1", 10);

            registry.Leave(1, "c1").Should().BeEmpty();

            registry.Snapshot().Should().NotContainKey(1);
        }

        [Fact]
        public void Join_ApresDepartDuDernier_PresenceConservee()
        {
            // Course corrigée : la ville vidée puis retirée ne doit pas emporter une arrivée qui la suit.
            var registry = new TownPresenceRegistry();
            registry.Join(1, "c1", 10);
            registry.Leave(1, "c1");

            registry.Join(1, "c2", 20);

            registry.IsPresent(1, "c2").Should().BeTrue();
            registry.Snapshot()[1].Should().ContainKey("c2");
        }

        [Fact]
        public void Leave_AutreConnexionDuMemeUtilisateur_LeGardePresent()
        {
            var registry = new TownPresenceRegistry();
            registry.Join(1, "c1", 10);
            registry.Join(1, "c2", 10);

            registry.Leave(1, "c1").Should().Equal(10);
        }
    }
}
