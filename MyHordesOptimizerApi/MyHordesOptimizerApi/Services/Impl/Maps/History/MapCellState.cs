using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text.Json;
using MyHordesOptimizerApi.Models;

namespace MyHordesOptimizerApi.Services.Impl.Maps.History
{
    /// <summary>Objet posé sur une case (dédoublonné, sans valeur nulle).</summary>
    public sealed record CellItemState(int IdItem, bool IsBroken, int Count);

    /// <summary>Fouille d'un citoyen sur la case pour un jour.</summary>
    public sealed record CellDigState(int IdUser, int Day, int? NbSucces, int? NbTotalDig, int? IdLastUpdateInfo);

    /// <summary>Instantané du contenu d'une case : champs scalaires, objets et fouilles du jour.</summary>
    public sealed class MapCellState
    {
        private static readonly HashSet<string> KeyFields = new() { nameof(MapCell.IdCell), nameof(MapCell.IdTown), nameof(MapCell.X), nameof(MapCell.Y) };

        /// <summary>Propriétés scalaires de MapCell hors clés, lues par réflexion.</summary>
        private static readonly PropertyInfo[] ScalarProperties = typeof(MapCell)
            .GetProperties(BindingFlags.Public | BindingFlags.Instance)
            .Where(p => !KeyFields.Contains(p.Name) && IsScalar(p.PropertyType))
            .OrderBy(p => p.Name, StringComparer.Ordinal)
            .ToArray();

        /// <summary>Fraîcheur : exclue de la comparaison mais conservée dans les champs.</summary>
        private static bool IsFreshness(string name) => name.StartsWith("Id", StringComparison.Ordinal) && name.EndsWith("LastUpdateInfo", StringComparison.Ordinal);

        private static bool IsScalar(Type type)
        {
            var t = Nullable.GetUnderlyingType(type) ?? type;
            return t.IsPrimitive || t == typeof(string);
        }

        /// <summary>Version du format de sérialisation.</summary>
        public int Format { get; set; } = 1;

        /// <summary>Propriétés scalaires de la case hors IdCell, IdTown, X, Y.</summary>
        public Dictionary<string, object?> Fields { get; set; } = new();

        /// <summary>Objets de la case, triés.</summary>
        public List<CellItemState> Items { get; set; } = new();

        /// <summary>Fouilles du jour de la version, triées.</summary>
        public List<CellDigState> Digs { get; set; } = new();

        /// <summary>Construit l'état d'une case ; seules les fouilles de <paramref name="day"/> sont retenues.</summary>
        public static MapCellState From(MapCell cell, IEnumerable<MapCellItem> items, IEnumerable<MapCellDig> digs, int day)
        {
            var state = new MapCellState();
            foreach (var p in ScalarProperties)
            {
                state.Fields[p.Name] = p.GetValue(cell);
            }
            state.Items = items
                .GroupBy(i => (i.IdItem, IsBroken: i.IsBroken ?? false))
                .Select(g => g.First())
                .Select(i => new CellItemState(i.IdItem, i.IsBroken ?? false, i.Count ?? 0))
                .OrderBy(i => i.IdItem).ThenBy(i => i.IsBroken)
                .ToList();
            state.Digs = SortedDigs(digs.Where(d => d.Day == day).Select(d => new CellDigState(d.IdUser, d.Day, d.NbSucces, d.NbTotalDig, d.IdLastUpdateInfo)));
            return state;
        }

        /// <summary>Forme JSON, propriétés dans un ordre stable.</summary>
        public string ToJson() => JsonSerializer.Serialize(this);

        /// <summary>Relit une forme produite par <see cref="ToJson"/>.</summary>
        public static MapCellState FromJson(string json) => JsonSerializer.Deserialize<MapCellState>(json)!;

        /// <summary>Compare le contenu (fraîcheur ignorée, fouilles du jour <paramref name="day"/> seulement).</summary>
        public bool SameContentAs(MapCellState? other, int day)
        {
            return other is not null && Canonical(day) == other.Canonical(day);
        }

        /// <summary>Recopie les champs sur une case, convertis vers le type de la propriété cible.</summary>
        public void ApplyTo(MapCell cell)
        {
            foreach (var p in ScalarProperties)
            {
                if (!Fields.TryGetValue(p.Name, out var value))
                {
                    continue;
                }
                p.SetValue(cell, value is JsonElement e ? e.Deserialize(p.PropertyType) : value);
            }
        }

        private string Canonical(int day)
        {
            var fields = Fields
                .Where(f => !IsFreshness(f.Key))
                .OrderBy(f => f.Key, StringComparer.Ordinal)
                .Select(f => new KeyValuePair<string, string>(f.Key, JsonSerializer.Serialize(f.Value)))
                .ToList();
            var items = Items.OrderBy(i => i.IdItem).ThenBy(i => i.IsBroken).ToList();
            var digs = SortedDigs(Digs.Where(d => d.Day == day)).Select(d => d with { IdLastUpdateInfo = null }).ToList();
            return JsonSerializer.Serialize(new { Format, fields, items, digs });
        }

        private static List<CellDigState> SortedDigs(IEnumerable<CellDigState> digs)
            => digs.OrderBy(d => d.IdUser).ThenBy(d => d.Day).ToList();
    }
}
