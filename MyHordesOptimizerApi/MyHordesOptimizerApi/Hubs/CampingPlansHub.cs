using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;
using MyHordesOptimizerApi.Providers.Interfaces;
using System;
using System.ComponentModel;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Hubs
{
    /// <summary>
    /// Hub de la page Campings : diffusion seule, les modifications passent par l'API. La ville est celle du jeton,
    /// le groupe SignalR est <c>mapId.ToString()</c>.
    /// </summary>
    [Authorize]
    public class CampingPlansHub : Hub
    {
        protected IUserInfoProvider UserInfoProvider { get; init; }

        public CampingPlansHub(IUserInfoProvider userInfoProvider)
        {
            UserInfoProvider = userInfoProvider;
        }

        public override async Task OnConnectedAsync()
        {
            var townId = UserInfoProvider.TownDetail?.TownId ?? 0;
            if (townId > 0)
            {
                await Groups.AddToGroupAsync(Context.ConnectionId, townId.ToString());
            }
            await base.OnConnectedAsync();
        }
    }

    public enum CampingPlansHubEvent
    {
        [Description("DaySaved")]
        DaySaved,
        [Description("DayDeleted")]
        DayDeleted,
        [Description("SimulationsChanged")]
        SimulationsChanged
    }
}
