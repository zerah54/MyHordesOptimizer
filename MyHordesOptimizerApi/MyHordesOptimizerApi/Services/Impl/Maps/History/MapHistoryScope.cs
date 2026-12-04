using System;
using System.Threading;

namespace MyHordesOptimizerApi.Services.Impl.Maps.History
{
    /// <summary>Contexte ambiant (AsyncLocal, traverse CreateScope et Task.Run) d'une écriture de carte : ville, jour de jeu, auteur.</summary>
    public sealed class MapHistoryScope : IDisposable
    {
        private static readonly AsyncLocal<MapHistoryScope?> Ambient = new();

        private readonly MapHistoryScope? _previous;

        private MapHistoryScope(int? idTown, int? day, int userId)
        {
            IdTown = idTown;
            Day = day;
            UserId = userId;
            _previous = Ambient.Value;
        }

        /// <summary>Contexte en cours, null hors de tout écrivain.</summary>
        public static MapHistoryScope? Current => Ambient.Value;

        /// <summary>Ville à laquelle s'applique <see cref="Day"/>.</summary>
        public int? IdTown { get; }

        /// <summary>Jour de jeu des versions de <see cref="IdTown"/> ; à défaut, Town.Day.</summary>
        public int? Day { get; }

        /// <summary>Auteur des versions (0 = inconnu).</summary>
        public int UserId { get; }

        /// <summary>Ouvre un contexte qui remplace le contexte courant jusqu'à son Dispose.</summary>
        public static MapHistoryScope Begin(int? idTown, int? day, int userId)
        {
            var scope = new MapHistoryScope(idTown, day, userId);
            Ambient.Value = scope;
            return scope;
        }

        /// <summary>Rétablit le contexte précédent.</summary>
        public void Dispose() => Ambient.Value = _previous;
    }
}
