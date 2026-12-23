using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Services.Impl;

/// <summary>Sets de styles du forum ; le format d'une règle appartient à l'addon, l'API vérifie un tableau d'objets borné.</summary>
public class ForumStyleSetService : IForumStyleSetService
{
    public const int MaxSetsPerUser = 30;
    public const int MaxNameLength = AddonParamSetService.MaxNameLength;
    public const int MaxRules = 200;
    public const int MaxRulesLength = 200_000;

    private readonly MhoContext _dbContext;

    public ForumStyleSetService(MhoContext dbContext)
    {
        _dbContext = dbContext;
    }

    public List<ForumStyleSetDto> GetMine(int userId)
    {
        return _dbContext.UserForumStyleSets
            .Where(s => s.IdUser == userId)
            .OrderBy(s => s.Name)
            .AsEnumerable()
            .Select(ToDto)
            .ToList();
    }

    public ForumStyleSetDto Create(int userId, UpsertForumStyleSetRequestDto request)
    {
        var (name, rules) = Validate(request);
        if (_dbContext.UserForumStyleSets.Count(s => s.IdUser == userId) >= MaxSetsPerUser)
        {
            throw new MhoConflictException($"Limite de {MaxSetsPerUser} sets de styles atteinte.", PlayerMessages.LimitReached(MaxSetsPerUser));
        }
        EnsureNameFree(userId, name, null);

        var set = new UserForumStyleSet
        {
            IdUser = userId,
            Name = name,
            Rules = rules,
            UpdatedAt = DateTime.UtcNow
        };
        _dbContext.UserForumStyleSets.Add(set);
        _dbContext.SaveChanges();
        return ToDto(set);
    }

    public ForumStyleSetDto Update(int userId, int setId, UpsertForumStyleSetRequestDto request)
    {
        var set = FindOwned(userId, setId);
        var (name, rules) = Validate(request);
        EnsureNameFree(userId, name, setId);

        set.Name = name;
        set.Rules = rules;
        set.UpdatedAt = DateTime.UtcNow;
        _dbContext.SaveChanges();
        return ToDto(set);
    }

    /// <summary>Retire le lien des sets d'options explicitement : le suivi EF ne voit pas le ON DELETE SET NULL.</summary>
    public void Delete(int userId, int setId)
    {
        var set = FindOwned(userId, setId);
        foreach (var linked in _dbContext.UserAddonParamSets.Where(s => s.IdUser == userId && s.IdForumStyleSet == setId))
        {
            linked.IdForumStyleSet = null;
        }
        _dbContext.UserForumStyleSets.Remove(set);
        _dbContext.SaveChanges();
    }

    /// <summary>Valide nom et règles ; renvoie le nom sans espaces de bord et les règles sérialisées.</summary>
    private static (string Name, string Rules) Validate(UpsertForumStyleSetRequestDto request)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length is 0 or > MaxNameLength)
        {
            throw new MhoBadRequestException(PlayerMessages.NameLength(MaxNameLength));
        }
        if (request.Rules.ValueKind != JsonValueKind.Array)
        {
            throw new MhoBadRequestException("Les règles doivent être une liste.");
        }
        if (request.Rules.GetArrayLength() > MaxRules)
        {
            throw new MhoBadRequestException($"Un set ne peut pas contenir plus de {MaxRules} règles.", PlayerMessages.LimitReached(MaxRules));
        }
        if (request.Rules.EnumerateArray().Any(rule => rule.ValueKind != JsonValueKind.Object))
        {
            throw new MhoBadRequestException("Chaque règle doit être un objet.");
        }
        var rules = request.Rules.GetRawText();
        if (rules.Length > MaxRulesLength)
        {
            throw new MhoBadRequestException("Les règles sont trop volumineuses.", PlayerMessages.ContentTooLarge);
        }
        return (name, rules);
    }

    private void EnsureNameFree(int userId, string name, int? exceptSetId)
    {
        if (_dbContext.UserForumStyleSets.Any(s => s.IdUser == userId && s.Name == name && s.IdUserForumStyleSet != exceptSetId))
        {
            throw new MhoConflictException("Un set de styles porte déjà ce nom.", PlayerMessages.NameTaken);
        }
    }

    private UserForumStyleSet FindOwned(int userId, int setId)
    {
        return _dbContext.UserForumStyleSets.SingleOrDefault(s => s.IdUserForumStyleSet == setId && s.IdUser == userId)
            ?? throw new MhoNotFoundException("Set de styles introuvable.");
    }

    private static ForumStyleSetDto ToDto(UserForumStyleSet s) => new()
    {
        Id = s.IdUserForumStyleSet,
        Name = s.Name,
        Rules = JsonDocument.Parse(s.Rules).RootElement.Clone(),
        UpdatedAt = s.UpdatedAt
    };
}
