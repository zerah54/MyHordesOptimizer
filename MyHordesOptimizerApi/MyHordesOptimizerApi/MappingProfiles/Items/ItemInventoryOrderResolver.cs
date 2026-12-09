using System;
using System.Collections.Generic;
using System.Linq;
using MyHordesOptimizerApi.Dtos.MyHordes.MyHordesOptimizer;

namespace MyHordesOptimizerApi.MappingProfiles.Items
{
    /// <summary>Rang des objets dans les inventaires du jeu, depuis <c>Data/Items/inventory-order.json</c>.</summary>
    public static class ItemInventoryOrderResolver
    {
        /// <summary>Remplit <see cref="ItemWithoutRecipeDto.InventoryOrder"/> ; un objet absent de la liste passe en dernier.</summary>
        public static void Populate(IReadOnlyList<ItemWithoutRecipeDto> items, IReadOnlyList<string> uidsInGameOrder)
        {
            var rankByUid = uidsInGameOrder
                .Select((uid, index) => (uid, index))
                .ToDictionary(entry => entry.uid, entry => entry.index, StringComparer.Ordinal);
            foreach (var item in items)
            {
                item.InventoryOrder = item.Uid != null && rankByUid.TryGetValue(item.Uid, out var rank) ? rank : uidsInGameOrder.Count;
            }
        }
    }
}
