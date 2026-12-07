using Microsoft.EntityFrameworkCore;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Impl.Locking;
using MyHordesOptimizerApi.Services.Interfaces;
using System;
using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Maps.SoulZones
{
    public class SoulZoneService : ISoulZoneService
    {
        /// <summary>Uid des âmes au sol (jamais par id : les ids du jeu ne sont pas une identité).</summary>
        private static readonly string[] SoulUids = { "soul_blue_#00", "soul_blue_#01", "soul_red_#00" };

        private MhoContext DbContext { get; }
        private TownSyncLock TownSyncLock { get; }
        private ITownAccessService TownAccessService { get; }
        private IUserInfoProvider UserInfoProvider { get; }

        public SoulZoneService(MhoContext dbContext, TownSyncLock townSyncLock, ITownAccessService townAccessService, IUserInfoProvider userInfoProvider)
        {
            DbContext = dbContext;
            TownSyncLock = townSyncLock;
            TownAccessService = townAccessService;
            UserInfoProvider = userInfoProvider;
        }

        public SoulZonesDto Read(MhoContext db, int townId)
        {
            var anchors = db.MapSoulZones.AsNoTracking()
                .Where(z => z.IdTown == townId)
                .Select(z => new SoulZoneAnchor(z.X, z.Y, z.CreatedAt))
                .ToList();
            if (anchors.Count == 0)
            {
                return new SoulZonesDto();
            }

            var squares = anchors.SelectMany(z => SoulZoneResolver.Square(z.X, z.Y)).ToHashSet();
            var xs = squares.Select(c => c.X).Distinct().ToList();
            var ys = squares.Select(c => c.Y).Distinct().ToList();
            // Boîte englobante en SQL (traduction sûre), carrés exacts en mémoire.
            var cells = db.MapCells.AsNoTracking()
                .Where(c => c.IdTown == townId && xs.Contains(c.X) && ys.Contains(c.Y))
                .Select(c => new
                {
                    c.X,
                    c.Y,
                    FloorUpdatedAt = c.IdFloorLastUpdateInfoNavigation != null ? (DateTime?)c.IdFloorLastUpdateInfoNavigation.DateUpdate : null,
                    HasSoul = c.MapCellItems.Any(i => SoulUids.Contains(i.IdItemNavigation.Uid))
                })
                .ToList()
                .Where(c => squares.Contains((c.X, c.Y)))
                .ToDictionary(c => (c.X, c.Y), c => new SoulCellState(c.FloorUpdatedAt, c.HasSoul));

            var resolved = SoulZoneResolver.Resolve(anchors, cells);
            return new SoulZonesDto
            {
                Zones = resolved.Zones.Select(z => new SoulZoneDto
                {
                    X = z.X,
                    Y = z.Y,
                    Cells = z.Cells.Select(c => new SoulZoneAnchorDto { X = c.X, Y = c.Y }).ToList()
                }).ToList(),
                FoundCells = resolved.FoundCells.Select(c => new SoulZoneAnchorDto { X = c.X, Y = c.Y }).ToList()
            };
        }

        public void Add(int mapId, int x, int y)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-mapId);
            var townId = DbContext.ResolveTownId(mapId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            if (DbContext.MapSoulZones.Any(z => z.IdTown == townId && z.X == x && z.Y == y))
            {
                return;
            }
            DbContext.MapSoulZones.Add(new MapSoulZone { IdTown = townId, X = x, Y = y, CreatedAt = DateTime.UtcNow, IdUser = UserInfoProvider.UserId });
            DbContext.SaveChanges();
        }

        public void Remove(int mapId, int x, int y)
        {
            using var townLock = TownSyncLock.AcquireTownBlocking(-mapId);
            var townId = DbContext.ResolveTownId(mapId);
            TownAccessService.EnsureCanWriteTown(townId, mapId);
            DbContext.MapSoulZones.Where(z => z.IdTown == townId && z.X == x && z.Y == y).ExecuteDelete();
        }

        public void ReplaceFromShaman(MhoContext db, int townId, int userId, IReadOnlyList<(int X, int Y)> anchors, DateTime now)
        {
            var wanted = anchors.Distinct().ToHashSet();
            var zonesWithCells = Read(db, townId).Zones.Select(z => (z.X, z.Y)).ToHashSet();
            var existing = db.MapSoulZones.Where(z => z.IdTown == townId).ToList();

            foreach (var zone in existing)
            {
                if (!wanted.Contains((zone.X, zone.Y)))
                {
                    db.MapSoulZones.Remove(zone);
                }
            }
            foreach (var zone in existing.Where(z => wanted.Contains((z.X, z.Y)) && !zonesWithCells.Contains((z.X, z.Y))))
            {
                zone.CreatedAt = now;
            }
            var known = existing.Select(z => (z.X, z.Y)).ToHashSet();
            foreach (var (x, y) in wanted.Where(a => !known.Contains(a)))
            {
                db.MapSoulZones.Add(new MapSoulZone { IdTown = townId, X = x, Y = y, CreatedAt = now, IdUser = userId });
            }
        }
    }
}
