using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Camping.Plans.Request;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;

namespace MyHordesOptimizerApi.Services.Impl.CampingPlans
{
    /// <summary>Modifications du contenu d'un plan de camping et validation des saisies, sans accès à la base.</summary>
    public static class CampingPlanEditor
    {
        public const int MaxContentBytes = 262144;
        public const int MaxSpots = 100;
        private const int MaxSimulationName = 64;
        private const int MaxLabel = 64;
        private const int MaxInstructions = 500;
        private const int MaxActions = 100;
        private const int MaxObjects = 30;
        private const int MaxZombies = 1000;
        private const int MaxImprovement = 1000;
        private const int MaxSuggestionStock = 1000;
        private const int MaxSuggestionCampItems = 10;

        public static string NormalizeSimulationName(string? name)
        {
            return NormalizeText(name, MaxSimulationName, "Nom de scénario trop long.") ?? throw new MhoTechnicalException("Nom de scénario absent.", PlayerMessages.NameLength(MaxSimulationName));
        }

        public static string Serialize(CampingPlanContentDto content)
        {
            var json = content.ToJson();
            Check(Encoding.UTF8.GetByteCount(json) <= MaxContentBytes, "Le plan dépasse la taille maximale (256 Ko).", PlayerMessages.ContentTooLarge);
            return json;
        }

        public static CampingPlanContentDto Deserialize(string content) => content.FromJson<CampingPlanContentDto>() ?? new CampingPlanContentDto();

        public static CampingPlanContentDto Clone(CampingPlanContentDto content) => Deserialize(content.ToJson());

        /// <summary>Copie pour une autre nuit : lieux, campeurs gardés, ordre et réglages, sans les aménagements ni les consignes du jour.</summary>
        public static CampingPlanContentDto CopyForNextNight(CampingPlanContentDto source, Func<int, bool> keepCamper) => new()
        {
            Phare = source.Phare,
            Devastated = source.Devastated,
            Night = source.Night,
            Spots = source.Spots.Select(spot => new CampingSpotDto
            {
                Id = spot.Id, X = spot.X, Y = spot.Y, Label = spot.Label,
                Campers = spot.Campers.Where(camper => keepCamper(camper.UserId))
                    .Select(camper => new CampingSpotCamperDto { UserId = camper.UserId, Tomb = camper.Tomb, Objects = camper.Objects, Vest = camper.Vest })
                    .ToList()
            }).ToList()
        };

        public static void ApplySettings(CampingPlanContentDto content, CampingSettingsRequestDto request)
        {
            content.Phare = request.Phare;
            content.Devastated = request.Devastated;
            content.Night = request.Night;
        }

        public static void SaveSpot(CampingPlanContentDto content, CampingSpotRequestDto request)
        {
            Check(InRange(request.PreviousImprovement, MaxImprovement), "Aménagement précédent invalide.");
            CheckActions(request.Improvements, request.DefenseObjects);
            Check(InRange(request.Zombies, MaxZombies), "Nombre de zombies invalide.");
            Check(content.Spots.All(other => other.Id == request.Id || other.X != request.X || other.Y != request.Y), "Cette case a déjà son lieu dans le plan.", PlayerMessages.CampingCellTaken);

            CampingSpotDto spot;
            if (request.Id is int id)
            {
                spot = FindSpot(content, id);
            }
            else
            {
                Check(content.Spots.Count < MaxSpots, "Trop de lieux dans le plan.", PlayerMessages.LimitReached(MaxSpots));
                spot = new CampingSpotDto { Id = content.Spots.Select(other => other.Id).DefaultIfEmpty().Max() + 1 };
                content.Spots.Add(spot);
            }
            spot.X = request.X;
            spot.Y = request.Y;
            spot.Label = NormalizeText(request.Label, MaxLabel, "Nom de groupe trop long.");
            spot.IsDone = request.IsDone;
            spot.PreviousImprovement = request.PreviousImprovement;
            spot.Improvements = request.Improvements;
            spot.DefenseObjects = request.DefenseObjects;
            spot.Zombies = request.Zombies;
            spot.Instructions = NormalizeText(request.Instructions, MaxInstructions, "Consignes trop longues.");
        }

        public static void DeleteSpot(CampingPlanContentDto content, int spotId)
        {
            content.Spots.Remove(FindSpot(content, spotId));
        }

        public static void SaveCamper(CampingPlanContentDto content, int userId, CampingCamperRequestDto request)
        {
            CheckObjects(request.Objects);
            Check(request.Rank is null or >= 0, "Rang invalide.");
            var spot = FindSpot(content, request.SpotId);
            var currentRank = spot.Campers.FindIndex(camper => camper.UserId == userId);
            Check(currentRank >= 0 || spot.Campers.Count < CampingGroupParametersDto.MaxCampers, $"Un lieu compte au plus {CampingGroupParametersDto.MaxCampers} campeurs.", PlayerMessages.LimitReached(CampingGroupParametersDto.MaxCampers));
            var saved = new CampingSpotCamperDto
            {
                UserId = userId, Tomb = request.Tomb, Objects = request.Objects, Vest = request.Vest,
                Instructions = NormalizeText(request.Instructions, MaxInstructions, "Consignes trop longues.")
            };

            foreach (var other in content.Spots)
            {
                other.Campers.RemoveAll(camper => camper.UserId == userId);
            }
            var rank = request.Rank ?? (currentRank >= 0 ? currentRank : spot.Campers.Count);
            spot.Campers.Insert(Math.Min(rank, spot.Campers.Count), saved);
        }

        public static void DeleteCamper(CampingPlanContentDto content, int userId)
        {
            foreach (var spot in content.Spots)
            {
                spot.Campers.RemoveAll(camper => camper.UserId == userId);
            }
        }

        public static void SaveOrder(CampingPlanContentDto content, int spotId, IReadOnlyList<int> userIds)
        {
            var spot = FindSpot(content, spotId);
            var campers = spot.Campers.ToDictionary(camper => camper.UserId);
            if (userIds.Count != campers.Count || userIds.Distinct().Count() != userIds.Count || !userIds.All(campers.ContainsKey))
            {
                throw new MhoConflictException("Les campeurs de ce lieu ont changé entre-temps.");
            }
            spot.Campers = userIds.Select(userId => campers[userId]).ToList();
        }

        /// <summary>Équipement de plusieurs lieux ; les campeurs absents de la demande gardent le leur.</summary>
        public static void ApplyEquipment(CampingPlanContentDto content, IReadOnlyList<CampingSpotEquipmentRequestDto> spots)
        {
            foreach (var request in spots)
            {
                CheckActions(request.Improvements, request.DefenseObjects);
                var spot = FindSpot(content, request.SpotId);
                spot.Improvements = request.Improvements;
                spot.DefenseObjects = request.DefenseObjects;
                spot.Instructions = NormalizeText(request.Instructions, MaxInstructions, "Consignes trop longues.");
                foreach (var equipment in request.Campers)
                {
                    CheckObjects(equipment.Objects);
                    var camper = spot.Campers.Find(candidate => candidate.UserId == equipment.UserId)
                        ?? throw new MhoNotFoundException($"Le joueur {equipment.UserId} n'est plus dans le lieu {spot.Id}.");
                    camper.Tomb = equipment.Tomb;
                    camper.Objects = equipment.Objects;
                }
            }
        }

        public static void CheckSuggestion(CampingPlanContentDto content, CampingSuggestionRequestDto request)
        {
            Check(InRange(request.DefenseObjects, MaxSuggestionStock) && InRange(request.CampItems, MaxSuggestionStock), "Nombre d'objets disponibles invalide.");
            Check(InRange(request.CampItemsPerCamper, MaxSuggestionCampItems), $"Un campeur porte au plus {MaxSuggestionCampItems} objets de camping.", PlayerMessages.LimitReached(MaxSuggestionCampItems));
            Check(InRange(request.ActionPoints, MaxSuggestionStock), "Nombre de PA invalide.");
            if (request.SpotId is int spotId)
            {
                FindSpot(content, spotId);
            }
        }

        private static CampingSpotDto FindSpot(CampingPlanContentDto content, int spotId)
        {
            return content.Spots.Find(spot => spot.Id == spotId) ?? throw new MhoNotFoundException($"Le lieu {spotId} n'est plus dans le plan.");
        }

        private static string? NormalizeText(string? text, int maxLength, string error)
        {
            var trimmed = text?.Trim();
            if (string.IsNullOrEmpty(trimmed))
            {
                return null;
            }
            Check(trimmed.Length <= maxLength, error, PlayerMessages.TextTooLong);
            return trimmed;
        }

        private static void CheckActions(int improvements, int defenseObjects)
        {
            Check(InRange(improvements, MaxActions) && InRange(defenseObjects, MaxActions), "Nombre d'aménagements invalide.");
        }

        private static void CheckObjects(int? objects)
        {
            Check(InRange(objects, MaxObjects), "Nombre d'objets de camping invalide.");
        }

        private static bool InRange(int? value, int max) => value is null || (value >= 0 && value <= max);

        private static void Check(bool condition, string message, PlayerMessage? playerMessage = null)
        {
            if (!condition)
            {
                throw new MhoTechnicalException(message, playerMessage);
            }
        }
    }
}
