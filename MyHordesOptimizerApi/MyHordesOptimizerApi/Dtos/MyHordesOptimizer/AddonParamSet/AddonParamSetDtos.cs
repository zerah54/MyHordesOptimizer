using System;
using System.Collections.Generic;
using System.Text.Json;

namespace MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;

public class AddonParamSetDto
{
    public int Id { get; set; }
    public string Name { get; set; } = null!;
    public Dictionary<string, bool> Parameters { get; set; } = new();
    /// <summary>Set de styles forum appliqué avec ce set ; null = aucun.</summary>
    public int? ForumStyleSetId { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpsertAddonParamSetRequestDto
{
    public string Name { get; set; } = null!;
    public Dictionary<string, bool> Parameters { get; set; } = null!;
    public int? ForumStyleSetId { get; set; }
}

public class ForumStyleSetDto
{
    public int Id { get; set; }
    public string Name { get; set; } = null!;
    /// <summary>Règles de style des titres du forum, telles que définies par l'addon.</summary>
    public JsonElement Rules { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpsertForumStyleSetRequestDto
{
    public string Name { get; set; } = null!;
    public JsonElement Rules { get; set; }
}
