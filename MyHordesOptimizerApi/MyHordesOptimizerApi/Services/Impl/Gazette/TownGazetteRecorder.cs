using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Models;

namespace MyHordesOptimizerApi.Services.Impl.Gazette
{
    /// <summary>Capture de la gazette du jour d'une ville (l'appelant fait le <c>SaveChanges</c>).</summary>
    public static class TownGazetteRecorder
    {
        /// <summary>Vrai si la gazette du jour est déjà en base ou ajoutée au contexte.</summary>
        public static bool IsCaptured(MhoContext db, int townId, int day)
        {
            return db.TownGazettes.Any(row => row.IdTown == townId && row.Day == day)
                || db.TownGazettes.Local.Any(row => row.IdTown == townId && row.Day == day);
        }

        /// <summary>Ajoute la gazette si absente ; niveaux et chantiers construits viennent des bâtiments suivis dans le contexte (après <c>TownBuildingSync.Replace</c>).</summary>
        /// <returns>Vrai si une ligne est ajoutée.</returns>
        public static bool Record(MhoContext db, int townId, int day, MyHordesNews news, int? idLastUpdateInfo)
        {
            if (IsCaptured(db, townId, day))
            {
                return false;
            }
            var levels = db.TownBuildings.Local
                .Where(row => row.IdTown == townId && row.Level > 0)
                .ToDictionary(row => row.IdBuilding, row => row.Level!.Value);
            var uidById = db.Buildings.Select(building => new { building.IdBuilding, building.Uid }).ToList()
                .ToDictionary(building => building.IdBuilding, building => building.Uid);
            var built = db.TownBuildings.Local
                .Where(row => row.IdTown == townId && row.IsBuilt && uidById.ContainsKey(row.IdBuilding))
                .Select(row => uidById[row.IdBuilding])
                .Distinct()
                .ToList();
            var byUid = new Dictionary<string, int>();
            foreach (var (idBuilding, level) in levels)
            {
                if (uidById.TryGetValue(idBuilding, out var uid))
                {
                    byUid[uid] = level;
                }
            }
            db.TownGazettes.Add(new TownGazette
            {
                IdTown = townId,
                Day = day,
                Attack = news.Z,
                Defense = news.Def,
                WaterLost = news.Water,
                BuildingLevels = JsonSerializer.Serialize(byUid),
                BuiltBuildingUids = JsonSerializer.Serialize(built),
                IdLastUpdateInfo = idLastUpdateInfo
            });
            return true;
        }
    }
}
