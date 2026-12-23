using System;

namespace MyHordesOptimizerApi.Exceptions
{
    public class MhoFunctionalException : MhoException
    {
        public FunctionErrorCode ErrorCode { get; init; }
        public MhoFunctionalException(PlayerMessage playerMessage, FunctionErrorCode errorCode) : base(playerMessage.Fr, playerMessage)
        {
            ErrorCode = errorCode;
        }
    }

    public enum FunctionErrorCode
    {
        DeadCitizen
    }
}
