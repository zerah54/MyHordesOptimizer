using System;
using System.Collections.Generic;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Map;
using MyHordesOptimizerApi.Models;

namespace MyHordesOptimizerApi.Services.Interfaces
{
    /// <summary>Zones d'âmes signalées par le chaman : lecture résolue, ajout/retrait unitaires, remplacement complet.</summary>
    public interface ISoulZoneService
    {
        /// <summary>Zones de la ville (<paramref name="townId"/> résolu) réduites par les observations du sol ; ne lit que les cases de leurs carrés.</summary>
        SoulZonesDto Read(MhoContext db, int townId);

        /// <summary>Ajoute la zone marquée en (x, y) ; sans effet si elle existe déjà (sa date de création est conservée).</summary>
        void Add(int mapId, int x, int y);

        /// <summary>Retire la zone marquée en (x, y) ; sans effet si elle est inconnue.</summary>
        void Remove(int mapId, int x, int y);

        /// <summary>
        /// Aligne les zones de la ville sur <paramref name="anchors"/> : les existantes gardent leur date de création
        /// (remise à <paramref name="now"/> si plus aucune case ne leur reste), les absentes sont supprimées, les nouvelles
        /// créées à <paramref name="now"/>. Ne vérifie pas le statut de chaman, ne prend aucun verrou et n'appelle pas SaveChanges :
        /// l'appelant (déjà sous verrou de ville) enregistre, sans vider le ChangeTracker entre-temps.
        /// Le calcul des zones sans case lit l'état enregistré (AsNoTracking) : à appeler une fois les sols des cases enregistrés.
        /// </summary>
        void ReplaceFromShaman(MhoContext db, int townId, int userId, IReadOnlyList<(int X, int Y)> anchors, DateTime now);
    }
}
