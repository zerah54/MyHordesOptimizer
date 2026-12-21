using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Services.Impl
{
    /// <inheritdoc cref="IETagVersionService"/>
    public class ETagVersionService : IETagVersionService
    {
        private readonly MhoContext _dbContext;

        public ETagVersionService(MhoContext dbContext)
        {
            _dbContext = dbContext;
        }

        public string? GetVersion(ETagResource resource, int? id, int currentUserId)
            => resource switch
            {
                ETagResource.Bank => id.HasValue ? BankVersion(id.Value) : null,
                ETagResource.Citizens => id.HasValue ? CitizensVersion(id.Value) : null,
                ETagResource.WishList => id.HasValue ? WishListVersion(id.Value) : null,
                ETagResource.Map => id.HasValue ? MapVersion(id.Value) : null,
                ETagResource.MapDigs => id.HasValue ? MapDigsVersion(id.Value) : null,
                ETagResource.NoteMyTown => NoteVersion(_dbContext.TownNotes.Where(n => n.IdUserAuthor == currentUserId).Select(n => n.UpdatedAt)),
                ETagResource.NoteMyUser => NoteVersion(_dbContext.UserNotes.Where(n => n.IdUserAuthor == currentUserId && n.IdTown == 0).Select(n => n.UpdatedAt)),
                ETagResource.NoteUser => id.HasValue
                    ? NoteVersion(_dbContext.UserNotes.Where(n => n.IdUserAuthor == currentUserId && n.IdUserTarget == id.Value && n.IdTown == 0).Select(n => n.UpdatedAt))
                    : null,
                ETagResource.NoteMyCitizen => id.HasValue
                    ? NoteVersion(_dbContext.UserNotes.Where(n => n.IdUserAuthor == currentUserId && n.IdTown == _dbContext.ResolveTownId(id.Value)).Select(n => n.UpdatedAt))
                    : null,
                ETagResource.NoteMyCitizenForUser => id.HasValue
                    ? NoteVersion(_dbContext.UserNotes.Where(n => n.IdUserAuthor == currentUserId && n.IdUserTarget == id.Value && n.IdTown != 0).Select(n => n.UpdatedAt))
                    : null,
                _ => null
            };

        // Fetcher/Bank sans townId synchronise MyHordes en écriture (voir MyHordesFetcherService.GetBankAsync()) :
        // pas de version bon marché possible pour ce chemin, on ne met jamais en cache.
        // Town.Day inclus : il décide des versions visibles (voir BankHistoryRules.VisibleVersions).
        private string? BankVersion(int mapId)
        {
            var townId = _dbContext.ResolveTownId(mapId);
            var version = CountMaxVersion(_dbContext.TownBankSnapshots.Where(x => x.IdTown == townId).Select(x => (int?)x.IdLastUpdateInfo));
            if (version is null) return null;
            var day = _dbContext.Towns.Where(t => t.IdTown == townId).Select(t => t.Day).FirstOrDefault();
            return $"{version}:{day}";
        }

        // Empreinte de tout ce que sert MyHordesFetcherService.GetCitizens : beaucoup de champs s'écrivent sans IdLastUpdateInfo
        // (campings, chaussures, contenu du sac...), d'où les valeurs elles-mêmes plutôt qu'un count:max.
        private string? CitizensVersion(int mapId)
        {
            var townId = _dbContext.ResolveTownId(mapId);
            var lastUpdateIds = new HashSet<int>();
            var citizens = _dbContext.TownCitizens.Where(c => c.IdTown == townId);
            var rows = RowsOf(citizens, lastUpdateIds);
            if (rows.Count == 0) return null;

            var bagItems = _dbContext.BagItems.Where(i => citizens.Any(c => c.IdBag == i.IdBag));
            var chestItems = _dbContext.ChestItems.Where(i => citizens.Any(c => c.IdChest == i.IdChest));
            // Ids calculés une fois : MySQL ne sait pas semi-joindre un OR de deux EXISTS (sous-requête dépendante par objet).
            var itemIds = bagItems.Select(i => i.IdItem).Union(chestItems.Select(i => i.IdItem)).ToList();
            var items = _dbContext.Items.Where(it => itemIds.Contains(it.IdItem));
            var cadavers = _dbContext.TownCadavers.Where(c => c.IdTown == townId);
            rows.AddRange(RowsOf(_dbContext.Bags.Where(b => citizens.Any(c => c.IdBag == b.IdBag)), lastUpdateIds));
            rows.AddRange(RowsOf(bagItems, lastUpdateIds));
            rows.AddRange(RowsOf(_dbContext.Chests.Where(ch => citizens.Any(c => c.IdChest == ch.IdChest)), lastUpdateIds));
            rows.AddRange(RowsOf(chestItems, lastUpdateIds));
            rows.AddRange(RowsOf(items, lastUpdateIds));
            rows.AddRange(RowsOf(_dbContext.TownCitizenDailyActions.Where(a => a.IdTown == townId), lastUpdateIds));
            rows.AddRange(RowsOf(cadavers, lastUpdateIds));
            rows.AddRange(RowsOf(_dbContext.CauseOfDeaths.Where(cd => cadavers.Any(c => c.CauseOfDeath == cd.Dtype)), lastUpdateIds));
            rows.AddRange(Serialized("ItemProperty", items.Select(it => new { it.IdItem, Names = it.PropertyNames.Select(p => p.Name).OrderBy(n => n).ToList() })));
            rows.AddRange(Serialized(nameof(User), _dbContext.Users.Where(u => citizens.Any(c => c.IdUser == u.IdUser)).Select(u => new { u.IdUser, u.Name, u.Avatar })));
            rows.AddRange(Serialized(nameof(Town), _dbContext.Towns.Where(t => t.IdTown == townId).Select(t => new { t.IdShaman, t.IdGuide, t.IdCata })));
            rows.AddRange(Serialized(nameof(LastUpdateInfo), _dbContext.LastUpdateInfos.Where(l => lastUpdateIds.Contains(l.IdLastUpdateInfo) && l.IdUserNavigation != null)
                .Select(l => new { l.IdUserNavigation!.IdUser, l.IdUserNavigation.Name }).Distinct()));
            // Tri en mémoire : indépendant de l'ordre renvoyé par la base. SHA256 car string.GetHashCode change à chaque démarrage.
            return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\n', rows.Order(StringComparer.Ordinal)))));
        }

        /// <summary>
        /// Lignes sérialisées avec toutes leurs colonnes mappées par EF (une colonne ajoutée plus tard entre d'office),
        /// en relevant au passage leurs clés étrangères vers LastUpdateInfo dans <paramref name="lastUpdateIds"/>.
        /// </summary>
        private List<string> RowsOf<T>(IQueryable<T> query, HashSet<int> lastUpdateIds) where T : class
        {
            var entityType = _dbContext.Model.FindEntityType(typeof(T))!;
            var properties = entityType.GetProperties().Where(p => p.PropertyInfo is not null).ToList();
            var lastUpdateProperties = entityType.GetForeignKeys()
                .Where(fk => fk.PrincipalEntityType.ClrType == typeof(LastUpdateInfo))
                .SelectMany(fk => fk.Properties)
                .ToList();
            var entities = query.AsNoTracking().ToList();
            lastUpdateIds.UnionWith(entities.SelectMany(row => lastUpdateProperties.Select(p => p.PropertyInfo!.GetValue(row))).OfType<int>());
            return Serialized(entityType.ShortName(), entities.Select(row => properties.Select(p => p.PropertyInfo!.GetValue(row))));
        }

        /// <summary>Préfixe = table d'origine : deux lignes de même forme venant de tables différentes ne se confondent pas.</summary>
        private static List<string> Serialized<T>(string prefix, IEnumerable<T> rows)
            => rows.Select(row => prefix + JsonSerializer.Serialize(row)).ToList();

        // Une seule colonne (Town.WishlistDateUpdate), pas d'agrégation : voir WishListService.GetWishListByResolvedTownId.
        private string? WishListVersion(int mapId)
        {
            var townId = _dbContext.ResolveTownId(mapId);
            var updated = _dbContext.Towns.Where(t => t.IdTown == townId).Select(t => t.WishlistDateUpdate).FirstOrDefault();
            return updated.HasValue ? updated.Value.Ticks.ToString() : null;
        }

        // Empreinte de tout ce que sert MyHordesFetcherService.GetMap (voir MapMappingProfile) : fouilles, campements,
        // positions des citoyens et Town.Day (niveau de campement courant) changent sans nouvel IdLastUpdateInfo.
        private string? MapVersion(int mapId)
        {
            var townId = _dbContext.ResolveTownId(mapId);
            var lastUpdateIds = new HashSet<int>();
            var cells = _dbContext.MapCells.Where(c => c.IdTown == townId);
            var rows = RowsOf(cells, lastUpdateIds);
            if (rows.Count == 0) return null;

            var cellItems = _dbContext.MapCellItems.Where(i => cells.Any(c => c.IdCell == i.IdCell));
            var digs = _dbContext.MapCellDigs.Where(d => cells.Any(c => c.IdCell == d.IdCell));
            var citizens = _dbContext.TownCitizens.Where(c => c.IdTown == townId);
            rows.AddRange(RowsOf(cellItems, lastUpdateIds));
            rows.AddRange(RowsOf(digs, lastUpdateIds));
            rows.AddRange(Serialized(nameof(TownCitizen), citizens.Select(c => new { c.IdUser, c.PositionX, c.PositionY, c.Dead })));
            rows.AddRange(Serialized(nameof(User), _dbContext.Users.Where(u => citizens.Any(c => c.IdUser == u.IdUser)).Select(u => new { u.IdUser, u.Name, u.Avatar })));
            // Seuls les champs de Town servis par MapMappingProfile : wishlist, rôles, score… n'invalident pas la carte.
            rows.AddRange(Serialized(nameof(Town), _dbContext.Towns.Where(t => t.IdTown == townId)
                .Select(t => new { t.IdTown, t.Day, t.IsChaos, t.IsDevasted, t.IsDoorOpen, t.Height, t.Width, t.X, t.Y, t.WaterWell })));
            // Ids calculés une fois : même raison que dans CitizensVersion.
            var itemIds = cellItems.Select(i => i.IdItem).Distinct().ToList();
            rows.AddRange(RowsOf(_dbContext.Items.Where(it => itemIds.Contains(it.IdItem)), lastUpdateIds));
            rows.AddRange(Serialized(nameof(LastUpdateInfo), _dbContext.LastUpdateInfos.Where(l => lastUpdateIds.Contains(l.IdLastUpdateInfo))
                .Select(l => new { l.IdLastUpdateInfo, l.DateUpdate, l.IdUser, UserName = l.IdUserNavigation != null ? l.IdUserNavigation.Name : null })));
            // Zones d'âmes servies avec la carte ; leur réduction par le sol passe déjà par les empreintes des cases.
            rows.AddRange(Serialized(nameof(MapSoulZone), _dbContext.MapSoulZones.Where(z => z.IdTown == townId).Select(z => new { z.X, z.Y, z.CreatedAt })));
            rows.Add(MapHistoryFingerprint(townId));
            return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(string.Join('\n', rows.Order(StringComparer.Ordinal)))));
        }

        private string? MapDigsVersion(int mapId)
        {
            var townId = _dbContext.ResolveTownId(mapId);
            var digs = CountMaxVersion(_dbContext.MapCellDigs.Where(d => d.IdCellNavigation.IdTown == townId).Select(d => d.IdLastUpdateInfo));
            return digs is null ? null : $"{digs}:{MapHistoryFingerprint(townId)}";
        }

        /// <summary>En-têtes de l'historique de la carte et Town.Day, qui décident des versions visibles (voir MapHistoryReader.VisibleVersions).</summary>
        private string MapHistoryFingerprint(int townId)
        {
            var headers = CountMaxVersion(_dbContext.MapHistoryVersions.Where(v => v.IdTown == townId).Select(v => (int?)v.IdMapHistoryVersion));
            var day = _dbContext.Towns.Where(t => t.IdTown == townId).Select(t => t.Day).FirstOrDefault();
            return $"{nameof(MapHistoryVersion)}{headers}:{day}";
        }

        // Nombre et maximum calculés par la base en une requête, sans rapatrier toutes les lignes.
        // Au plus une ligne (GROUP BY constant), lue côté client : un FirstOrDefault en SQL lève l'avertissement EF 10103.
        private static string? CountMaxVersion(IQueryable<int?> idLastUpdateInfos)
        {
            var aggregate = idLastUpdateInfos
                .GroupBy(_ => 1)
                .Select(group => new { Count = group.Count(), Max = group.Max(id => id ?? 0) })
                .AsEnumerable()
                .FirstOrDefault();
            if (aggregate is null) return null;
            return $"{aggregate.Count}:{aggregate.Max}";
        }

        private static string? NoteVersion(IQueryable<DateTime> updatedAtValues)
        {
            var aggregate = updatedAtValues
                .GroupBy(_ => 1)
                .Select(group => new { Count = group.Count(), Max = group.Max() })
                .AsEnumerable()
                .FirstOrDefault();
            if (aggregate is null) return null;
            return $"{aggregate.Count}:{aggregate.Max.Ticks}";
        }
    }
}
