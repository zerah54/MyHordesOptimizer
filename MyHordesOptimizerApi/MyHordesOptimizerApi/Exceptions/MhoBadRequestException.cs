using System;

namespace MyHordesOptimizerApi.Exceptions
{
    /// <summary>Requête invalide (valeur refusée). Traduite en 400 par ApiExceptionFilter.</summary>
    public class MhoBadRequestException : MhoException
    {
        public MhoBadRequestException(string? message, PlayerMessage? playerMessage = null) : base(message, playerMessage)
        {
        }

        public MhoBadRequestException(PlayerMessage playerMessage) : base(playerMessage.Fr, playerMessage)
        {
        }
    }
}
