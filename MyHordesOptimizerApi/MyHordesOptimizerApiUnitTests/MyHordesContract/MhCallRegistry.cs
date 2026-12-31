using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Contract;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Repository.Impl;

namespace MyHordesOptimizerApiUnitTests.MyHordesContract
{
    /// <summary>
    /// Miroir des appels du <c>MyHordesApiRepository</c>. Les chaînes <c>fields=</c> doivent être
    /// identiques, caractère pour caractère, à celles du repository : toute divergence entre ce
    /// registre et le repository est un bug du registre.
    /// </summary>
    public static class MhCallRegistry
    {
        // GetTownListAsync est absent volontairement : /json/townlist ne prend pas de paramètre
        // fields=, il n'y a donc aucun chemin à confronter au DTO.
        public static IReadOnlyList<MhCall> All { get; } = new List<MhCall>
        {
            new(nameof(MyHordesApiRepository.GetRuinsAsync), MhEndpoints.Ruins,
                typeof(MyHordesApiRuinDto),
                "id,name,desc,explorable,img"),

            new(nameof(MyHordesApiRepository.GetPictosAsync), MhEndpoints.Pictos,
                typeof(MyHordesApiPictoDto),
                "id,img,name,desc,community,rare"),

            // `count` et `broken` sont demandés alors que le référentiel ne les émet jamais : ils
            // viennent de getArrayItem (banque, sol des zones), pas de getItemPrototypesData.
            // Les retirer de la chaîne serait un changement de comportement — chantier D.
            new(nameof(MyHordesApiRepository.GetItemsAsync), MhEndpoints.Items,
                typeof(MyHordesItem),
                "id,name,count,broken,img,cat,heavy,deco,guard,desc"),

            new(nameof(MyHordesApiRepository.GetBuildingAsync), MhEndpoints.Buildings,
                typeof(MyHordesApiBuildingDto),
                "id,img,name,desc,pa,maxLife,breakable,def,hasUpgrade,rarity,temporary,parent,resources"),

            // Vérifie au passage que [MhBare] laisse bien passer `playedMaps.rewards` demandé NU,
            // et que le `rewards` racine — branche getRewardsData, qui accepte des sous-champs —
            // n'est pas soumis à la même contrainte.
            new(nameof(MyHordesApiRepository.GetUserPictosAsync), MhEndpoints.User,
                typeof(MyHordesUserDetailsDto),
                MyHordesApiRepository.UserPictosFields),

            new(nameof(MyHordesApiRepository.UserPictosFieldsWithoutTownDetail), MhEndpoints.User,
                typeof(MyHordesUserDetailsDto),
                MyHordesApiRepository.UserPictosFieldsWithoutTownDetail),

            new(nameof(MyHordesApiRepository.GetUsersIdentityAsync), MhEndpoints.Users,
                typeof(MyHordesUserDto),
                "id,name,avatar"),

            new(nameof(MyHordesApiRepository.GetMeAsync), MhEndpoints.Me,
                typeof(MyHordesUserDetailsDto),
                MyHordesApiRepository.MeFields),

            new(nameof(MyHordesApiRepository.GetMapForToolsUpdateAsync), MhEndpoints.Me,
                typeof(MyHordesUserDetailsDto),
                MyHordesApiRepository.ToolsUpdateFields),

            new(nameof(MyHordesApiRepository.GetMapDetailsAsync), MhEndpoints.Map,
                typeof(MyHordesMap),
                "season,phase,wid,hei,city.fields(type,chaos,devast,door,water,x,y),citizens.fields(id,name,avatar,homeMessage),cadavers.fields(id,name,avatar,survival,score,dtype,msg,comment)"),

            // Vérifie aussi que [MhUnavailableOn(Towns)] sur `sp` ne se déclenche pas à tort :
            // le champ n'est pas demandé ici, aucune violation n'est donc attendue.
            new(nameof(MyHordesApiRepository.GetTownDetailsAsync), MhEndpoints.Towns,
                typeof(MyHordesTownDetailsDto),
                "id,mapId,day,mapName,language,season,phase,score,citizens.fields(id,name,survival,avatar,dtype,score,msg,comment)"),
        };
    }
}
