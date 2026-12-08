using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Gazette
{
    public class TownGazetteModelTests
    {
        private sealed class UnreachableSqlConfiguration : IMyHordesOptimizerSqlConfiguration
        {
            public string ConnectionString => "Server=127.0.0.1;Port=1;Database=mho_test_unreachable;Uid=root;Pwd=root;";
        }

        /// <summary>Version serveur fixée : pas de connexion pour construire le modèle.</summary>
        private sealed class OfflineMhoContext : MhoContext
        {
            public OfflineMhoContext() : base(new DbContextOptionsBuilder<MhoContext>().Options, new UnreachableSqlConfiguration(), NullLoggerFactory.Instance) { }

            protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
            {
                optionsBuilder.UseMySql("Server=127.0.0.1;Database=x;", new MariaDbServerVersion(new System.Version(10, 6, 0)));
            }
        }

        [Fact]
        public void TownGazette_porte_IdTown_pour_suivre_MigrateTownId()
        {
            using var db = new OfflineMhoContext();

            var property = db.Model.FindEntityType(typeof(TownGazette))!.FindProperty(nameof(Town.IdTown))!;

            property.GetColumnName().Should().Be("idTown");
        }
    }
}
