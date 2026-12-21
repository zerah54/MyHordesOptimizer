using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Models;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi
{
    public partial class MhoContext : DbContext
    {
        protected IMyHordesOptimizerSqlConfiguration Configuration { get; private set; } = null!;
        protected ILoggerFactory LoggerFactory { get; private set; } = null!;

        // AutoDetect ouvre une connexion et lance SELECT VERSION() : fait une fois par chaîne de connexion et
        // par processus, et non à chaque contexte (Transient, plusieurs par requête). Un échec n'est pas mis en cache.
        private static readonly ConcurrentDictionary<string, ServerVersion> ServerVersionsByConnectionString = new();

        private static ServerVersion GetServerVersion(string connectionString)
        {
            return ServerVersionsByConnectionString.GetOrAdd(connectionString, ServerVersion.AutoDetect);
        }

        public MhoContext(DbContextOptions<MhoContext> options, IMyHordesOptimizerSqlConfiguration configuration, ILoggerFactory loggerFactory)
            : base(options)
        {
            Configuration = configuration;
            LoggerFactory = loggerFactory;
        }

        protected override void OnConfiguring(DbContextOptionsBuilder optionsBuilder)
        {
            optionsBuilder.UseMySql(Configuration.ConnectionString, GetServerVersion(Configuration.ConnectionString), (mysqlOptions) =>
            {
            });
            optionsBuilder.EnableSensitiveDataLogging(false);
            optionsBuilder.UseLoggerFactory(LoggerFactory);
            optionsBuilder.ConfigureWarnings(builder => builder.Ignore(RelationalEventId.MultipleCollectionIncludeWarning));
            base.OnConfiguring(optionsBuilder);
        }

        /// <summary>
        /// Tables du modèle portant une colonne idTown (hors Town et vues), FK déclarée ou non : tout ce qui
        /// suit une ville quand elle change d'IdTown (MigrateTownId) ou est supprimée (DeleteTown).
        /// </summary>
        public IReadOnlyList<(string Table, string Column)> GetTownScopedTables()
        {
            return Model.GetEntityTypes()
                .Where(entityType => entityType.ClrType != typeof(Town) && entityType.GetTableName() != null)
                .Select(entityType => (Table: entityType.GetTableName()!, Column: entityType.FindProperty(nameof(Town.IdTown))?.GetColumnName()))
                .Where(table => table.Column != null)
                .Select(table => (table.Table, table.Column!))
                .Distinct()
                .ToList();
        }

        // Le client (front/addon) envoie toujours le mapId de la ville, jamais le townId stable
        // attribué par l'import global. Si la ville a été migrée vers ce townId, MapId conserve
        // l'ancien mapId d'origine : on retrouve alors la vraie ligne. Sinon (pas encore migrée),
        // la ligne provisoire vit sous IdTown = -mapId (cf. TownMappingProfile) : un townId réel
        // étant toujours positif, ça exclut structurellement toute collision entre les deux espaces.
        public int ResolveTownId(int townId)
        {
            var resolved = this.Towns
                .Where(t => t.MapId == townId)
                .Select(t => (int?)t.IdTown)
                .FirstOrDefault();
            return resolved ?? -townId;
        }

        public async Task<int> ResolveTownIdAsync(int townId)
        {
            var resolved = await this.Towns
                .Where(t => t.MapId == townId)
                .Select(t => (int?)t.IdTown)
                .FirstOrDefaultAsync();
            return resolved ?? -townId;
        }

        public IQueryable<TownCitizen> GetTownCitizen(int townId)
        {
            return this.TownCitizens.Where(townCitizen => townCitizen.IdTown == townId)
                .Include(townCitizen => townCitizen.IdBagNavigation)
                    .ThenInclude(bag => bag!.BagItems)
                        .ThenInclude(bagItem => bagItem.IdItemNavigation)
                            .ThenInclude(item => item.PropertyNames)
                .Include(townCitizen => townCitizen.IdBagNavigation)
                    .ThenInclude(bagItem => bagItem!.IdLastUpdateInfoNavigation)
                        .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdChestNavigation)
                    .ThenInclude(chest => chest!.ChestItems)
                        .ThenInclude(chestItem => chestItem.IdItemNavigation)
                            .ThenInclude(item => item.PropertyNames)
                .Include(townCitizen => townCitizen.IdChestNavigation)
                    .ThenInclude(chest => chest!.IdLastUpdateInfoNavigation)
                        .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateInfoNavigation)
                    .ThenInclude(lastUpdate => lastUpdate.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateInfoGhoulStatusNavigation)
                    .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateInfoHeroicActionNavigation)
                    .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateInfoHomeNavigation)
                    .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateInfoStatusNavigation)
                    .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdLastUpdateChamanicNavigation)
                    .ThenInclude(lastUpdate => lastUpdate!.IdUserNavigation)
                .Include(lastUpdate => lastUpdate.IdUserNavigation)
                .Include(townCitizen => townCitizen.IdTownNavigation)
                    .ThenInclude(town => town.TownCitizenDailyActions)
                        .ThenInclude(townCitizenDailyAction => townCitizenDailyAction.IdLastUpdateInfoNavigation)
                            .ThenInclude(lastUpdate => lastUpdate.IdUserNavigation)
                // Requête unique = produit cartésien sac × coffre × actions quotidiennes de toute la ville (20 s+ sur une grosse ville).
                .AsSplitQuery();
        }
    }
}
