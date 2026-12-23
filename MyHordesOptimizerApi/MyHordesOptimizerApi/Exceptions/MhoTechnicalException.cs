using System;

namespace MyHordesOptimizerApi.Exceptions
{
    public class MhoTechnicalException : MhoException
    {
        public MhoTechnicalException(string? message, PlayerMessage? playerMessage = null) : base(message, playerMessage)
        {
        }

        public MhoTechnicalException(PlayerMessage playerMessage) : base(playerMessage.Fr, playerMessage)
        {
        }

        public MhoTechnicalException(string? message, Exception? innerException) : base(message, null, innerException)
        {
        }
    }
}
