using System;
using System.Collections.Generic;
using System.Net;
using System.Net.Http;
using System.Threading;
using System.Threading.Tasks;
using System.Web;
using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using MyHordesOptimizerApi.Configuration.Interfaces;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Providers.Interfaces;
using MyHordesOptimizerApi.Repository.Impl;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.Repository
{
    /// <summary>En maintenance, MyHordes renvoie une page HTML sur les routes /json/* : l'appelant doit recevoir une erreur lisible, pas un JsonReaderException brut.</summary>
    public class MyHordesApiRepositoryTests
    {
        private sealed class StubHandler : HttpMessageHandler
        {
            public string ResponseBody { get; set; } = "{}";
            /// <summary>Réponses successives ; une fois épuisées, <see cref="ResponseBody"/>.</summary>
            public Queue<string> NextBodies { get; } = new();
            public List<string> RequestedFields { get; } = new();

            protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
            {
                RequestedFields.Add(HttpUtility.ParseQueryString(request.RequestUri!.Query)["fields"]!);
                var body = NextBodies.Count > 0 ? NextBodies.Dequeue() : ResponseBody;
                return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body) });
            }
        }

        private sealed class StubHttpClientFactory : IHttpClientFactory
        {
            private readonly HttpMessageHandler _handler;
            public HttpClient? LastClient { get; private set; }
            public StubHttpClientFactory(HttpMessageHandler handler) { _handler = handler; }
            public HttpClient CreateClient(string name) => LastClient = new(_handler, disposeHandler: false) { Timeout = TimeSpan.FromSeconds(30) };
        }

        private sealed class StubConfiguration : IMyHordesApiConfiguration
        {
            public string Url => "https://mh.test";
            public string AppKey => "appkey";
        }

        private sealed class StubUserInfoProvider : IUserInfoProvider
        {
            public string? UserKey { get; set; } = "userkey";
            public int UserId { get; set; }
            public string? UserName { get; set; }
            public SimpleMeTownDetailDto? TownDetail { get; set; }
            public LastUpdateInfoDto GenerateLastUpdateInfo() => new();
        }

        private static MyHordesApiRepository NewRepository(StubHandler handler) => NewRepository(new StubHttpClientFactory(handler));

        private static MyHordesApiRepository NewRepository(StubHttpClientFactory factory)
        {
            return new MyHordesApiRepository(NullLogger<MyHordesApiRepository>.Instance, factory, new StubConfiguration(), new StubUserInfoProvider());
        }

        [Fact]
        public async Task GetUserPictos_AttendPlusLongtempsQueLesAutresAppels()
        {
            var factory = new StubHttpClientFactory(new StubHandler());
            var repository = NewRepository(factory);

            await repository.GetUserPictosAsync(1);
            factory.LastClient!.Timeout.Should().Be(TimeSpan.FromSeconds(90));

            await repository.GetMeIdentityAsync();
            factory.LastClient!.Timeout.Should().Be(TimeSpan.FromSeconds(30));
        }

        [Theory]
        [InlineData("")]
        [InlineData("<html><body>Maximum execution time exceeded</body></html>")]
        public async Task GetUserPictos_ReponseCoupeeParMyHordes_RefaitLAppelSansLeDetailParVille(string cutBody)
        {
            var handler = new StubHandler { ResponseBody = "{\"id\":7,\"playedMaps\":[{\"mapId\":12}]}" };
            handler.NextBodies.Enqueue(cutBody);

            var user = await NewRepository(handler).GetUserPictosAsync(7);

            user.PlayedMaps.Should().ContainSingle().Which.MapId.Should().Be(12);
            handler.RequestedFields.Should().Equal(MyHordesApiRepository.UserPictosFields, MyHordesApiRepository.UserPictosFieldsWithoutTownDetail);
        }

        [Fact]
        public async Task GetUserPictos_ReponseComplete_UnSeulAppel()
        {
            var handler = new StubHandler { ResponseBody = "{\"id\":7}" };

            await NewRepository(handler).GetUserPictosAsync(7);

            handler.RequestedFields.Should().Equal(MyHordesApiRepository.UserPictosFields);
        }

        [Fact]
        public async Task GetUserPictos_AttaqueEnCours_NeRefaitPasLAppel()
        {
            var handler = new StubHandler { ResponseBody = "{\"error\":\"nightly_attack\"}" };

            var act = () => NewRepository(handler).GetUserPictosAsync(7);

            await act.Should().ThrowAsync<MyHordesApiException>();
            handler.RequestedFields.Should().ContainSingle();
        }

        [Fact]
        public async Task GetMeIdentity_ReponseHtmlDeMaintenance_LeveUneMyHordesApiExceptionServiceUnavailable()
        {
            var handler = new StubHandler { ResponseBody = "<!DOCTYPE html><html><body>Maintenance Mode</body></html>" };

            var act = () => NewRepository(handler).GetMeIdentityAsync();

            (await act.Should().ThrowAsync<MyHordesApiException>()).Which.StatusCode.Should().Be(HttpStatusCode.ServiceUnavailable);
        }
    }
}
