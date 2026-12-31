using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.ExternalsTools.Map;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using MyHordesOptimizerApi.Models;

namespace MyHordesOptimizerApi.Services.Impl.Maps
{
    /// <summary>Case du joueur relevée par l'addon sur la page du jeu, avec ou sans réponse de MyHordes.</summary>
    public static class PageCellReading
    {
        /// <summary>MyHordes n'a pas répondu (quota, attaque, maintenance, réseau) : ce que l'addon a lu reste valable. Un refus (clé, ville) n'en est pas.</summary>
        public static bool IsMyHordesUnavailable(Exception exception) => exception switch
        {
            MyHordesApiException e => IsUnavailable(e.StatusCode),
            WebApiException e => IsUnavailable(e.StatusCode),
            MhoTechnicalException { InnerException: OperationCanceledException } => true,
            HttpRequestException => true,
            _ => false
        };

        /// <summary>
        /// Case à enregistrer quand MyHordes n'a pas répondu, <c>null</c> si aucune : la page relevée pour MHO, quelles
        /// que soient les options, plus la case partagée si elle lui est destinée. Copie : les autres outils lisent
        /// la case partagée en parallèle.
        /// </summary>
        public static UpdateCellInfoDto? WithoutMyHordes(UpdateRequestDto request)
        {
            var page = request.Map?.PageCell;
            var cell = UpdateRequestMapToolsToUpdateDetailsDto.IsCell(request.Map?.ToolsToUpdate.IsMyHordesOptimizer!) ? request.Map!.Cell : null;
            if (page == null || cell == null)
            {
                return page ?? cell;
            }
            return new UpdateCellInfoDto
            {
                X = cell.X,
                Y = cell.Y,
                Zombies = cell.Zombies ?? page.Zombies,
                DeadZombies = cell.DeadZombies,
                ZoneEmpty = cell.ZoneEmpty ?? page.ZoneEmpty,
                Objects = cell.Objects ?? page.Objects,
                CitizenId = cell.CitizenId ?? page.CitizenId,
                ScavNextCells = cell.ScavNextCells,
                ScoutNextCells = cell.ScoutNextCells,
                ScavZoneLevel = cell.ScavZoneLevel,
                ScoutZoneLvl = cell.ScoutZoneLvl
            };
        }

        /// <summary>
        /// Reporte la page sur la case. Chaque valeur ne l'est que si l'addon l'a envoyée : les zombies tués et
        /// les relevés des métiers n'envoient que leurs propres champs. Les objets et les citoyens restent à l'appelant.
        /// </summary>
        /// <returns>Les fourchettes de fouilles restantes observées pour la case.</returns>
        public static IReadOnlyList<DigBounds> Apply(UpdateCellInfoDto page,
            MapCell cell,
            IReadOnlyCollection<MapCell> townCells,
            DigObservations observations,
            int lastUpdateInfoId)
        {
            var observedBounds = new List<DigBounds>();
            cell.IdLastUpdateInfo = lastUpdateInfoId;
            cell.NbZombie = page.Zombies ?? cell.NbZombie;
            cell.NbZombieKilled = page.DeadZombies ?? cell.NbZombieKilled;
            if (page.Objects != null)
            {
                cell.IdFloorLastUpdateInfo = lastUpdateInfoId;
            }
            // Note « zone épuisée » de la page du désert (#mgd-zone-note), affichée à tous les métiers dès
            // que la zone est vide : sa présence comme son absence comptent.
            if (page.ZoneEmpty.HasValue)
            {
                var bounds = page.ZoneEmpty.Value ? DigBounds.Depleted : DigBounds.NotDepleted;
                if (observations.Observe(cell, bounds))
                {
                    observedBounds.Add(bounds);
                }
            }

            // Relevés des métiers Fouineur et Éclaireur : ils portent aussi sur les quatre cases adjacentes,
            // d'où l'application sur l'ensemble des cases de la ville.
            var jobBounds = townCells.ApplyJobRadars(observations,
                cell.X,
                cell.Y,
                page.ScavZoneLevel,
                page.ScoutZoneLvl,
                scoutVisits: null,
                scoutVisitsEntered: false,
                page.ScavNextCells,
                page.ScoutNextCells,
                lastUpdateInfoId);
            if (jobBounds.HasValue)
            {
                observedBounds.Add(jobBounds.Value);
            }
            return observedBounds;
        }

        private static bool IsUnavailable(HttpStatusCode status) => status == HttpStatusCode.TooManyRequests || (int)status >= 500;
    }
}
