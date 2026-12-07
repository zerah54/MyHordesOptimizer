using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;

namespace MyHordesOptimizerApi.Services.Impl.Maps.History
{
    /// <summary>
    /// Journalise dans le même SaveChanges les changements réels de la carte (cases, objets au sol,
    /// fouilles du jour, position et mort des citoyens) sous forme d'une version par ville.
    /// </summary>
    public sealed class MapHistoryInterceptor : SaveChangesInterceptor
    {
        private readonly IUserInfoProvider _userInfo;

        public MapHistoryInterceptor(IUserInfoProvider userInfo)
        {
            _userInfo = userInfo;
        }

        public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
        {
            Capture(eventData.Context);
            return result;
        }

        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(DbContextEventData eventData, InterceptionResult<int> result,
            CancellationToken cancellationToken = default)
        {
            Capture(eventData.Context);
            return ValueTask.FromResult(result);
        }

        private readonly record struct CellKey(int Town, int X, int Y);

        /// <summary>Case à journaliser : valeurs finales, id en base (null si pas encore insérée), entrée suivie (null si non suivie).</summary>
        private sealed record CellTarget(CellKey Key, MapCell Cell, int? PersistedId, EntityEntry? Entry);

        /// <summary>Propriété de date de relevé : la modifier seule ne justifie pas de suivre la case.</summary>
        public static bool IsDateOnlyProperty(string propertyName) =>
            propertyName is nameof(MapCell.IdLastUpdateInfo) or nameof(MapCell.IdFloorLastUpdateInfo);

        private static bool IsChanged(EntityEntry entry) => entry.State is EntityState.Added or EntityState.Modified or EntityState.Deleted;

        /// <summary>Valeur de clé suivie (temporaire pour une case ajoutée).</summary>
        private static int TrackedIdCell(EntityEntry entry) => (int)entry.Property(nameof(MapCell.IdCell)).CurrentValue!;

        /// <summary>Valeur en base après l'enregistrement : un booléen null à l'insertion prend son défaut SQL (b'0' / b'1').</summary>
        private static object? StoredValue(PropertyEntry property)
        {
            var defaultSql = property.Metadata.GetDefaultValueSql();
            return property.CurrentValue is null && property.EntityEntry.State == EntityState.Added && defaultSql is "b'0'" or "b'1'"
                ? defaultSql == "b'1'"
                : property.CurrentValue;
        }

        private static MapCitizenHistory CitizenLine(EntityEntry entry)
        {
            var citizen = (TownCitizen)entry.Entity;
            return new MapCitizenHistory
            {
                IdTown = citizen.IdTown,
                IdUser = citizen.IdUser,
                PositionX = citizen.PositionX,
                PositionY = citizen.PositionY,
                Dead = (bool?)StoredValue(entry.Property(nameof(TownCitizen.Dead)))
            };
        }

        private void Capture(DbContext? context)
        {
            if (context is not MhoContext db)
            {
                return;
            }
            var tracker = db.ChangeTracker;
            var autoDetect = tracker.AutoDetectChangesEnabled;
            if (autoDetect)
            {
                tracker.DetectChanges();
            }
            tracker.AutoDetectChangesEnabled = false;
            try
            {
                Capture(db, tracker.Entries().ToList());
            }
            finally
            {
                tracker.AutoDetectChangesEnabled = autoDetect;
            }
        }

        private void Capture(MhoContext db, List<EntityEntry> entries)
        {
            var cellEntries = new Dictionary<int, EntityEntry>();
            var floorEntries = new List<EntityEntry>();
            var citizenEntries = new Dictionary<(int Town, int User), EntityEntry>();
            foreach (var entry in entries)
            {
                switch (entry.Entity)
                {
                    case MapCell:
                        cellEntries[TrackedIdCell(entry)] = entry;
                        break;
                    case MapCellItem or MapCellDig when IsChanged(entry):
                        floorEntries.Add(entry);
                        break;
                    case TownCitizen citizen:
                        citizenEntries[(citizen.IdTown, citizen.IdUser)] = entry;
                        break;
                }
            }

            var targets = new Dictionary<CellKey, CellTarget>();
            void AddTracked(EntityEntry cellEntry)
            {
                var cell = (MapCell)cellEntry.Entity;
                if (cellEntry.State != EntityState.Deleted && cell.IdTown.HasValue)
                {
                    var key = new CellKey(cell.IdTown.Value, cell.X, cell.Y);
                    targets.TryAdd(key, new CellTarget(key, cell, cellEntry.State == EntityState.Added ? null : cell.IdCell, cellEntry));
                }
            }
            foreach (var cellEntry in cellEntries.Values)
            {
                if (cellEntry.State == EntityState.Added
                    || (cellEntry.State == EntityState.Modified && cellEntry.Properties.Any(p => p.IsModified && !IsDateOnlyProperty(p.Metadata.Name))))
                {
                    AddTracked(cellEntry);
                }
            }
            var untrackedCellIds = new HashSet<int>();
            foreach (var floorEntry in floorEntries)
            {
                var idCell = TrackedIdCell(floorEntry);
                if (cellEntries.TryGetValue(idCell, out var cellEntry))
                {
                    AddTracked(cellEntry);
                }
                else
                {
                    untrackedCellIds.Add(idCell);
                }
            }
            if (untrackedCellIds.Count > 0)
            {
                foreach (var cell in db.MapCells.AsNoTracking().Where(c => untrackedCellIds.Contains(c.IdCell) && c.IdTown.HasValue).ToList())
                {
                    var key = new CellKey(cell.IdTown!.Value, cell.X, cell.Y);
                    targets.TryAdd(key, new CellTarget(key, cell, cell.IdCell, null));
                }
            }

            var citizens = citizenEntries.Values
                .Where(e => e.Entity is TownCitizen c
                            && ((e.State == EntityState.Added && (c.PositionX.HasValue || c.PositionY.HasValue))
                                || (e.State == EntityState.Modified
                                    && (e.Property(nameof(TownCitizen.PositionX)).IsModified
                                        || e.Property(nameof(TownCitizen.PositionY)).IsModified
                                        || e.Property(nameof(TownCitizen.Dead)).IsModified))))
                .Select(CitizenLine)
                .ToList();

            if (targets.Count == 0 && citizens.Count == 0)
            {
                return;
            }

            var towns = targets.Keys.Select(k => k.Town).Concat(citizens.Select(c => c.IdTown)).Distinct().ToList();
            var days = TownDays(db, entries, towns);
            // Jour effectif unique par ville (contenu, fouilles, en-tête) : jamais en deçà du dernier jour journalisé, pour des jours monotones dans l'ordre des ids.
            var loggedMaxDays = db.MapHistoryVersions.AsNoTracking()
                .Where(v => towns.Contains(v.IdTown))
                .GroupBy(v => v.IdTown)
                .Select(g => new { Town = g.Key, Day = g.Max(v => v.Day) })
                .ToDictionary(g => g.Town, g => g.Day);
            var newDayTowns = new HashSet<int>();
            foreach (var (town, maxDay) in loggedMaxDays)
            {
                if (days[town] > maxDay)
                {
                    newDayTowns.Add(town);
                }
                else
                {
                    days[town] = maxDay;
                }
            }

            var finals = FinalStates(db, targets.Values.ToList(), floorEntries, days);
            var lastStates = LastCellStates(db, towns, targets.Keys);
            var retainedCells = targets.Keys
                .Where(k => !finals[k].SameContentAs(lastStates.GetValueOrDefault(k), days[k.Town]))
                .ToDictionary(k => k, k => finals[k]);

            var lastCitizens = LastCitizens(db, towns, citizens.Select(c => c.IdUser).Distinct().ToList());
            var retainedCitizens = citizens
                .Where(c => !lastCitizens.TryGetValue((c.IdTown, c.IdUser), out var last)
                            || last.PositionX != c.PositionX || last.PositionY != c.PositionY || last.Dead != c.Dead)
                .ToDictionary(c => (c.IdTown, c.IdUser));

            if (retainedCells.Count == 0 && retainedCitizens.Count == 0)
            {
                return;
            }
            var townsWithCells = retainedCells.Keys.Select(k => k.Town).ToHashSet();
            var retainedTowns = townsWithCells.Concat(retainedCitizens.Keys.Select(k => k.Item1)).Distinct().ToList();
            // Historique démarré = au moins une ligne de case ; un citoyen seul ne le démarre jamais (rattachement des villes passées au login).
            var townsWithHistory = db.MapCellHistories.AsNoTracking().Where(h => retainedTowns.Contains(h.IdTown)).Select(h => h.IdTown).Distinct().ToHashSet();
            foreach (var key in retainedCitizens.Keys.Where(k => !townsWithHistory.Contains(k.Item1) && !townsWithCells.Contains(k.Item1)).ToList())
            {
                retainedCitizens.Remove(key);
            }
            var bootstrap = townsWithCells.Except(townsWithHistory).ToList();
            if (bootstrap.Count > 0)
            {
                AddBaseline(db, bootstrap, finals, retainedCells, retainedCitizens, floorEntries, cellEntries, citizenEntries, days);
            }

            var ambientUser = MapHistoryScope.Current?.UserId ?? 0;
            int? author = ambientUser > 0 ? ambientUser : _userInfo.UserId > 0 ? _userInfo.UserId : null;
            foreach (var town in towns)
            {
                var cellLines = retainedCells.Where(r => r.Key.Town == town).ToList();
                var citizenLines = retainedCitizens.Values.Where(c => c.IdTown == town).ToList();
                if (cellLines.Count == 0 && citizenLines.Count == 0)
                {
                    continue;
                }
                if (newDayTowns.Contains(town))
                {
                    CompactElapsedDays(db, town, days[town]);
                }
                var version = new MapHistoryVersion
                {
                    IdTown = town,
                    Day = days[town],
                    DateUpdate = DateTime.UtcNow,
                    IdUser = author
                };
                foreach (var (key, state) in cellLines)
                {
                    version.MapCellHistories.Add(new MapCellHistory { IdTown = town, X = key.X, Y = key.Y, State = state.ToJson() });
                }
                foreach (var citizen in citizenLines)
                {
                    version.MapCitizenHistories.Add(citizen);
                }
                db.MapHistoryVersions.Add(version);
            }
        }

        /// <summary>Au premier jour nouveau d'une ville (jour &gt; dernier jour journalisé), chaque jour écoulé ne garde que la dernière ligne de chaque case et citoyen, sur sa dernière version (idempotent).</summary>
        private static void CompactElapsedDays(MhoContext db, int town, int day)
        {
            var headers = db.MapHistoryVersions.AsNoTracking()
                .Where(v => v.IdTown == town && v.Day < day)
                .Select(v => new VersionRef(v.IdMapHistoryVersion, v.Day))
                .ToList();
            var purged = MapHistoryRules.VersionsToPurge(headers, day).ToHashSet();
            foreach (var dayGroup in headers.Where(v => purged.Contains(v.Id)).GroupBy(v => v.Day))
            {
                var dayIds = headers.Where(v => v.Day == dayGroup.Key).Select(v => v.Id).ToList();
                var lastId = dayIds.Max();
                var purgedIds = dayGroup.Select(v => v.Id).ToList();
                // Auto-jointure en SQL brut : MySQL refuse un DELETE dont une sous-requête lit la table cible (erreur 1093). Ids entiers lus en base.
                var purgedList = string.Join(",", purgedIds);
                var dayList = string.Join(",", dayIds);
                var supersededCells = "DELETE h FROM MapCellHistory h JOIN MapCellHistory o ON o.idTown = h.idTown AND o.x = h.x AND o.y = h.y AND o.idMapHistoryVersion > h.idMapHistoryVersion "
                                      + $"WHERE h.idMapHistoryVersion IN ({purgedList}) AND o.idMapHistoryVersion IN ({dayList})";
                var supersededCitizens = "DELETE h FROM MapCitizenHistory h JOIN MapCitizenHistory o ON o.idTown = h.idTown AND o.idUser = h.idUser AND o.idMapHistoryVersion > h.idMapHistoryVersion "
                                         + $"WHERE h.idMapHistoryVersion IN ({purgedList}) AND o.idMapHistoryVersion IN ({dayList})";
                db.Database.ExecuteSqlRaw(supersededCells);
                db.Database.ExecuteSqlRaw(supersededCitizens);
                db.MapCellHistories.Where(h => purgedIds.Contains(h.IdMapHistoryVersion))
                    .ExecuteUpdate(s => s.SetProperty(h => h.IdMapHistoryVersion, lastId));
                db.MapCitizenHistories.Where(h => purgedIds.Contains(h.IdMapHistoryVersion))
                    .ExecuteUpdate(s => s.SetProperty(h => h.IdMapHistoryVersion, lastId));
            }
            if (purged.Count > 0)
            {
                db.MapHistoryVersions.Where(v => purged.Contains(v.IdMapHistoryVersion)).ExecuteDelete();
            }
        }

        /// <summary>Jour par ville : celui du contexte ambiant pour sa ville, sinon Town.Day suivi, sinon lu en base.</summary>
        private static Dictionary<int, int> TownDays(MhoContext db, List<EntityEntry> entries, List<int> towns)
        {
            var days = entries
                .Where(e => e.Entity is Town town && towns.Contains(town.IdTown) && e.State != EntityState.Deleted)
                .Select(e => (Town)e.Entity)
                .GroupBy(t => t.IdTown)
                .ToDictionary(g => g.Key, g => g.First().Day);
            if (MapHistoryScope.Current is { IdTown: { } ambientTown, Day: { } ambientDay } && towns.Contains(ambientTown))
            {
                days[ambientTown] = ambientDay;
            }
            var missing = towns.Where(t => !days.ContainsKey(t)).ToList();
            if (missing.Count > 0)
            {
                foreach (var town in db.Towns.AsNoTracking().Where(t => missing.Contains(t.IdTown)).Select(t => new { t.IdTown, t.Day }).ToList())
                {
                    days[town.IdTown] = town.Day;
                }
            }
            foreach (var town in towns)
            {
                days.TryAdd(town, 0);
            }
            return days;
        }

        /// <summary>État final : champs suivis, sol et fouilles en base corrigés des entrées du contexte.</summary>
        private static Dictionary<CellKey, MapCellState> FinalStates(MhoContext db, List<CellTarget> targets, List<EntityEntry> floorEntries,
            Dictionary<int, int> days)
        {
            var keyById = new Dictionary<int, CellKey>();
            foreach (var target in targets)
            {
                if (target.PersistedId.HasValue)
                {
                    keyById[target.PersistedId.Value] = target.Key;
                }
                if (target.Entry != null)
                {
                    keyById[TrackedIdCell(target.Entry)] = target.Key;
                }
            }

            var items = targets.ToDictionary(t => t.Key, _ => new Dictionary<(int, bool), MapCellItem>());
            var digs = targets.ToDictionary(t => t.Key, _ => new Dictionary<(int, int), MapCellDig>());
            var persistedIds = targets.Where(t => t.PersistedId.HasValue).Select(t => t.PersistedId!.Value).ToList();
            if (persistedIds.Count > 0)
            {
                foreach (var item in db.MapCellItems.AsNoTracking().Where(i => persistedIds.Contains(i.IdCell)).ToList())
                {
                    items[keyById[item.IdCell]][(item.IdItem, item.IsBroken ?? false)] = item;
                }
                var dayValues = days.Values.Distinct().ToList();
                foreach (var dig in db.MapCellDigs.AsNoTracking().Where(d => persistedIds.Contains(d.IdCell) && dayValues.Contains(d.Day)).ToList())
                {
                    digs[keyById[dig.IdCell]][(dig.IdUser, dig.Day)] = dig;
                }
            }

            // Suppressions avant ajouts : un objet retiré puis remis avec la même clé reste présent.
            foreach (var entry in floorEntries.OrderBy(e => e.State == EntityState.Deleted ? 0 : 1))
            {
                if (!keyById.TryGetValue(TrackedIdCell(entry), out var key))
                {
                    continue;
                }
                var deleted = entry.State == EntityState.Deleted;
                switch (entry.Entity)
                {
                    case MapCellItem item when deleted:
                        items[key].Remove((item.IdItem, item.IsBroken ?? false));
                        break;
                    case MapCellItem item:
                        items[key][(item.IdItem, item.IsBroken ?? false)] = item;
                        break;
                    case MapCellDig dig when deleted:
                        digs[key].Remove((dig.IdUser, dig.Day));
                        break;
                    case MapCellDig dig:
                        digs[key][(dig.IdUser, dig.Day)] = dig;
                        break;
                }
            }

            return targets.ToDictionary(t => t.Key, t =>
            {
                var state = MapCellState.From(t.Cell, items[t.Key].Values, digs[t.Key].Values, days[t.Key.Town]);
                if (t.Entry?.State == EntityState.Added)
                {
                    foreach (var property in t.Entry.Properties.Where(p => state.Fields.ContainsKey(p.Metadata.Name)))
                    {
                        state.Fields[property.Metadata.Name] = StoredValue(property);
                    }
                }
                return state;
            });
        }

        /// <summary>Dernier état journalisé des cases candidates (une requête, filtrée en mémoire).</summary>
        private static Dictionary<CellKey, MapCellState> LastCellStates(MhoContext db, List<int> towns, ICollection<CellKey> keys)
        {
            if (keys.Count == 0)
            {
                return new Dictionary<CellKey, MapCellState>();
            }
            var xs = keys.Select(k => k.X).Distinct().ToList();
            var ys = keys.Select(k => k.Y).Distinct().ToList();
            var wanted = keys.ToHashSet();
            return db.MapCellHistories.AsNoTracking()
                .Where(h => towns.Contains(h.IdTown) && xs.Contains(h.X) && ys.Contains(h.Y)
                            && h.IdMapHistoryVersion == db.MapCellHistories
                                .Where(o => o.IdTown == h.IdTown && o.X == h.X && o.Y == h.Y)
                                .Max(o => o.IdMapHistoryVersion))
                .Select(h => new { h.IdTown, h.X, h.Y, h.State })
                .ToList()
                .Select(h => (Key: new CellKey(h.IdTown, h.X, h.Y), h.State))
                .Where(h => wanted.Contains(h.Key))
                .ToDictionary(h => h.Key, h => MapCellState.FromJson(h.State));
        }

        /// <summary>Dernière position journalisée des citoyens candidats.</summary>
        private static Dictionary<(int Town, int User), MapCitizenHistory> LastCitizens(MhoContext db, List<int> towns, List<int> users)
        {
            if (users.Count == 0)
            {
                return new Dictionary<(int, int), MapCitizenHistory>();
            }
            return db.MapCitizenHistories.AsNoTracking()
                .Where(h => towns.Contains(h.IdTown) && users.Contains(h.IdUser)
                            && h.IdMapHistoryVersion == db.MapCitizenHistories
                                .Where(o => o.IdTown == h.IdTown && o.IdUser == h.IdUser)
                                .Max(o => o.IdMapHistoryVersion))
                .ToList()
                .ToDictionary(h => (h.IdTown, h.IdUser));
        }

        /// <summary>Point de départ d'une ville sans historique : toutes ses cases et tous ses citoyens.</summary>
        private static void AddBaseline(MhoContext db, List<int> towns, Dictionary<CellKey, MapCellState> finals,
            Dictionary<CellKey, MapCellState> retainedCells, Dictionary<(int, int), MapCitizenHistory> retainedCitizens,
            List<EntityEntry> floorEntries, Dictionary<int, EntityEntry> cellEntries,
            Dictionary<(int Town, int User), EntityEntry> citizenEntries, Dictionary<int, int> days)
        {
            var others = new List<CellTarget>();
            foreach (var (key, state) in finals.Where(f => towns.Contains(f.Key.Town)))
            {
                retainedCells.TryAdd(key, state);
            }
            foreach (var cell in db.MapCells.AsNoTracking().Where(c => c.IdTown.HasValue && towns.Contains(c.IdTown.Value)).ToList())
            {
                var key = new CellKey(cell.IdTown!.Value, cell.X, cell.Y);
                if (finals.ContainsKey(key))
                {
                    continue;
                }
                if (cellEntries.TryGetValue(cell.IdCell, out var tracked))
                {
                    if (tracked.State != EntityState.Deleted)
                    {
                        others.Add(new CellTarget(key, (MapCell)tracked.Entity, cell.IdCell, tracked));
                    }
                    continue;
                }
                others.Add(new CellTarget(key, cell, cell.IdCell, null));
            }
            foreach (var (key, state) in FinalStates(db, others, floorEntries, days))
            {
                retainedCells[key] = state;
            }

            var stored = db.TownCitizens.AsNoTracking()
                .Where(c => towns.Contains(c.IdTown))
                .Select(c => new MapCitizenHistory { IdTown = c.IdTown, IdUser = c.IdUser, PositionX = c.PositionX, PositionY = c.PositionY, Dead = c.Dead })
                .ToList();
            foreach (var citizen in stored)
            {
                var key = (citizen.IdTown, citizen.IdUser);
                if (citizenEntries.TryGetValue(key, out var tracked))
                {
                    if (tracked.State != EntityState.Deleted)
                    {
                        retainedCitizens.TryAdd(key, CitizenLine(tracked));
                    }
                    continue;
                }
                retainedCitizens.TryAdd(key, citizen);
            }
            foreach (var (key, tracked) in citizenEntries.Where(e => e.Value.State == EntityState.Added && towns.Contains(e.Key.Town)))
            {
                retainedCitizens.TryAdd(key, CitizenLine(tracked));
            }
        }
    }
}
