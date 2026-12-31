using Microsoft.Extensions.Logging;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Dtos.MyHordes;
using MyHordesOptimizerApi.Dtos.MyHordes.Building;
using MyHordesOptimizerApi.Dtos.MyHordes.Items;
using MyHordesOptimizerApi.Dtos.MyHordes.Town;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Abstract;
using MyHordesOptimizerApi.Repository.Interfaces;
using System;
using System.Collections.Generic;
using System.Net.Http;
using System.Threading.Tasks;

namespace MyHordesOptimizerApi.Repository.Impl
{
    public class MyHordesApiRepository : AbstractMyHordeRepositoryBase, IMyHordesApiRepository
    {
        public override string HttpClientName => nameof(MyHordesApiRepository);

        protected override string BaseEndpoint => "json";

        public MyHordesApiRepository(ILogger<MyHordesApiRepository> logger,
            IHttpClientFactory httpClientFactory,
            IMyHordesApiConfiguration myHordesApiConfiguration,
            IUserInfoProvider userKeyProvider) : base(logger, httpClientFactory, myHordesApiConfiguration, userKeyProvider)
        {
        }

        public Task<Dictionary<string, MyHordesItem>> GetItemsAsync()
        {
            var url = GenerateUrl(EndpointItems);
            url = AddParameterToQuery(url, _parameterFields, "id,name,count,broken,img,cat,heavy,deco,guard,desc");
            return base.GetAsync<Dictionary<string, MyHordesItem>>(url);
        }

        /// <summary>Champs demandés au login et par <c>GetBankAsync()</c> : ce que <c>GetSimpleMeAsync</c> enregistre, plus bâtiments (id, niveaux) et gazette (vent) pour la régénération nocturne des zones.</summary>
        public const string MeFields = "id,name,isGhost,locale,twinId,mapId,map.fields(id,date,wid,hei,conspiracy,bonusPts,days,custom,citizens.fields(id,name,isGhost,twinId,mapId,homeMessage,avatar,hero,job.fields(uid,name,id,desc),dead,out,baseDef,ban,x,y),city.fields(name,type,water,x,y,door,chaos,hard,devast,buildings.fields(id,hasLevels),news.fields(regenDir),bank.fields(uid,id,count,broken)),cadavers.fields(id,name,avatar,survival,origin,score,sp,dtype,comment,msg,cleanup.fields(user,type),rewards),season,phase,language,shaman,guide,cata),homeMessage,avatar,hero,job.fields(uid,name,id,desc),dead,out,baseDef,ban,x,y";

        // `rewards` est demandé NU dans cadavers (et non `rewards.fields(...)`) : côté MyHordes la
        // branche gérant les sous-champs est commentée et renverrait un objet vide sans erreur.
        // Il n'est volontairement PAS demandé dans playedMaps : ce champ coûte une requête SQL par
        // ville chez eux (>100 pour un vétéran) et cet appel part à chaque synchronisation.
        // L'historique par ville passe par l'import dédié, à la demande.
        public async Task<MyHordesUserDetailsDto> GetMeAsync()
        {
            var url = GenerateUrl(EndpointMe);
            // `playedMaps` : plus traité ici (voir commentaire dans GetSimpleMeAsync), l'historique des
            // villes jouées vient de GetUserPictos (import dédié, page profil).
            url = AddParameterToQuery(url, _parameterFields, MeFields);
            var response = await base.GetAsync<MyHordesUserDetailsDto>(url);
            response.Map?.ForgetChaosPositions();
            UserKeyProvider.UserId = response.Id!.Value;
            UserKeyProvider.UserName = response.Name!;
            return response;
        }

        /// <summary>Champs demandés par la mise à jour des outils externes (cf. <see cref="GetMapForToolsUpdateAsync"/>).</summary>
        public const string ToolsUpdateFields = "id,name,mapId,map.fields(id,wid,hei,days,zones.fields(x,y,nvt,exc,tag,danger,details.fields(z,h,dried),items.fields(uid,id,count,broken),building.fields(type,dig,camped,dried)),citizens.fields(id,name,avatar,homeMessage,baseDef,ban,job.fields(uid,name),dead,x,y),city.fields(name,type,water,x,y,door,chaos,devast,chantiers.fields(id,paCurrent,difficulty,maxLife,def,resourcesCurrent.fields(amount,rsc.fields(id)),actions,hasLevels),buildings.fields(id,life,maxLife,def,paCurrent,difficulty,resourcesCurrent.fields(amount,rsc.fields(id)),actions,hasLevels),defense.fields(total,base,buildings,upgrades,items,itemsMul,citizenHomes,citizenGuardians,watchmen,souls,temp,cadavers,guardiansInfos.fields(gardians,def),bonus),upgrades.fields(total,list.fields(name,level,update,buildingId)),bank.fields(uid,id,count,broken)),cadavers.fields(id,name,avatar,survival,dtype,comment,msg,sp),expeditions.fields(name,author.fields(id),length,points.fields(x,y)),season,phase,language,shaman,guide,cata),avatar,job.fields(uid,name,id,desc)";

        /// <summary>Champs de la gazette du jour (cf. <see cref="GetGazetteAsync"/>).</summary>
        public const string GazetteFields = "map.fields(days,city.fields(news.fields(z,def,regenDir,water)))";

        /// <summary>Appel minimal réservé à la capture de la gazette, faite une fois par jour et par ville.</summary>
        public Task<MyHordesUserDetailsDto> GetGazetteAsync()
        {
            var url = GenerateUrl(EndpointMe);
            url = AddParameterToQuery(url, _parameterFields, GazetteFields);
            return base.GetAsync<MyHordesUserDetailsDto>(url);
        }

        /// <summary>
        /// Variante de <see cref="GetMeAsync"/> réservée au chemin de mise à jour des outils externes
        /// (<c>ExternalToolsService</c>) : ne demande que ce que ce chemin consomme ou a explicitement
        /// prévu de consommer (chantiers/bâtiments/gazette/défense/améliorations/expéditions, en
        /// attente de leurs propres chantiers). Exclut `playedMaps`, `rewards`, `isGhost`, `twinId`,
        /// `locale`, `hard`/`custom` (redondants avec `type`), `conspiracy`, `bonusPts`, `date`,
        /// `estimations`/`estimationsNext` : aucun n'est utilisé ni prévu ici.
        /// <para>
        /// `citizens`, `cadavers` et `bank` sont demandés — chacun réduit au sous-ensemble de champs
        /// que <c>ExternalToolsService</c> persiste réellement (voir <c>TownMappingProfile</c>) — pour
        /// que ce chemin rafraîchisse ces trois-là comme le fait le login, plutôt que de laisser
        /// citoyens/cadavres/banque périmer entre deux connexions. `cleanup` et `rewards` des cadavres
        /// restent hors périmètre : le premier n'est pas encore branché côté modèle, le second
        /// alimente les pictos, gérés par le login via sa propre tâche de fond throttlée.
        /// </para>
        /// </summary>
        public async Task<MyHordesUserDetailsDto> GetMapForToolsUpdateAsync()
        {
            var url = GenerateUrl(EndpointMe);
            url = AddParameterToQuery(url, _parameterFields, ToolsUpdateFields);
            var response = await base.GetAsync<MyHordesUserDetailsDto>(url);
            response.Map?.ForgetChaosPositions();
            return response;
        }

        /// <summary>
        /// Variante minimale de <see cref="GetMeAsync"/> : ne demande que `id`. Réservée à la vérification
        /// d'appartenance d'un userKey (<c>MyHordesFetcherService.VerifyUserKeyOwnershipAsync</c>) — inutile
        /// d'y ramener toute la ville pour savoir juste "cette clé, c'est qui ?".
        /// </summary>
        public Task<MyHordesUserDetailsDto> GetMeIdentityAsync()
        {
            var url = GenerateUrl(EndpointMe);
            url = AddParameterToQuery(url, _parameterFields, "id");
            return base.GetAsync<MyHordesUserDetailsDto>(url);
        }

        // Référentiel complet des pictos. Dictionnaire indexé par le NOM du prototype (« r_ripflash_#00 »),
        // pas par son id. Seule source de `community`, absent du champ `rewards` des joueurs.
        public Task<Dictionary<string, MyHordesApiPictoDto>> GetPictosAsync()
        {
            var url = GenerateUrl(EndpointPictos);
            url = AddParameterToQuery(url, _parameterFields, "id,img,name,desc,community,rare");
            return base.GetAsync<Dictionary<string, MyHordesApiPictoDto>>(url);
        }

        /// <summary>MyHordes coupe lui-même vers 31 s : au-delà des 30 s des autres appels, pour recevoir les réponses de la dernière seconde.</summary>
        private static readonly TimeSpan UserPictosTimeout = TimeSpan.FromSeconds(90);

        public const string UserPictosFields = "id,rewards.fields(id,rare,number,img,name,desc),playedMaps.fields(mapId,mapName,season,phase,score,sp,dtype,survival,type,day,rewards)";

        /// <summary>Comme <see cref="UserPictosFields"/>, sans les pictos de chaque ville.</summary>
        public const string UserPictosFieldsWithoutTownDetail = "id,rewards.fields(id,rare,number,img,name,desc),playedMaps.fields(mapId,mapName,season,phase,score,sp,dtype,survival,type,day)";

        // Total des pictos d'un joueur + détail par ville de tout son historique, en un seul appel.
        // Fonctionne pour n'importe quel joueur (le champ n'est pas réservé au compte connecté), avec
        // la userkey de l'appelant.
        // APPEL LOURD : `rewards` dans playedMaps coûte une requête SQL par ville côté MyHordes (>100
        // pour un vétéran) et n'y est pas caché. À ne déclencher qu'à la demande, jamais en routine.
        // `rewards` de playedMaps doit rester NU : avec des sous-champs, MyHordes renvoie un objet vide.
        // Au-delà d'environ 31 s, MyHordes répond par un corps vide ou une page HTML : l'appel est alors
        // refait sans le détail par ville, pour importer au moins le total et l'historique.
        public async Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId)
        {
            try
            {
                return await GetUserPictosAsync(userId, UserPictosFields);
            }
            catch (MyHordesApiException e) when (e.PlayerMessage == PlayerMessages.MyHordesMaintenance)
            {
                Logger.LogInformation("GetUserPictos: réponse inexploitable pour {UserId}, nouvel essai sans le détail par ville", userId);
                return await GetUserPictosAsync(userId, UserPictosFieldsWithoutTownDetail);
            }
        }

        private Task<MyHordesUserDetailsDto> GetUserPictosAsync(int userId, string fields)
        {
            var url = GenerateUrl(EndpointUser);
            url = AddParameterToQuery(url, "id", userId.ToString());
            // `rewards` du joueur porte les libellés (4 langues) : ils alimentent le référentiel Picto.
            // `titles` et `comments` en sont volontairement exclus — chacun déclenche des requêtes
            // supplémentaires côté MyHordes, et on n'en fait rien.
            url = AddParameterToQuery(url, _parameterFields, fields);
            return base.GetAsync<MyHordesUserDetailsDto>(url, timeout: UserPictosTimeout);
        }

        // Identité de N joueurs quelconques en un appel. getUsersAPI ne tronque PAS la liste d'ids
        // (contrairement à /json/towns, limité à 50), mais fait un findOneBy par joueur : on batche
        // donc côté appelant. Seuls les champs légers sont demandés — playedMaps et rewards
        // coûteraient une requête SQL par ville et par joueur.
        public async Task<List<MyHordesUserDto>> GetUsersIdentityAsync(List<int> ids)
        {
            if (ids == null || ids.Count == 0)
            {
                return new List<MyHordesUserDto>();
            }

            var url = GenerateUrl(EndpointUsers);
            url = AddParameterToQuery(url, "ids", string.Join(",", ids));
            url = AddParameterToQuery(url, _parameterFields, "id,name,avatar");
            return await base.GetAsync<List<MyHordesUserDto>>(url);
        }

        public Task<Dictionary<string, MyHordesApiRuinDto>> GetRuinsAsync()
        {
            var url = GenerateUrl(EndpointRuins);
            url = AddParameterToQuery(url, _parameterFields, "id,name,desc,explorable,img");
            return base.GetAsync<Dictionary<string, MyHordesApiRuinDto>>(url);
        }

        public Task<Dictionary<string, MyHordesApiBuildingDto>> GetBuildingAsync()
        {
            var url = GenerateUrl(EndpointBuilding);
            url = AddParameterToQuery(url, _parameterFields, "id,img,name,desc,pa,maxLife,breakable,def,hasUpgrade,rarity,temporary,parent,resources,order");
            return base.GetAsync<Dictionary<string, MyHordesApiBuildingDto>>(url);
        }

        public async Task<List<int>> GetTownListAsync(int? season = null)
        {
            var url = GenerateUrl(EndpointTownList);
            if (season.HasValue)
            {
                url = AddParameterToQuery(url, "season", season.Value.ToString());
            }
            var response = await base.GetAsync<MyHordesTownListResponseDto>(url);
            return response?.Towns ?? new List<int>();
        }

        public async Task<List<int>> GetAlphaTownListAsync()
        {
            var url = GenerateUrl(EndpointTownList);
            url = AddParameterToQuery(url, "season", "a");
            var response = await base.GetAsync<MyHordesTownListResponseDto>(url);
            return response?.Towns ?? new List<int>();
        }

        public async Task<List<MyHordesTownDetailsDto>> GetTownDetailsAsync(List<int> ids)
        {
            if (ids == null || ids.Count == 0)
                return new List<MyHordesTownDetailsDto>();

            var url = GenerateUrl(EndpointTowns);
            url = AddParameterToQuery(url, "ids", string.Join(",", ids));
            // ⚠️ `sp` est INUTILE ICI, et ce n'est pas un défaut du déployé : cette route filtre les
            // sous-champs de `citizens` par une liste blanche codée en dur (JSONv1Controller l. 1925)
            // qui ne contient pas `sp`. Les points d'âme viennent donc de `map.cadavers` et de
            // `playedMaps`, qui passent leurs champs sans filtre. `citizens.score` reste, lui, le
            // score de la VILLE répété — pas un score d'âme individuel.
            // wid/hei/city ne sont pas exposés ici non plus (endpoint de classement) : Taille et Type
            // ne viennent que de /json/map, sur une ville live.
            url = AddParameterToQuery(url, _parameterFields,
                "id,mapId,day,mapName,language,season,phase,score,citizens.fields(id,name,survival,avatar,dtype,score,msg,comment)");
            return await base.GetAsync<List<MyHordesTownDetailsDto>>(url);
        }

        public async Task<MyHordesMap> GetMapDetailsAsync(int mapId)
        {
            var url = GenerateUrl(EndpointMap);
            url = AddParameterToQuery(url, "mapId", mapId.ToString());
            url = AddParameterToQuery(url, _parameterFields,
                "season,phase,language,days,wid,hei,city.fields(name,type,chaos,devast,door,water,x,y),citizens.fields(id,name,avatar,homeMessage,job.fields(uid,name,id,desc),x,y,ban,baseDef),cadavers.fields(id,name,avatar,survival,score,sp,dtype,msg,comment)");
            var map = await base.GetAsync<MyHordesMap>(url);
            map.ForgetChaosPositions();
            return map;
        }
    }
}