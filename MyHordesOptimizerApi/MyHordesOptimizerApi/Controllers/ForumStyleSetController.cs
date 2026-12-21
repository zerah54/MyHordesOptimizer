using System.Collections.Generic;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Controllers.Abstract;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.AddonParamSet;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Services.Interfaces;

namespace MyHordesOptimizerApi.Controllers;

[ApiController]
[Route("[controller]")]
[Authorize]
public class ForumStyleSetController : AbstractMyHordesOptimizerControllerBase
{
    private readonly IForumStyleSetService _forumStyleSetService;

    public ForumStyleSetController(ILogger<ForumStyleSetController> logger, IUserInfoProvider userInfoProvider, IForumStyleSetService forumStyleSetService)
        : base(logger, userInfoProvider)
    {
        _forumStyleSetService = forumStyleSetService;
    }

    [HttpGet]
    public ActionResult<List<ForumStyleSetDto>> GetMine()
        => Ok(_forumStyleSetService.GetMine(UserInfoProvider.UserId));

    [HttpPost]
    public ActionResult<ForumStyleSetDto> Create([FromBody] UpsertForumStyleSetRequestDto request)
        => Ok(_forumStyleSetService.Create(UserInfoProvider.UserId, request));

    [HttpPut("{id:int}")]
    public ActionResult<ForumStyleSetDto> Update([FromRoute] int id, [FromBody] UpsertForumStyleSetRequestDto request)
        => Ok(_forumStyleSetService.Update(UserInfoProvider.UserId, id, request));

    [HttpDelete("{id:int}")]
    public ActionResult Delete([FromRoute] int id)
    {
        _forumStyleSetService.Delete(UserInfoProvider.UserId, id);
        return NoContent();
    }
}
