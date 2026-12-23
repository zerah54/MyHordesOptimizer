using FluentAssertions;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Towns
{
    /// <summary>Tables vidées par DeleteTown et migrées par MigrateTownId : toutes celles portant un idTown.</summary>
    public class TownScopedTablesTests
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
        public void Les_tables_sans_FK_vers_Town_sont_incluses()
        {
            using var db = new OfflineMhoContext();

            var tables = db.GetTownScopedTables();

            tables.Should().Contain(("TownCitizenPicto", "idTown"));
            tables.Should().Contain(("TownNote", "idTown"));
            tables.Should().Contain(("TownDayState", "idTown"));
            tables.Should().Contain(("TownGhoul", "idTown"));
            tables.Should().Contain(("TownGhoulMeal", "idTown"));
            tables.Should().Contain(("TownGhoulSetting", "idTown"));
            tables.Should().Contain(("UserNote", "idTown"));
            tables.Should().Contain(("MapCell", "idTown"));
            tables.Should().Contain(("TownCitizen", "idTown"));
        }

        [Fact]
        public void Town_et_les_vues_sont_exclues()
        {
            using var db = new OfflineMhoContext();

            var tables = db.GetTownScopedTables();

            tables.Should().NotContain(table => table.Table == "Town");
            tables.Should().NotContain(table => table.Table == "MapCellComplet");
            tables.Should().OnlyHaveUniqueItems();
        }
    }
}
