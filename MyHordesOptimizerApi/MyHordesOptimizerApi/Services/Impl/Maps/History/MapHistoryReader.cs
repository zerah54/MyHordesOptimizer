using System.Collections.Generic;
using System.Linq;
using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Models;

namespace MyHordesOptimizerApi.Services.Impl.Maps.History
{
    /// <summary>Lecture de l'historique de la carte : versions visibles et carte reconstruite à une version.</summary>
    public static class MapHistoryReader
    {
        /// <summary>Versions visibles, le jour courant étant max(Town.Day, jour max des en-têtes).</summary>
        public static IReadOnlyList<VersionRef> VisibleVersions(MhoContext db, int townId)
        {
            var headers = db.MapHistoryVersions.AsNoTracking()
                .Where(v => v.IdTown == townId)
                .Select(v => new VersionRef(v.IdMapHistoryVersion, v.Day))
                .ToList();
            if (headers.Count == 0)
            {
                return headers;
            }
            var townDay = db.Towns.Where(t => t.IdTown == townId).Select(t => t.Day).FirstOrDefault();
            var visible = MapHistoryRules.VisibleVersions(headers);
            // Ville passée à un jour sans écriture : le dernier jour journalisé est écoulé lui aussi.
            return townDay > headers.Max(v => v.Day)
                ? visible.GroupBy(v => v.Day).Select(g => g.MaxBy(v => v.Id)!).OrderBy(v => v.Id).ToList()
                : visible;
        }

        /// <summary>Ville détachée telle qu'à la version <paramref name="versionId"/> ; null si cette version n'est pas visible pour la ville.</summary>
        public static Town? TownAt(MhoContext db, int townId, int versionId)
        {
            var version = VisibleVersions(db, townId).FirstOrDefault(v => v.Id == versionId);
            var town = version is null ? null : db.Towns.AsNoTracking().FirstOrDefault(t => t.IdTown == townId);
            if (version is null || town is null)
            {
                return null;
            }
            town.Day = version.Day;

            // ponytail: toutes les lignes <= version chargées puis triées en mémoire ; NOT EXISTS côté SQL si le volume du jour courant pèse.
            var lastOfEachDay = db.MapCellHistories.AsNoTracking()
                .Where(h => h.IdTown == townId && h.IdMapHistoryVersion <= versionId)
                .Select(h => new { h.X, h.Y, h.IdMapHistoryVersion, h.IdMapHistoryVersionNavigation.Day, h.State })
                .ToList()
                .GroupBy(h => (h.X, h.Y, h.Day))
                .Select(g => g.MaxBy(h => h.IdMapHistoryVersion)!)
                .Select(h => (h.X, h.Y, h.IdMapHistoryVersion, State: MapCellState.FromJson(h.State)))
                .ToList();
            var idCells = db.MapCells.Where(c => c.IdTown == townId).Select(c => new { c.X, c.Y, c.IdCell }).ToDictionary(c => (c.X, c.Y), c => c.IdCell);

            var cells = new List<MapCell>();
            foreach (var rowsOfCell in lastOfEachDay.GroupBy(h => (h.X, h.Y)))
            {
                var ordered = rowsOfCell.OrderByDescending(h => h.IdMapHistoryVersion).ToList();
                var cell = new MapCell { IdCell = idCells.GetValueOrDefault(rowsOfCell.Key), IdTown = townId, X = rowsOfCell.Key.X, Y = rowsOfCell.Key.Y };
                ordered[0].State.ApplyTo(cell);
                cell.MapCellItems = ordered[0].State.Items
                    .Select(i => new MapCellItem { IdCell = cell.IdCell, IdItem = i.IdItem, IsBroken = i.IsBroken, Count = i.Count })
                    .ToList();
                // Une ligne ne porte que les fouilles de son jour : on réunit la dernière ligne de chaque jour.
                cell.MapCellDigs = ordered
                    .SelectMany(h => h.State.Digs)
                    .DistinctBy(d => (d.IdUser, d.Day))
                    .Select(d => new MapCellDig { IdCell = cell.IdCell, IdUser = d.IdUser, Day = d.Day, NbSucces = d.NbSucces, NbTotalDig = d.NbTotalDig, IdLastUpdateInfo = d.IdLastUpdateInfo })
                    .ToList();
                cells.Add(cell);
            }
            AttachNavigations(db, cells);
            town.MapCells = cells;
            town.TownCitizens = CitizensAt(db, townId, versionId);
            return town;
        }

        /// <summary>Charge par id les objets, fouilleurs et fraîcheurs (avec auteur) des cases reconstruites.</summary>
        private static void AttachNavigations(MhoContext db, List<MapCell> cells)
        {
            var digs = cells.SelectMany(c => c.MapCellDigs).ToList();
            var cellItems = cells.SelectMany(c => c.MapCellItems).ToList();
            var updateIds = cells.SelectMany(c => new[] { c.IdLastUpdateInfo, c.IdScoutEstimationLastUpdateInfo })
                .Concat(digs.Select(d => d.IdLastUpdateInfo))
                .OfType<int>().Distinct().ToList();
            var itemIds = cellItems.Select(i => i.IdItem).Distinct().ToList();
            var userIds = digs.Select(d => d.IdUser).Distinct().ToList();
            var updates = db.LastUpdateInfos.AsNoTracking().Include(l => l.IdUserNavigation).Where(l => updateIds.Contains(l.IdLastUpdateInfo)).ToDictionary(l => l.IdLastUpdateInfo);
            var items = db.Items.AsNoTracking().Where(i => itemIds.Contains(i.IdItem)).ToDictionary(i => i.IdItem);
            var users = db.Users.AsNoTracking().Where(u => userIds.Contains(u.IdUser)).ToDictionary(u => u.IdUser);

            foreach (var cell in cells)
            {
                cell.IdLastUpdateInfoNavigation = cell.IdLastUpdateInfo is int id ? updates.GetValueOrDefault(id) : null;
                cell.IdScoutEstimationLastUpdateInfoNavigation = cell.IdScoutEstimationLastUpdateInfo is int scoutId ? updates.GetValueOrDefault(scoutId) : null;
            }
            foreach (var item in cellItems)
            {
                item.IdItemNavigation = items.GetValueOrDefault(item.IdItem)!;
            }
            foreach (var dig in digs)
            {
                dig.IdUserNavigation = users.GetValueOrDefault(dig.IdUser)!;
                dig.IdLastUpdateInfoNavigation = dig.IdLastUpdateInfo is int digUpdateId ? updates.GetValueOrDefault(digUpdateId) : null;
            }
        }

        /// <summary>Citoyens actuels placés à leur dernière position journalisée &lt;= version ; sans ligne, position inconnue.</summary>
        private static List<TownCitizen> CitizensAt(MhoContext db, int townId, int versionId)
        {
            var lastStates = db.MapCitizenHistories.AsNoTracking()
                .Where(h => h.IdTown == townId && h.IdMapHistoryVersion <= versionId)
                .ToList()
                .GroupBy(h => h.IdUser)
                .ToDictionary(g => g.Key, g => g.MaxBy(h => h.IdMapHistoryVersion)!);
            var citizens = db.TownCitizens.AsNoTracking()
                .Include(c => c.IdUserNavigation)
                .Where(c => c.IdTown == townId)
                .ToList();
            foreach (var citizen in citizens)
            {
                var state = lastStates.GetValueOrDefault(citizen.IdUser);
                citizen.PositionX = state?.PositionX;
                citizen.PositionY = state?.PositionY;
                citizen.Dead = state is null ? citizen.Dead : state.Dead;
            }
            return citizens;
        }
    }
}
