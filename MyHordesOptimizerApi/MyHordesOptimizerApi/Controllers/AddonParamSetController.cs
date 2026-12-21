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
public class AddonParamSetController : AbstractMyHordesOptimizerControllerBase
{
    private readonly IAddonParamSetService _addonParamSetService;

    public AddonParamSetController(ILogger<AddonParamSetController> logger, IUserInfoProvider userInfoProvider, IAddonParamSetService addonParamSetService)
        : base(logger, userInfoProvider)
    {
        _addonParamSetService = addonParamSetService;
    }

    [HttpGet]
    public ActionResult<List<AddonParamSetDto>> GetMine()
        => Ok(_addonParamSetService.GetMine(UserInfoProvider.UserId));

    [HttpPost]
    public ActionResult<AddonParamSetDto> Create([FromBody] UpsertAddonParamSetRequestDto request)
        => Ok(_addonParamSetService.Create(UserInfoProvider.UserId, request));

    [HttpPut("{id:int}")]
    public ActionResult<AddonParamSetDto> Update([FromRoute] int id, [FromBody] UpsertAddonParamSetRequestDto request)
        => Ok(_addonParamSetService.Update(UserInfoProvider.UserId, id, request));

    [HttpDelete("{id:int}")]
    public ActionResult Delete([FromRoute] int id)
    {
        _addonParamSetService.Delete(UserInfoProvider.UserId, id);
        return NoContent();
    }
}
