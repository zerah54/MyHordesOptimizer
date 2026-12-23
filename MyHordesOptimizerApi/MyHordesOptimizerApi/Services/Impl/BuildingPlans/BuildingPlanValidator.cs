using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.BuildingPlans;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Extensions;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace MyHordesOptimizerApi.Services.Impl.BuildingPlans
{
    /// <summary>Validation des entrées d'une proposition (les identifiants ne sont pas vérifiés en base).</summary>
    public static class BuildingPlanValidator
    {
        public const int MaxContentBytes = 262144;
        private const int MaxRows = 500;
        private const int MaxLabel = 64;
        private const int MaxText = 200;
        private const int MaxInstructions = 2000;
        private const int MaxPa = 1000;
        private const int MaxItemValue = 10000;
        private const int MaxPlanTier = 2;
        private const int MaxFrozenTargets = 100;
        private const int MaxBasePlans = 60;
        /// <summary>Utilisations d'une action dans la journée : jusqu'à 5 fouilles des déchets (Fouineur 4, +1 par compétence héroïque).</summary>
        private const int MaxActionUses = 5;
        private static readonly string[] Pools = { "banned", "regular" };
        private static readonly HashSet<string> TownLineSources = new() { "rest", "dice", "cards", "guitar" };
        private static readonly string[] BuildingStepKinds = { "build", "repair" };
        private static readonly string[] BudgetModes = { "simple", "detailed" };
        private static readonly string[] PaTiers = { "b6", "b7" };
        private static readonly string[] Modes = { "finish", "leave", "survive" };
        private static readonly string[] LossKinds = { "destroyed", "bonus" };
        private static readonly string[] TaskKinds = { "home", "homeUpgrade", "action", "free", "repair" };
        private static readonly string[] RepairKits = { "red", "green" };
        private static readonly Regex TaskIdPattern = new("^[A-Za-z0-9_-]{1,24}$", RegexOptions.Compiled);
        private static readonly Regex ActionKeyPattern = new("^[a-z_]{1,64}$", RegexOptions.Compiled);

        public static string NormalizeName(string? name)
        {
            var trimmed = name?.Trim();
            if (string.IsNullOrEmpty(trimmed) || trimmed.Length > 64)
            {
                throw new MhoTechnicalException("Le nom de la proposition doit faire entre 1 et 64 caractères.", PlayerMessages.NameLength(64));
            }
            return trimmed;
        }

        public static string SerializeContent(BuildingPlanContentDto? content, HomeLimits limits)
        {
            if (content is null)
            {
                throw new MhoTechnicalException("Contenu de proposition absent.");
            }
            Check(content.BasePa >= 0 && content.BasePa <= MaxPa, "PA de base invalides.");
            Check(content.AllowedOverflow >= 0 && content.AllowedOverflow <= 100000, "Débordement autorisé invalide.");
            Check(content.AttackOverride is null || (content.AttackOverride >= 0 && content.AttackOverride <= 100000), "Attaque invalide.");
            Check(content.Citizens.Count <= MaxRows, "Trop de citoyens.");
            Check(content.TownLines.Count <= MaxRows, "Trop de lignes ville.");
            Check(content.DefenseSources.Count <= MaxRows, "Trop de sources de défense.");
            Check(content.Programs.Banned.Count <= MaxRows && content.Programs.Regular.Count <= MaxRows, "Trop d'étapes.");
            Check(content.Instructions is null || content.Instructions.Length <= MaxInstructions, "Consignes du jour trop longues.", PlayerMessages.TextTooLong);
            Check(content.PlanTiers.Count <= MaxRows, "Trop de niveaux de plan.");
            Check(content.PlanTiers.Values.All(tier => tier >= 0 && tier <= MaxPlanTier), "Niveau de plan invalide.");
            Check(content.Losses.Count <= MaxRows, "Trop de pertes prévues.");
            Check(content.Losses.All(loss => LossKinds.Contains(loss.Kind)), "Type de perte inconnu.");
            Check(content.Losses.Select(loss => (loss.BuildingId, loss.Kind)).Distinct().Count() == content.Losses.Count, "Perte prévue en double.");
            Check(content.BudgetMode is null || BudgetModes.Contains(content.BudgetMode), "Mode de budget inconnu.");
            Check(content.BasePaTier is null || PaTiers.Contains(content.BasePaTier), "Palier de PA de base inconnu.");
            Check(content.ExpeditionRab >= 0 && content.ExpeditionRab <= 100000, "PA de rab d'expédition invalides.");
            if (content.BasePlans is { } basePlans)
            {
                Check(basePlans.Count <= MaxBasePlans, "Trop de jours précédents.");
                Check(basePlans.Keys.All(key => int.TryParse(key, NumberStyles.None, CultureInfo.InvariantCulture, out var day) && day >= 1), "Jour précédent invalide.");
                Check(basePlans.Values.All(id => id is null || id > 0), "Proposition de jour précédent invalide.");
            }
            if (content.ValidatedBudget is { } validated)
            {
                Check(validated.ValidatedAt.Length <= MaxLabel, "Date de validation trop longue.");
                Check(validated.Pools.Count <= Pools.Length && validated.Pools.Keys.All(pool => Pools.Contains(pool)), "Poche de budget validé inconnue.");
                Check(validated.Pools.Values.All(pool => pool.Budget >= 0 && pool.Budget <= 100000 && pool.Cost >= 0 && pool.Cost <= 100000), "Budget validé invalide.");
                Check(validated.Steps.Count <= MaxRows, "Trop d'étapes validées.");
                Check(validated.Steps.All(step => BuildingStepKinds.Contains(step.Kind) && Pools.Contains(step.Pool) && step.PaCost >= 0 && step.PaCost <= 100000 && step.Invested >= 0 && step.Invested <= 100000 && step.Life >= 0 && step.Life <= 100000), "Étape validée invalide.");
            }

            foreach (var citizen in content.Citizens)
            {
                Check(citizen.BasePaOverride is null || (citizen.BasePaOverride >= 0 && citizen.BasePaOverride <= MaxPa), "PA de base citoyen invalides.");
                Check(citizen.Tasks.Count <= MaxRows, "Trop de tâches pour un citoyen.");
                foreach (var task in citizen.Tasks)
                {
                    ValidateTask(task, limits);
                }
                var ids = citizen.Tasks.Where(task => task.Id is not null).Select(task => task.Id).ToList();
                Check(ids.Distinct().Count() == ids.Count, "Identifiant de tâche en double.");
            }
            foreach (var line in content.TownLines)
            {
                Check(Pools.Contains(line.Pool), $"Poche inconnue : {line.Pool}.");
                Check(line.Pa >= -MaxPa && line.Pa <= MaxPa, "PA de ligne ville invalides.");
                Check(line.Label.Length <= MaxLabel, "Libellé de ligne trop long.", PlayerMessages.TextTooLong);
                Check(line.Source is null || TownLineSources.Contains(line.Source), $"Source de ligne inconnue : {line.Source}.");
            }
            foreach (var step in content.Programs.Banned.Concat(content.Programs.Regular))
            {
                ValidateStep(step, limits);
            }
            foreach (var source in content.DefenseSources)
            {
                Check(source.Pa >= 0 && source.Pa <= MaxPa && source.Def >= 0 && source.Def <= 100000 && source.Qty >= 0 && source.Qty <= 100000, "Source de défense invalide.");
                Check(source.Label.Length <= MaxLabel, "Libellé de source trop long.", PlayerMessages.TextTooLong);
            }

            var json = content.ToJson();
            Check(Encoding.UTF8.GetByteCount(json) <= MaxContentBytes, "La proposition dépasse la taille maximale (256 Ko).", PlayerMessages.ContentTooLarge);
            return json;
        }

        public static void ValidateItemValues(IReadOnlyDictionary<int, int>? values)
        {
            Check(values is not null, "Valeurs d'objets absentes.");
            Check(values!.Count <= 2000, "Trop de valeurs d'objets.");
            Check(values.Values.All(value => value >= 0 && value <= MaxItemValue), "Valeur d'objet invalide.");
        }

        /// <summary>Une réparation d'objets n'existe qu'en consigne de poche (<paramref name="allowOpenLevel"/>). Une action porte sa clé ; une maison (nul admis : niveau suivant) ou une amélioration structurée (nul admis pour une consigne de poche : « chacun ») porte un niveau visé dans les bornes du référentiel.</summary>
        private static void ValidateTask(PlanTaskDto task, HomeLimits limits, bool allowOpenLevel = false)
        {
            Check(TaskKinds.Contains(task.Kind), $"Type de tâche inconnu : {task.Kind}.");
            Check(task.Id is null || TaskIdPattern.IsMatch(task.Id), "Identifiant de tâche invalide.");
            Check(task.Pa >= 0 && task.Pa <= MaxPa, "PA de tâche invalides.");
            Check(task.Label is null || task.Label.Length <= MaxLabel, "Libellé de tâche trop long.", PlayerMessages.TextTooLong);
            Check(task.Ref is null || task.Ref.Length <= MaxLabel, "Référence de tâche trop longue.");
            Check(task.Kind != "action" || !string.IsNullOrWhiteSpace(task.Ref), "Action sans référence.");
            // La clé d'action finit dans l'URL des actions quotidiennes : seules des clés `a_z` sont admises.
            Check(task.Kind != "action" || ActionKeyPattern.IsMatch(task.Ref!), "Référence d'action invalide.");
            Check(task.Kind != "home" || task.Level is null || (task.Level >= 1 && task.Level <= limits.MaxHomeLevel), "Niveau d'habitation invalide.");
            if (task.Kind == "homeUpgrade" && task.Ref is not null)
            {
                Check((allowOpenLevel && task.Level is null) || (task.Level >= 1 && task.Level <= limits.MaxUpgradeLevel(task.Ref)), "Niveau d'amélioration invalide.");
            }
            Check(task.Count is null || (task.Kind == "action" && task.Count >= 1 && task.Count <= MaxActionUses) || (task.Kind == "repair" && task.Count >= 0 && task.Count <= MaxPa), "Nombre d'utilisations invalide.");
            Check(task.Kind != "repair" || allowOpenLevel, "La réparation d'objets est une consigne de poche.");
            Check(task.Kit is null || (task.Kind == "repair" && RepairKits.Contains(task.Kit)), "Kit de réparation invalide.");
            Check(task.Saw is null || task.Kind == "repair", "Scie hors réparation.");
        }

        /// <summary>Une étape porte un chantier (build/repair), un texte (instruction) ou une tâche de poche (task), jamais plusieurs.</summary>
        private static void ValidateStep(PlanStepDto step, HomeLimits limits)
        {
            if (step.Kind != "task")
            {
                Check(step.Task is null && step.BudgetPa is null && step.Frozen is null, "Seule une consigne de poche porte une tâche, un budget ou des niveaux figés.");
            }
            if (step.Kind == "task")
            {
                Check(step.BuildingId is null && step.Text is null && step.Mode is null, "Une consigne de poche ne porte ni chantier, ni texte, ni mode.");
                Check(step.Task is not null, "Consigne de poche sans tâche.");
                Check(step.Task!.Id is not null, "Consigne de poche sans identifiant.");
                ValidateTask(step.Task, limits, allowOpenLevel: true);
                Check(step.Note is null || step.Note.Length <= MaxText, "Note d'étape trop longue.", PlayerMessages.TextTooLong);
                Check(step.BudgetPa is null || (step.BudgetPa >= 0 && step.BudgetPa <= MaxPa), "Budget de consigne invalide.");
                if (step.Frozen is { } frozen)
                {
                    Check(step.Task.Kind != "free" && step.Task.Kind != "repair", "Une consigne libre ou de réparation n'est pas figée.");
                    Check(frozen.Values.All(target => target is null || target.Count is null || (step.Task.Kind == "action" && target.Count >= 1 && target.Count <= MaxActionUses)), "Utilisations figées invalides.");
                    Check(frozen.Count <= MaxFrozenTargets, "Trop de niveaux figés.");
                    Check(frozen.Keys.All(key => int.TryParse(key, NumberStyles.None, CultureInfo.InvariantCulture, out var id) && id > 0), "Citoyen de niveau figé invalide.");
                    var maxFrozenLevel = step.Task.Kind == "home" ? limits.MaxHomeLevel : step.Task.Kind == "homeUpgrade" && step.Task.Ref is not null ? limits.MaxUpgradeLevel(step.Task.Ref) : 0;
                    Check(frozen.Values.All(target => target is not null && target.Level >= 0 && target.Level <= maxFrozenLevel && target.Pa >= 0 && target.Pa <= MaxPa), "Niveau figé invalide.");
                }
                return;
            }
            if (step.Kind == "instruction")
            {
                Check(step.BuildingId is null, "Une consigne ne porte pas de chantier.");
                Check(step.Mode is null && step.Note is null, "Une consigne n'a ni mode ni note.");
                Check(!string.IsNullOrWhiteSpace(step.Text), "Consigne vide.");
                Check(step.Text!.Length <= MaxText, "Consigne trop longue.", PlayerMessages.TextTooLong);
                return;
            }
            Check(BuildingStepKinds.Contains(step.Kind), $"Type d'étape inconnu : {step.Kind}.");
            Check(step.BuildingId is not null, "Étape sans chantier.");
            Check(step.Text is null, "Une étape de chantier n'a pas de texte de consigne.");
            Check(step.Mode is null || Modes.Contains(step.Mode), $"Mode d'étape inconnu : {step.Mode}.");
            Check(step.Mode != "survive" || step.Kind == "repair", "« Passer la nuit » ne s'applique qu'à une réparation.");
            Check(step.TargetRemaining >= 0 && step.TargetRemaining <= 100000, "Cible d'étape invalide.");
            Check(step.Note is null || step.Note.Length <= MaxText, "Note d'étape trop longue.", PlayerMessages.TextTooLong);
        }

        private static void Check(bool condition, string message, PlayerMessage? playerMessage = null)
        {
            if (!condition)
            {
                throw new MhoTechnicalException(message, playerMessage);
            }
        }
    }
}
