using System;

namespace MyHordesOptimizerApi.Exceptions
{
    /// <summary>Ressource introuvable ou appartenant à un autre utilisateur. Traduite en 404 par ApiExceptionFilter.</summary>
    public class MhoNotFoundException : MhoException
    {
        public MhoNotFoundException(string? message, PlayerMessage? playerMessage = null) : base(message, playerMessage)
        {
        }

        public MhoNotFoundException(PlayerMessage playerMessage) : base(playerMessage.Fr, playerMessage)
        {
        }
    }
}
