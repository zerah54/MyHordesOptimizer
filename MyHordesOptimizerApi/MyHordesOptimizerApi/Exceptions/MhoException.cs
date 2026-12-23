using System;

namespace MyHordesOptimizerApi.Exceptions
{
    /// <summary>Erreur dont <see cref="Exception.Message"/> va au log ; le joueur lit <see cref="PlayerMessage"/>, ou un message général quand il manque.</summary>
    public abstract class MhoException : Exception
    {
        public PlayerMessage? PlayerMessage { get; }

        protected MhoException(string? message, PlayerMessage? playerMessage = null, Exception? innerException = null) : base(message, innerException)
        {
            PlayerMessage = playerMessage;
        }
    }
}
