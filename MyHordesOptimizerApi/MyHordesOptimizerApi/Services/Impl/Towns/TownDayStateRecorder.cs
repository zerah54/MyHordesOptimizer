using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Models;
using System.Linq;

namespace MyHordesOptimizerApi.Services.Impl.Towns
{
    /// <summary>Enregistre l'état d'une ville une fois par jour (l'appelant tient le verrou de la ville et fait le <c>SaveChanges</c>).</summary>
    public static class TownDayStateRecorder
    {
        /// <returns>Vrai si une ligne est ajoutée ; faux si le jour est déjà enregistré ou si MyHordes n'a pas transmis l'état.</returns>
        public static bool Record(MhoContext db, int idTown, MyHordesMap? map)
        {
            if (map?.Days is not int day || day < 1 || map.City?.Chaos is not bool isChaos || map.City.Devast is not bool isDevasted)
            {
                return false;
            }
            if (db.TownDayStates.Local.Any(row => row.IdTown == idTown && row.Day == day)
                || db.TownDayStates.Any(row => row.IdTown == idTown && row.Day == day))
            {
                return false;
            }
            db.TownDayStates.Add(new TownDayState { IdTown = idTown, Day = day, IsChaos = isChaos, IsDevasted = isDevasted });
            return true;
        }
    }
}
