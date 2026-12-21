using System.Collections.Generic;
using System.Linq;

namespace MyHordesOptimizerApi.Hubs
{
    /// <summary>
    /// Connexions présentes sur une page, par ville (une instance par hub). Arrivées et départs passent par un
    /// même verrou : une ville vidée puis retirée ne peut plus emporter une connexion arrivée entre-temps.
    /// </summary>
    public sealed class TownPresenceRegistry
    {
        private readonly object _gate = new();
        private readonly Dictionary<int, Dictionary<string, int>> _userIdByConnectionIdByTown = new();

        /// <summary>Déclare la connexion présente ; renvoie les utilisateurs présents de la ville.</summary>
        public List<int> Join(int townId, string connectionId, int userId)
        {
            lock (_gate)
            {
                if (!_userIdByConnectionIdByTown.TryGetValue(townId, out var userIdByConnectionId))
                {
                    userIdByConnectionId = new Dictionary<string, int>();
                    _userIdByConnectionIdByTown[townId] = userIdByConnectionId;
                }
                userIdByConnectionId[connectionId] = userId;
                return userIdByConnectionId.Values.Distinct().ToList();
            }
        }

        /// <summary>Retire la connexion ; renvoie les utilisateurs restants, ou null si elle n'était pas présente.</summary>
        public List<int>? Leave(int townId, string connectionId)
        {
            lock (_gate)
            {
                if (!_userIdByConnectionIdByTown.TryGetValue(townId, out var userIdByConnectionId)
                    || !userIdByConnectionId.Remove(connectionId))
                {
                    return null;
                }
                if (userIdByConnectionId.Count == 0)
                {
                    _userIdByConnectionIdByTown.Remove(townId);
                }
                return userIdByConnectionId.Values.Distinct().ToList();
            }
        }

        public bool IsPresent(int townId, string connectionId)
        {
            lock (_gate)
            {
                return _userIdByConnectionIdByTown.TryGetValue(townId, out var userIdByConnectionId)
                    && userIdByConnectionId.ContainsKey(connectionId);
            }
        }

        /// <summary>Copie de l'état courant (tests et diagnostic).</summary>
        public Dictionary<int, Dictionary<string, int>> Snapshot()
        {
            lock (_gate)
            {
                return _userIdByConnectionIdByTown.ToDictionary(town => town.Key, town => new Dictionary<string, int>(town.Value));
            }
        }
    }
}
