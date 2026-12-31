using Microsoft.AspNetCore.Http;
using System;

namespace MyHordesOptimizerApi.Exceptions
{
    /// <summary>Messages d'erreur montrés au joueur.</summary>
    public static class PlayerMessages
    {
        // Messages généraux, quand l'erreur n'a pas de message propre
        private static readonly PlayerMessage Unknown = new(
            "Une erreur s'est produite.",
            "An error occurred.",
            "Es ist ein Fehler aufgetreten.",
            "Se ha producido un error.");

        public static readonly PlayerMessage InvalidRequest = new(
            "La demande contient une valeur manquante ou invalide.",
            "The request contains a missing or invalid value.",
            "Die Anfrage enthält einen fehlenden oder ungültigen Wert.",
            "La solicitud contiene un valor ausente o no válido.");

        public static readonly PlayerMessage Forbidden = new(
            "Action refusée : vous n'y avez pas accès, ou l'élément n'existe plus.",
            "Action denied: you do not have access to it, or the item no longer exists.",
            "Aktion abgelehnt: Du hast keinen Zugriff darauf oder das Element existiert nicht mehr.",
            "Acción denegada: no tienes acceso o el elemento ya no existe.");

        public static readonly PlayerMessage NotFound = new(
            "Élément introuvable : il a peut-être été supprimé.",
            "Item not found: it may have been deleted.",
            "Element nicht gefunden: Es wurde möglicherweise gelöscht.",
            "Elemento no encontrado: puede que se haya eliminado.");

        public static readonly PlayerMessage ModifiedMeanwhile = new(
            "Cet élément a été modifié entre-temps : rechargez la page.",
            "This item has been modified in the meantime: reload the page.",
            "Dieses Element wurde inzwischen geändert: Lade die Seite neu.",
            "Este elemento se ha modificado mientras tanto: recarga la página.");

        public static readonly PlayerMessage Locked = new(
            "Cet élément est en cours de modification ailleurs.",
            "This item is being edited elsewhere.",
            "Dieses Element wird gerade an anderer Stelle bearbeitet.",
            "Este elemento se está modificando en otro lugar.");

        public static readonly PlayerMessage ExternalServiceFailed = new(
            "Un site externe n'a pas répondu correctement. Réessayez dans quelques minutes.",
            "An external site did not respond correctly. Try again in a few minutes.",
            "Eine externe Seite hat nicht richtig geantwortet. Versuche es in ein paar Minuten erneut.",
            "Un sitio externo no ha respondido correctamente. Inténtalo de nuevo en unos minutos.");

        public static readonly PlayerMessage ExternalServiceTimeout = new(
            "Le site externe n'a pas répondu à temps. Réessayez dans quelques minutes.",
            "The external site did not respond in time. Try again in a few minutes.",
            "Die externe Seite hat nicht rechtzeitig geantwortet. Versuche es in ein paar Minuten erneut.",
            "El sitio externo no ha respondido a tiempo. Inténtalo de nuevo en unos minutos.");

        public static PlayerMessage ExternalServiceError(int status, string? response) => new(
            $"Le site externe a répondu par une erreur {status}{Suffix(" : ", response)}",
            $"The external site responded with error {status}{Suffix(": ", response)}",
            $"Die externe Seite hat mit dem Fehler {status} geantwortet{Suffix(": ", response)}",
            $"El sitio externo ha respondido con el error {status}{Suffix(": ", response)}");

        public static PlayerMessage ToolRefusedUpdate(string tool, string? reason) => new(
            $"{tool} a refusé la mise à jour : {reason}",
            $"{tool} refused the update: {reason}",
            $"{tool} hat die Aktualisierung abgelehnt: {reason}",
            $"{tool} ha rechazado la actualización: {reason}");

        // MyHordes
        public static readonly PlayerMessage MyHordesMaintenance = new(
            "Le site MyHordes est en maintenance.",
            "The MyHordes site is under maintenance.",
            "Die MyHordes-Seite wird gerade gewartet.",
            "El sitio de MyHordes está en mantenimiento.");

        public static readonly PlayerMessage MyHordesNightlyAttack = new(
            "Le site est assiégé par des hordes de zombies !",
            "The site is under siege by hordes of zombies!",
            "Die Seite wird von Zombiehorden belagert!",
            "¡El sitio está asediado por hordas de zombis!");

        public static readonly PlayerMessage MyHordesQuotaReached = new(
            "Quota dépassé. Tout devrait fonctionner de nouveau d'ici quelques minutes.",
            "Quota exceeded. Everything should work again within a few minutes.",
            "Kontingent überschritten. In ein paar Minuten sollte alles wieder funktionieren.",
            "Cuota superada. Todo debería volver a funcionar en unos minutos.");

        /// <summary>Complète l'échec de la carte quand MyHordes n'a pas répondu.</summary>
        public static readonly PlayerMessage PageReadingsSaved = new(
            "Les informations lues sur la page ont quand même été enregistrées.",
            "The information read on the page was saved anyway.",
            "Die auf der Seite gelesenen Informationen wurden trotzdem gespeichert.",
            "La información leída en la página se ha guardado de todos modos.");

        public static readonly PlayerMessage InvalidUserKey = new(
            "Clé d'utilisateur invalide.",
            "Invalid user key.",
            "Ungültiger Benutzerschlüssel.",
            "Clave de usuario no válida.");

        public static readonly PlayerMessage PictosImportedRecently = new(
            "Les récompenses de ce joueur ont déjà été importées récemment.",
            "This player's distinctions have already been imported recently.",
            "Die Auszeichnungen dieses Spielers wurden erst kürzlich importiert.",
            "Las distinciones de este jugador ya se han importado recientemente.");

        // Saisies communes
        public static readonly PlayerMessage NameTaken = new(
            "Ce nom est déjà utilisé.",
            "This name is already in use.",
            "Dieser Name wird bereits verwendet.",
            "Este nombre ya está en uso.");

        public static readonly PlayerMessage TextTooLong = new(
            "Le texte est trop long.",
            "The text is too long.",
            "Der Text ist zu lang.",
            "El texto es demasiado largo.");

        public static readonly PlayerMessage ContentTooLarge = new(
            "Le contenu est trop volumineux pour être enregistré.",
            "The content is too large to be saved.",
            "Der Inhalt ist zu groß, um gespeichert zu werden.",
            "El contenido es demasiado grande para guardarlo.");

        public static PlayerMessage NameLength(int max) => new(
            $"Le nom doit contenir de 1 à {max} caractères.",
            $"The name must be between 1 and {max} characters long.",
            $"Der Name muss zwischen 1 und {max} Zeichen lang sein.",
            $"El nombre debe tener entre 1 y {max} caracteres.");

        public static PlayerMessage LimitReached(int max) => new(
            $"Limite atteinte : {max} au maximum.",
            $"Limit reached: {max} at most.",
            $"Limit erreicht: höchstens {max}.",
            $"Límite alcanzado: {max} como máximo.");

        // Villes et citoyens
        public static readonly PlayerMessage NotTownCitizen = new(
            "Vous n'êtes pas citoyen de cette ville.",
            "You are not a citizen of this town.",
            "Du bist kein Bürger dieser Stadt.",
            "No eres habitante de este pueblo.");

        public static readonly PlayerMessage NotAliveTownCitizen = new(
            "Vous n'êtes pas un citoyen vivant de cette ville.",
            "You are not a living citizen of this town.",
            "Du bist kein lebender Bürger dieser Stadt.",
            "No eres un habitante vivo de este pueblo.");

        public static readonly PlayerMessage SentTownMismatch = new(
            "La ville envoyée n'est pas votre ville actuelle dans MyHordes : rechargez la page.",
            "The town sent is not your current town in MyHordes: reload the page.",
            "Die gesendete Stadt ist nicht deine aktuelle Stadt in MyHordes: Lade die Seite neu.",
            "El pueblo enviado no es tu pueblo actual en MyHordes: recarga la página.");

        public static readonly PlayerMessage TownOfOtherSeason = new(
            "Cette ville est confondue avec celle d'une autre saison : la mise à jour est ignorée.",
            "This town is being mistaken for one from another season: the update is ignored.",
            "Diese Stadt wird mit einer Stadt aus einer anderen Saison verwechselt: Die Aktualisierung wird ignoriert.",
            "Este pueblo se confunde con uno de otra temporada: se ignora la actualización.");

        public static readonly PlayerMessage PositionsOnlyInChaos = new(
            "Les positions ne se saisissent qu'en ville en chaos ou dévastée.",
            "Positions can only be entered in a town in chaos or devastated.",
            "Positionen können nur in einer Stadt im Chaos oder einer zerstörten Stadt eingetragen werden.",
            "Las posiciones solo se pueden introducir en un pueblo en caos o devastado.");

        public static PlayerMessage DeadCitizen(string name) => new(
            $"Le citoyen {name} est décédé !",
            $"Citizen {name} is dead!",
            $"Der Bürger {name} ist tot!",
            $"¡El habitante {name} ha muerto!");

        // Plans de chantiers, de veille et de camping
        public static readonly PlayerMessage TownFinished = new(
            "Cette ville est terminée : ses plans ne sont plus modifiables.",
            "This town is over: its plans can no longer be edited.",
            "Diese Stadt ist beendet: Ihre Pläne können nicht mehr geändert werden.",
            "Este pueblo ha terminado: sus planes ya no se pueden modificar.");

        public static readonly PlayerMessage PastDay = new(
            "Ce jour est passé : il ne se modifie plus.",
            "This day is over: it can no longer be edited.",
            "Dieser Tag ist vorbei: Er kann nicht mehr geändert werden.",
            "Este día ya ha pasado: no se puede modificar.");

        public static readonly PlayerMessage ChosenScenarioNotDeletable = new(
            "Le scénario retenu pour la ville ne se supprime pas : retenez-en un autre d'abord.",
            "The scenario chosen for the town cannot be deleted: choose another one first.",
            "Das für die Stadt ausgewählte Szenario kann nicht gelöscht werden: Wähle zuerst ein anderes aus.",
            "El escenario elegido para el pueblo no se puede eliminar: elige otro primero.");

        public static readonly PlayerMessage WatchHistoryNotDeletable = new(
            "Suppression impossible : l'historique de fatigue des veilleurs en dépend.",
            "Cannot be deleted: the night watch fatigue history depends on it.",
            "Löschen nicht möglich: Der Ermüdungsverlauf der Nachtwache hängt davon ab.",
            "No se puede eliminar: el historial de fatiga de la vigilia depende de ello.");

        public static readonly PlayerMessage LastWatchProposalNotDeletable = new(
            "La dernière proposition d'un jour ne se supprime pas : raccourcissez plutôt le scénario.",
            "The last proposal of a day cannot be deleted: shorten the scenario instead.",
            "Der letzte Vorschlag eines Tages kann nicht gelöscht werden: Verkürze stattdessen das Szenario.",
            "La última propuesta de un día no se puede eliminar: acorta el escenario.");

        public static readonly PlayerMessage LastDayBeforeToday = new(
            "Le dernier jour ne peut pas précéder le jour actuel.",
            "The last day cannot be before the current day.",
            "Der letzte Tag darf nicht vor dem aktuellen Tag liegen.",
            "El último día no puede ser anterior al día actual.");

        public static PlayerMessage DayAlreadyPlanned(int day) => new(
            $"Le jour {day} a déjà son plan.",
            $"Day {day} already has its plan.",
            $"Tag {day} hat bereits einen Plan.",
            $"El día {day} ya tiene su plan.");

        public static PlayerMessage DayNotPlanned(int day) => new(
            $"Le jour {day} n'a pas de plan.",
            $"Day {day} has no plan.",
            $"Tag {day} hat keinen Plan.",
            $"El día {day} no tiene plan.");

        public static readonly PlayerMessage CampingCellTaken = new(
            "Cette case est déjà dans le plan.",
            "This zone is already in the plan.",
            "Dieses Feld ist bereits im Plan.",
            "Esta casilla ya está en el plan.");

        public static readonly PlayerMessage CampingCellInvalid = new(
            "On ne peut pas camper sur cette case.",
            "You cannot camp in this zone.",
            "Auf diesem Feld kann man nicht campen.",
            "No se puede acampar en esta casilla.");

        // Liste de courses
        public static readonly PlayerMessage ItemAlreadyListed = new(
            "Cet objet figure déjà dans la liste pour cette zone.",
            "This item is already in the list for this area.",
            "Dieser Gegenstand steht für diesen Bereich bereits auf der Liste.",
            "Este objeto ya figura en la lista para esta zona.");

        public static readonly PlayerMessage EmptyItemGroup = new(
            "Un groupe doit contenir au moins un objet.",
            "A group must contain at least one item.",
            "Eine Gruppe muss mindestens einen Gegenstand enthalten.",
            "Un grupo debe contener al menos un objeto.");

        // Goules
        public static readonly PlayerMessage GhoulLastDayTooEarly = new(
            "Le dernier jour suivi précède le jour de transformation en goule.",
            "The last tracked day is before the day of turning into a ghoul.",
            "Der letzte verfolgte Tag liegt vor dem Tag der Verwandlung in einen Ghul.",
            "El último día seguido es anterior al día de la transformación en mutante.");

        public static readonly PlayerMessage GhoulOneMealPerDay = new(
            "Une goule ne prend qu'un seul repas par jour.",
            "A ghoul only has one meal per day.",
            "Ein Ghul nimmt nur eine Mahlzeit pro Tag zu sich.",
            "Un mutante solo come una vez al día.");

        public static PlayerMessage TownStateKnown(int day) => new(
            $"L'état de la ville est déjà connu pour le jour {day}.",
            $"The state of the town is already known for day {day}.",
            $"Der Zustand der Stadt ist für Tag {day} bereits bekannt.",
            $"El estado del pueblo ya se conoce para el día {day}.");

        // Pré-villes
        public static readonly PlayerMessage PreTownNotMember = new(
            "Vous n'êtes pas membre de cette pré-ville.",
            "You are not a member of this pre-town.",
            "Du bist kein Mitglied dieser Vorstadt.",
            "No eres miembro de esta ciudad previa.");

        public static readonly PlayerMessage PreTownOrganizersOnly = new(
            "Réservé aux organisateurs de la pré-ville.",
            "Reserved for the organizers of the pre-town.",
            "Den Organisatoren der Vorstadt vorbehalten.",
            "Reservado a los organizadores de la ciudad previa.");

        public static readonly PlayerMessage PreTownReadOnly = new(
            "Cette pré-ville est liée à une ville : elle ne se modifie plus.",
            "This pre-town is linked to a town: it can no longer be edited.",
            "Diese Vorstadt ist mit einer Stadt verknüpft: Sie kann nicht mehr geändert werden.",
            "Esta ciudad previa está vinculada a un pueblo: ya no se puede modificar.");

        public static readonly PlayerMessage PreTownNotLinked = new(
            "Cette pré-ville n'est pas liée.",
            "This pre-town is not linked.",
            "Diese Vorstadt ist nicht verknüpft.",
            "Esta ciudad previa no está vinculada.");

        public static readonly PlayerMessage PreTownAlreadyLinked = new(
            "Cette pré-ville est déjà liée à une ville.",
            "This pre-town is already linked to a town.",
            "Diese Vorstadt ist bereits mit einer Stadt verknüpft.",
            "Esta ciudad previa ya está vinculada a un pueblo.");

        public static readonly PlayerMessage TownLinkedToOtherPreTown = new(
            "Cette ville est déjà liée à une autre pré-ville.",
            "This town is already linked to another pre-town.",
            "Diese Stadt ist bereits mit einer anderen Vorstadt verknüpft.",
            "Este pueblo ya está vinculado a otra ciudad previa.");

        public static readonly PlayerMessage UnlinkDelayExpired = new(
            "Le délai pour délier la pré-ville est dépassé.",
            "The time limit for unlinking the pre-town has passed.",
            "Die Frist zum Lösen der Verknüpfung der Vorstadt ist abgelaufen.",
            "El plazo para desvincular la ciudad previa ha terminado.");

        public static readonly PlayerMessage UnlinkTownFinished = new(
            "La ville est terminée.",
            "The town is over.",
            "Die Stadt ist beendet.",
            "El pueblo ha terminado.");

        public static readonly PlayerMessage NoCurrentTown = new(
            "Vous n'êtes citoyen d'aucune ville en cours.",
            "You are not a citizen of any ongoing town.",
            "Du bist in keiner laufenden Stadt Bürger.",
            "No eres habitante de ningún pueblo en curso.");

        public static readonly PlayerMessage TownNotKnownYet = new(
            "Votre ville n'est pas encore connue de MyHordes Optimizer.",
            "Your town is not yet known to MyHordes Optimizer.",
            "Deine Stadt ist MyHordes Optimizer noch nicht bekannt.",
            "MyHordes Optimizer aún no conoce tu pueblo.");

        public static readonly PlayerMessage PreTownNeedsOrganizer = new(
            "Une pré-ville doit garder au moins un organisateur.",
            "A pre-town must keep at least one organizer.",
            "Eine Vorstadt muss mindestens einen Organisator behalten.",
            "Una ciudad previa debe conservar al menos un organizador.");

        public static PlayerMessage SimulatedCitizens(int min, int max) => new(
            $"Le nombre de citoyens simulés doit être compris entre {min} et {max}.",
            $"The number of simulated citizens must be between {min} and {max}.",
            $"Die Anzahl der simulierten Bürger muss zwischen {min} und {max} liegen.",
            $"El número de habitantes simulados debe estar entre {min} y {max}.");

        public static PlayerMessage AliasLength(int max) => new(
            $"L'alias doit contenir de 1 à {max} caractères.",
            $"The alias must be between 1 and {max} characters long.",
            $"Der Alias muss zwischen 1 und {max} Zeichen lang sein.",
            $"El alias debe tener entre 1 y {max} caracteres.");

        // Estimations
        public static readonly PlayerMessage NoEstimation = new(
            "Aucune estimation saisie pour ce jour d'attaque.",
            "No estimate entered for this attack day.",
            "Keine Schätzung für diesen Angriffstag eingetragen.",
            "No se ha introducido ninguna estimación para este día de ataque.");

        public static readonly PlayerMessage EstimationsChanged = new(
            "Les saisies ont été modifiées pendant l'affinage : relancez-le.",
            "The entries were modified during the refinement: run it again.",
            "Die Eingaben wurden während der Verfeinerung geändert: Starte sie erneut.",
            "Los datos introducidos se han modificado durante el refinamiento: vuelve a iniciarlo.");

        // Démineur
        public static readonly PlayerMessage MinesweeperGameOver = new(
            "Cette partie est déjà terminée.",
            "This game is already over.",
            "Dieses Spiel ist bereits beendet.",
            "Esta partida ya ha terminado.");

        public static readonly PlayerMessage MinesweeperDailyAlreadyPlayed = new(
            "Vous avez déjà tenté le défi du jour pour cette taille.",
            "You have already attempted the daily challenge for this size.",
            "Du hast die tägliche Herausforderung für diese Größe bereits versucht.",
            "Ya has intentado el desafío del día para este tamaño.");

        public static readonly PlayerMessage MinesweeperTooManyMines = new(
            "Nombre de mines invalide : la zone de départ (3x3) doit rester sûre.",
            "Invalid number of mines: the starting area (3x3) must remain safe.",
            "Ungültige Anzahl an Minen: Der Startbereich (3x3) muss sicher bleiben.",
            "Número de minas no válido: la zona inicial (3x3) debe seguir siendo segura.");

        public static PlayerMessage MinesweeperDimensions(int maxWidth, int maxHeight, int maxCells) => new(
            $"Dimensions invalides : {maxWidth}x{maxHeight} et {maxCells} cases au maximum.",
            $"Invalid dimensions: {maxWidth}x{maxHeight} and {maxCells} cells at most.",
            $"Ungültige Abmessungen: höchstens {maxWidth}x{maxHeight} und {maxCells} Felder.",
            $"Dimensiones no válidas: {maxWidth}x{maxHeight} y {maxCells} casillas como máximo.");

        /// <summary>Message d'une erreur de mise à jour d'outil ; la réponse du site externe est gardée si elle est lisible (pas une page HTML).</summary>
        public static PlayerMessage ForToolFailure(Exception exception) => exception switch
        {
            MhoException { PlayerMessage: { } message } => message,
            WebApiException e => ExternalServiceError((int)e.StatusCode, e.Response),
            MhoTechnicalException { InnerException: OperationCanceledException } => ExternalServiceTimeout,
            _ => Unknown
        };

        private static string Suffix(string separator, string? response) => string.IsNullOrWhiteSpace(response) || response.TrimStart().StartsWith('<') ? string.Empty : separator + response;

        /// <summary>Message général d'un statut HTTP.</summary>
        public static PlayerMessage ForStatus(int status) => status switch
        {
            StatusCodes.Status400BadRequest => InvalidRequest,
            StatusCodes.Status403Forbidden => Forbidden,
            StatusCodes.Status404NotFound => NotFound,
            StatusCodes.Status409Conflict => ModifiedMeanwhile,
            StatusCodes.Status423Locked => Locked,
            StatusCodes.Status424FailedDependency => ExternalServiceFailed,
            _ => Unknown
        };
    }
}
