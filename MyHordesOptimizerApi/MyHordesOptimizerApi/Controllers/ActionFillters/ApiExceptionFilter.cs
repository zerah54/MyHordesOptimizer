using AutoMapper;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Exception;
using MyHordesOptimizerApi.Exceptions;
using System;
using System.Net;

namespace MyHordesOptimizerApi.Controllers.ActionFillters;

public class ApiExceptionFilter : ExceptionFilterAttribute
{
    protected ILogger<ApiExceptionFilter> Logger { get; private set; }
    protected IMapper Mapper { get; private set; }

    public ApiExceptionFilter(ILogger<ApiExceptionFilter> logger, IMapper mapper)
    {
        Logger = logger;
        Mapper = mapper;
    }

    public override void OnException(ExceptionContext context)
    {
        var exception = context.Exception;
        if (exception is MyHordesApiException mhException)
        {
            Logger.LogInformation(exception.ToString());
            var result = new ObjectResult(exception.Message);
            result.StatusCode = (int)mhException.StatusCode;
            context.Result = result;

        }
        else if (exception is WebApiException webApiException)
        {
            Logger.LogError(exception, "WebApiException exception");
            // Sans la pile d'appels (ToString), qui reste dans le log : le client n'a besoin que de l'erreur distante.
            var result = new ObjectResult($"{webApiException.Message}{Environment.NewLine}{webApiException.StatusCode}{Environment.NewLine}{webApiException.Response}");
            result.StatusCode = (int)HttpStatusCode.FailedDependency;
            context.Result = result;
        }
        else if (exception is MhoForbiddenException)
        {
            Logger.LogWarning(exception.Message);
            var result = new ObjectResult(exception.Message);
            result.StatusCode = (int)HttpStatusCode.Forbidden;
            context.Result = result;
        }
        else if (exception is MhoConflictException)
        {
            Logger.LogInformation(exception.Message);
            var result = new ObjectResult(exception.Message);
            result.StatusCode = (int)HttpStatusCode.Conflict;
            context.Result = result;
        }
        else if (exception is MhoLockedException)
        {
            Logger.LogInformation(exception.Message);
            var result = new ObjectResult(exception.Message);
            result.StatusCode = StatusCodes.Status423Locked;
            context.Result = result;
        }
        else if (exception is MhoBadRequestException)
        {
            Logger.LogInformation(exception.Message);
            var result = new ObjectResult(exception.Message);
            result.StatusCode = (int)HttpStatusCode.BadRequest;
            context.Result = result;
        }
        else if (exception is MhoNotFoundException)
        {
            Logger.LogInformation(exception.Message);
            var result = new ObjectResult(exception.Message);
            result.StatusCode = (int)HttpStatusCode.NotFound;
            context.Result = result;
        }
        else if (exception is MhoFunctionalException)
        {
            Logger.LogInformation(exception.ToString());
            var result = new ObjectResult(Mapper.Map<ExceptionDto>(exception));
            result.StatusCode = (int)HttpStatusCode.OK;
            context.Result = result;
        }
        else
        {
            Logger.LogError(exception, "Erreur inattendue !");
            var result = new ObjectResult(null);
            result.StatusCode = (int)HttpStatusCode.InternalServerError;
            context.Result = result;
        }
    }
}