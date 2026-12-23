using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.RegularExpressions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Models;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Services.Impl;

/// <summary>Sets d'options de l'addon ; seul l'addon connaît les options, l'API n'en valide que la forme.</summary>
public class AddonParamSetService : IAddonParamSetService
{
    public const int MaxSetsPerUser = 30;
    public const int MaxNameLength = 64;
    public const int MaxParameters = 500;

    private static readonly Regex ParameterKey = new("^[a-z0-9_]{1,64}$", RegexOptions.Compiled);

    private readonly MhoContext _dbContext;

    public AddonParamSetService(MhoContext dbContext)
    {
        _dbContext = dbContext;
    }

    public List<AddonParamSetDto> GetMine(int userId)
    {
        return _dbContext.UserAddonParamSets
            .Where(s => s.IdUser == userId)
            .OrderBy(s => s.Name)
            .AsEnumerable()
            .Select(ToDto)
            .ToList();
    }

    public AddonParamSetDto Create(int userId, UpsertAddonParamSetRequestDto request)
    {
        var name = Validate(request);
        EnsureForumStyleSetOwned(userId, request.ForumStyleSetId);
        if (_dbContext.UserAddonParamSets.Count(s => s.IdUser == userId) >= MaxSetsPerUser)
        {
            throw new MhoConflictException($"Limite de {MaxSetsPerUser} sets d'options atteinte.", PlayerMessages.LimitReached(MaxSetsPerUser));
        }
        EnsureNameFree(userId, name, null);

        var set = new UserAddonParamSet
        {
            IdUser = userId,
            Name = name,
            Parameters = JsonSerializer.Serialize(request.Parameters),
            IdForumStyleSet = request.ForumStyleSetId,
            UpdatedAt = DateTime.UtcNow
        };
        _dbContext.UserAddonParamSets.Add(set);
        _dbContext.SaveChanges();
        return ToDto(set);
    }

    public AddonParamSetDto Update(int userId, int setId, UpsertAddonParamSetRequestDto request)
    {
        var set = FindOwned(userId, setId);
        var name = Validate(request);
        EnsureNameFree(userId, name, setId);
        EnsureForumStyleSetOwned(userId, request.ForumStyleSetId);

        set.Name = name;
        set.Parameters = JsonSerializer.Serialize(request.Parameters);
        set.IdForumStyleSet = request.ForumStyleSetId;
        set.UpdatedAt = DateTime.UtcNow;
        _dbContext.SaveChanges();
        return ToDto(set);
    }

    public void Delete(int userId, int setId)
    {
        _dbContext.UserAddonParamSets.Remove(FindOwned(userId, setId));
        _dbContext.SaveChanges();
    }

    /// <summary>Valide nom et options ; renvoie le nom sans espaces de bord.</summary>
    private static string Validate(UpsertAddonParamSetRequestDto request)
    {
        var name = request.Name?.Trim() ?? string.Empty;
        if (name.Length is 0 or > MaxNameLength)
        {
            throw new MhoBadRequestException(PlayerMessages.NameLength(MaxNameLength));
        }
        if (request.Parameters is null)
        {
            throw new MhoBadRequestException("Les options sont requises.");
        }
        if (request.Parameters.Count > MaxParameters)
        {
            throw new MhoBadRequestException($"Un set ne peut pas contenir plus de {MaxParameters} options.", PlayerMessages.LimitReached(MaxParameters));
        }
        foreach (var key in request.Parameters.Keys)
        {
            if (!ParameterKey.IsMatch(key))
            {
                throw new MhoBadRequestException($"Identifiant d'option invalide : {key}.");
            }
        }
        return name;
    }

    private void EnsureNameFree(int userId, string name, int? exceptSetId)
    {
        if (_dbContext.UserAddonParamSets.Any(s => s.IdUser == userId && s.Name == name && s.IdUserAddonParamSet != exceptSetId))
        {
            throw new MhoConflictException("Un set d'options porte déjà ce nom.", PlayerMessages.NameTaken);
        }
    }

    private void EnsureForumStyleSetOwned(int userId, int? forumStyleSetId)
    {
        if (forumStyleSetId.HasValue && !_dbContext.UserForumStyleSets.Any(s => s.IdUserForumStyleSet == forumStyleSetId.Value && s.IdUser == userId))
        {
            throw new MhoNotFoundException("Set de styles forum introuvable.");
        }
    }

    private UserAddonParamSet FindOwned(int userId, int setId)
    {
        return _dbContext.UserAddonParamSets.SingleOrDefault(s => s.IdUserAddonParamSet == setId && s.IdUser == userId)
            ?? throw new MhoNotFoundException("Set d'options introuvable.");
    }

    private static AddonParamSetDto ToDto(UserAddonParamSet s) => new()
    {
        Id = s.IdUserAddonParamSet,
        Name = s.Name,
        Parameters = JsonSerializer.Deserialize<Dictionary<string, bool>>(s.Parameters) ?? new(),
        ForumStyleSetId = s.IdForumStyleSet,
        UpdatedAt = s.UpdatedAt
    };
}
