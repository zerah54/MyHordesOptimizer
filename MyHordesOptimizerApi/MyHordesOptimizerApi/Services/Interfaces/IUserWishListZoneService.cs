using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList;

namespace MyHordesOptimizerApi.Services.Interfaces;

/// <summary>Zones perso d'un utilisateur, à appliquer en un clic aux lignes de la liste de courses.</summary>
public interface IUserWishListZoneService
{
    List<UserWishListZoneDto> GetMine(int userId);
    UserWishListZoneDto Create(int userId, UpsertUserWishListZoneRequestDto request);
    UserWishListZoneDto Update(int userId, int zoneId, UpsertUserWishListZoneRequestDto request);
    void Delete(int userId, int zoneId);
}
