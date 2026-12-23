namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.WishList;

public class UserWishListZoneDto
{
    public int Id { get; set; }
    public string Name { get; set; } = null!;
    public int ZoneMin { get; set; }
    public int ZoneMax { get; set; }
}

public class UpsertUserWishListZoneRequestDto
{
    public string Name { get; set; } = null!;
    public int ZoneMin { get; set; }
    public int ZoneMax { get; set; }
}
