using System;
using System.Collections.Generic;
using System.Linq;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Services.Impl;

public class UserWishListZoneService : IUserWishListZoneService
{
    private const int MaxNameLength = 64;

    private readonly MhoContext _dbContext;

    public UserWishListZoneService(MhoContext dbContext)
    {
        _dbContext = dbContext;
    }

    public List<UserWishListZoneDto> GetMine(int userId)
    {
        return _dbContext.UserWishListZones
            .Where(z => z.IdUser == userId)
            .OrderBy(z => z.ZoneMin)
            .ThenBy(z => z.Name)
            .AsEnumerable()
            .Select(ToDto)
            .ToList();
    }

    public UserWishListZoneDto Create(int userId, UpsertUserWishListZoneRequestDto request)
    {
        var zone = new UserWishListZone { IdUser = userId };
        Apply(zone, request, null);
        _dbContext.UserWishListZones.Add(zone);
        _dbContext.SaveChanges();
        return ToDto(zone);
    }

    public UserWishListZoneDto Update(int userId, int zoneId, UpsertUserWishListZoneRequestDto request)
    {
        var zone = FindOwned(userId, zoneId);
        Apply(zone, request, zoneId);
        _dbContext.SaveChanges();
        return ToDto(zone);
    }

    public void Delete(int userId, int zoneId)
    {
        _dbContext.UserWishListZones.Remove(FindOwned(userId, zoneId));
        _dbContext.SaveChanges();
    }

    /// <summary>Valide la demande (nom libre et de 1 à 64 caractères, bornes cohérentes) puis la recopie sur la zone.</summary>
    private void Apply(UserWishListZone zone, UpsertUserWishListZoneRequestDto request, int? exceptZoneId)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length is 0 or > MaxNameLength)
        {
            throw new MhoBadRequestException(PlayerMessages.NameLength(MaxNameLength));
        }
        WishListZones.Validate(request.ZoneMin, request.ZoneMax);
        if (_dbContext.UserWishListZones.Any(z => z.IdUser == zone.IdUser && z.Name == name && z.IdUserWishListZone != exceptZoneId))
        {
            throw new MhoConflictException("Une zone porte déjà ce nom.", PlayerMessages.NameTaken);
        }
        zone.Name = name;
        zone.ZoneMin = request.ZoneMin;
        zone.ZoneMax = request.ZoneMax;
        zone.UpdatedAt = DateTime.UtcNow;
    }

    private UserWishListZone FindOwned(int userId, int zoneId)
    {
        return _dbContext.UserWishListZones.SingleOrDefault(z => z.IdUserWishListZone == zoneId && z.IdUser == userId)
            ?? throw new MhoNotFoundException("Zone introuvable.");
    }

    private static UserWishListZoneDto ToDto(UserWishListZone z) => new()
    {
        Id = z.IdUserWishListZone,
        Name = z.Name,
        ZoneMin = z.ZoneMin,
        ZoneMax = z.ZoneMax
    };
}
