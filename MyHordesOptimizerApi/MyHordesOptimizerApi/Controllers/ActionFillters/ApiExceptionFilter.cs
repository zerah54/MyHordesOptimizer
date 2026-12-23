using AutoMapper;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.Exception;
using MyHordesOptimizerApi.Exceptions;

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
        switch (exception)
        {
            case MyHordesApiException myHordesApiException:
                Logger.LogInformation(exception.ToString());
                context.Result = PlayerResult(context, myHordesApiException, (int)myHordesApiException.StatusCode);
                break;
            case WebApiException webApiException:
                Logger.LogError(exception, "WebApiException exception");
                context.Result = PlayerResult(context, webApiException, StatusCodes.Status424FailedDependency);
                break;
            case MhoForbiddenException forbidden:
                Logger.LogWarning("{Message}", exception.Message);
                context.Result = PlayerResult(context, forbidden, StatusCodes.Status403Forbidden);
                break;
            case MhoConflictException conflict:
                Logger.LogInformation("{Message}", exception.Message);
                context.Result = PlayerResult(context, conflict, StatusCodes.Status409Conflict);
                break;
            case MhoLockedException locked:
                Logger.LogInformation("{Message}", exception.Message);
                context.Result = PlayerResult(context, locked, StatusCodes.Status423Locked);
                break;
            case MhoBadRequestException badRequest:
                Logger.LogInformation("{Message}", exception.Message);
                context.Result = PlayerResult(context, badRequest, StatusCodes.Status400BadRequest);
                break;
            case MhoNotFoundException notFound:
                Logger.LogInformation("{Message}", exception.Message);
                context.Result = PlayerResult(context, notFound, StatusCodes.Status404NotFound);
                break;
            case MhoFunctionalException functional:
                Logger.LogInformation(exception.ToString());
                var dto = Mapper.Map<ExceptionDto>(exception);
                dto.Message = functional.PlayerMessage!.For(context.HttpContext.Request);
                context.Result = new ObjectResult(dto) { StatusCode = StatusCodes.Status200OK };
                break;
            case MhoTechnicalException { PlayerMessage: not null } technical:
                Logger.LogInformation("{Message}", exception.Message);
                context.Result = PlayerResult(context, technical, StatusCodes.Status400BadRequest);
                break;
            default:
                Logger.LogError(exception, "Erreur inattendue !");
                context.Result = new ObjectResult(null) { StatusCode = StatusCodes.Status500InternalServerError };
                break;
        }
    }

    /// <summary>Message de l'erreur, ou à défaut message général du statut, dans la langue du joueur.</summary>
    private static ObjectResult PlayerResult(ExceptionContext context, MhoException exception, int status)
    {
        var message = exception.PlayerMessage ?? PlayerMessages.ForStatus(status);
        return new ObjectResult(message.For(context.HttpContext.Request)) { StatusCode = status };
    }
}
