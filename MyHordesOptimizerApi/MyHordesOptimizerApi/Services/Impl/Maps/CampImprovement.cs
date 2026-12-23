using System;

namespace MyHordesOptimizerApi.Services.Impl.Maps
{
    /// <summary>Niveau d'une case après les aménagements prévus.</summary>
    /// <param name="Refused">Aménagements que le jeu refuse, même dans le meilleur ordre.</param>
    /// <param name="DefenseObjectsLast">Il faut finir par les objets de défense : posés en premier, le niveau serait moins haut.</param>
    public readonly record struct PlannedImprovement(int Level, int Refused, bool DefenseObjectsLast);

    /// <summary>
    /// Aménagement d'une zone pour le camping (<c>Zone::improvementLevel</c> de MyHordes). MHO ne peut
    /// pas le relever : il est saisi depuis le site, avec son jour, et chaque nuit le fait baisser.
    /// </summary>
    public static class CampImprovement
    {
        /// <summary>Perte de chaque nuit (NightlyHandler : <c>max(0, niveau - 15)</c>).</summary>
        public const int NightlyDecay = 15;

        /// <summary>Le jeu refuse d'aménager une zone à partir de ce niveau (<c>zone_is_improvable</c>).</summary>
        public const int ImprovableBelow = 50;

        /// <summary>
        /// Niveau au jour <paramref name="currentDay"/> d'un aménagement saisi à <paramref name="level"/>
        /// le jour <paramref name="day"/>. <c>null</c> si rien n'a été saisi.
        /// </summary>
        public static int? CurrentLevel(int? level, int? day, int currentDay)
        {
            if (!level.HasValue || !day.HasValue)
            {
                return null;
            }

            return Decay(level.Value, currentDay - day.Value);
        }

        /// <summary>Niveau restant après <paramref name="nights"/> nuits.</summary>
        public static int Decay(int level, int nights)
        {
            return Math.Max(0, level - (NightlyDecay * Math.Max(0, nights)));
        }

        /// <summary>
        /// Niveau après les aménagements prévus, dans la limite du jeu et dans l'ordre qui monte le plus haut : le dernier aménagement
        /// accepté peut dépasser <see cref="ImprovableBelow"/>, autant que ce soit un objet de défense (49 + 9 = 58).
        /// À niveau égal, objets de défense en premier : une amélioration imprévue ne risque pas d'empêcher de les installer.
        /// </summary>
        public static PlannedImprovement ApplyPlanned(int level, int defenseObjects, int improvements, int defenseObjectValue, int improveValue)
        {
            var best = new PlannedImprovement(0, 0, false);
            for (var before = 0; before == 0 || (before <= improvements && best.Refused > 0 && level + (before * improveValue) < ImprovableBelow); before++)
            {
                var (reached, refused) = Install(level, before, defenseObjects, improvements - before, defenseObjectValue, improveValue);
                if (before == 0 || reached > best.Level)
                {
                    best = new PlannedImprovement(reached, refused, before > 0);
                }
            }
            return best;
        }

        /// <summary>Améliorations simples, puis objets de défense, puis le reste des améliorations simples.</summary>
        private static (int Level, int Refused) Install(int level, int improvementsBefore, int defenseObjects, int improvementsAfter, int defenseObjectValue, int improveValue)
        {
            var refused = 0;
            for (var action = 0; action < improvementsBefore + defenseObjects + improvementsAfter; action++)
            {
                if (level >= ImprovableBelow)
                {
                    refused++;
                    continue;
                }
                var isDefenseObject = action >= improvementsBefore && action < improvementsBefore + defenseObjects;
                level += isDefenseObject ? defenseObjectValue : improveValue;
            }
            return (level, refused);
        }

        /// <summary>
        /// Niveau après une saisie : le niveau donné (<paramref name="exactLevel"/>), sinon le niveau
        /// courant, plus les améliorations et objets de défense ajoutés (négatifs pour annuler).
        /// MHO ne plafonne pas : le jeu n'autorise une amélioration que sous 50, mais c'est au joueur
        /// de saisir ce qu'il a fait.
        /// </summary>
        public static int Apply(int? currentLevel, int? exactLevel, int improvements, int defenseObjects, int improveValue, int objectImproveValue)
        {
            var level = (exactLevel ?? currentLevel ?? 0) + (improvements * improveValue) + (defenseObjects * objectImproveValue);
            return Math.Max(0, level);
        }
    }
}
