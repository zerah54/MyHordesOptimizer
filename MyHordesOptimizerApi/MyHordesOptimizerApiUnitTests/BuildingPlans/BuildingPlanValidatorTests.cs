using FluentAssertions;
using MyHordesOptimizerApi.Dtos.MyHordesOptimizer.BuildingPlans;
using MyHordesOptimizerApi.Exceptions;
using MyHordesOptimizerApi.Services.Impl.BuildingPlans;
using System.Collections.Generic;
using System.Linq;
using Xunit;

namespace MyHordesOptimizerApiUnitTests.BuildingPlans
{
    public class BuildingPlanValidatorTests
    {
        private static readonly HomeLimits Limits = new(8, new Dictionary<string, int> { ["kitchenLevel"] = 4, ["laboLevel"] = 4, ["hasLock"] = 1 });

        private static string Serialize(BuildingPlanContentDto? content) => BuildingPlanValidator.SerializeContent(content, Limits);

        private static BuildingPlanContentDto PersonalTask(string kind, string? reference, int? level)
            => new() { Citizens = { new PlanCitizenDto { Tasks = { new PlanTaskDto { Kind = kind, Ref = reference, Level = level } } } } };

        private static BuildingPlanContentDto FrozenTask(string kind, string? reference, int level, int pa = 0)
            => new()
            {
                Programs = { Regular = { new PlanStepDto { Kind = "task", Task = new PlanTaskDto { Id = "t1", Kind = kind, Ref = reference }, Frozen = new() { ["5"] = new PlanFrozenTargetDto { Level = level, Pa = pa } } } } }
            };

        [Theory]
        [InlineData("home", null, 1, true)]
        [InlineData("home", null, 8, true)]
        [InlineData("home", null, 9, false)]
        [InlineData("home", null, 0, false)]
        [InlineData("home", null, null, true)]
        [InlineData("homeUpgrade", "kitchenLevel", 4, true)]
        [InlineData("homeUpgrade", "kitchenLevel", 5, false)]
        [InlineData("homeUpgrade", "hasLock", 2, false)]
        [InlineData("homeUpgrade", "unknownLevel", 4, true)]
        [InlineData("homeUpgrade", "unknownLevel", 5, false)]
        public void SerializeContent_BoundsPersonalHomeTasks(string kind, string? reference, int? level, bool accepted)
        {
            var act = () => Serialize(PersonalTask(kind, reference, level));
            if (accepted) { act.Should().NotThrow(); } else { act.Should().Throw<MhoTechnicalException>(); }
        }

        [Theory]
        [InlineData("home", null, 0, true)]
        [InlineData("home", null, 8, true)]
        [InlineData("home", null, 9, false)]
        [InlineData("homeUpgrade", "kitchenLevel", 0, true)]
        [InlineData("homeUpgrade", "kitchenLevel", 4, true)]
        [InlineData("homeUpgrade", "kitchenLevel", 5, false)]
        [InlineData("homeUpgrade", "unknownLevel", 4, true)]
        [InlineData("homeUpgrade", "unknownLevel", 5, false)]
        public void SerializeContent_BoundsFrozenLevels(string kind, string? reference, int level, bool accepted)
        {
            var act = () => Serialize(FrozenTask(kind, reference, level));
            if (accepted) { act.Should().NotThrow(); } else { act.Should().Throw<MhoTechnicalException>(); }
        }

        [Fact]
        public void SerializeContent_AcceptsAnOpenLevelOnAGlobalHomeTask()
        {
            var content = new BuildingPlanContentDto { Programs = { Regular = { new PlanStepDto { Kind = "task", Task = new PlanTaskDto { Id = "t1", Kind = "home" } } } } };
            var act = () => Serialize(content);
            act.Should().NotThrow();
        }

        [Fact]
        public void FromReferential_DerivesTheBoundsFromTheGameFiles()
        {
            var levels = Enumerable.Range(0, 9).Select(_ => new MyHordesOptimizerApi.Data.Citizens.HomeLevelCodeModel()).ToList();
            var upgrades = new[] { new MyHordesOptimizerApi.Data.Citizens.HomeUpgradeCodeModel { Name = "kitchen", Levels = { ["1"] = new(), ["10"] = new(), ["2"] = new() } } };
            var limits = HomeLimits.FromReferential(levels, upgrades);
            limits.MaxHomeLevel.Should().Be(8);
            limits.MaxUpgradeLevels.Should().BeEquivalentTo(new Dictionary<string, int> { ["kitchenLevel"] = 10 });
        }
        [Theory]
        [InlineData("  Plan A  ", "Plan A")]
        [InlineData("Plan B 🧟", "Plan B 🧟")]
        public void NormalizeName_TrimsAndAcceptsEmoji(string input, string expected)
        {
            BuildingPlanValidator.NormalizeName(input).Should().Be(expected);
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public void NormalizeName_RejectsEmpty(string? input)
        {
            var act = () => BuildingPlanValidator.NormalizeName(input);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void NormalizeName_RejectsMoreThan64Characters()
        {
            var act = () => BuildingPlanValidator.NormalizeName(new string('a', 65));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsAnEmptyContent()
        {
            Serialize(new BuildingPlanContentDto()).Should().Contain("\"BasePa\":19");
        }

        public static IEnumerable<object[]> InvalidSimpleBudgetContents()
        {
            yield return new object[] { new BuildingPlanContentDto { BudgetMode = "autre" } };
            yield return new object[] { new BuildingPlanContentDto { BasePaTier = "b8" } };
            yield return new object[] { new BuildingPlanContentDto { ExpeditionRab = -1 } };
            yield return new object[] { new BuildingPlanContentDto { ExpeditionRab = 100001 } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Pools = { { "autre", new ValidatedPoolDto() } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "instruction" } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "build", Pool = "autre" } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "build", Invested = -1 } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "build", Invested = 100001 } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "repair", Life = -1 } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "repair", Life = 100001 } } } } };
            yield return new object[] { new BuildingPlanContentDto { ValidatedBudget = new ValidatedBudgetDto { Steps = Enumerable.Range(0, 501).Select(i => new ValidatedStepDto { BuildingId = i, Kind = "build" }).ToList() } } };
        }

        [Theory]
        [MemberData(nameof(InvalidSimpleBudgetContents))]
        public void SerializeContent_RejectsInvalidSimpleBudgetFields(BuildingPlanContentDto content)
        {
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsValidSimpleBudgetFields()
        {
            var content = new BuildingPlanContentDto
            {
                BudgetMode = "simple",
                BasePaTier = "b6",
                ExpeditionRab = 100000,
                ValidatedBudget = new ValidatedBudgetDto
                {
                    ValidatedAt = "2026-11-13T10:00:00Z",
                    Pools = { { "banned", new ValidatedPoolDto { Budget = 1, Cost = 1 } }, { "regular", new ValidatedPoolDto() } },
                    Steps = { new ValidatedStepDto { BuildingId = 1, Kind = "repair", Pool = "banned", PaCost = 5, Invested = 100000, Life = 100000 } }
                }
            };
            var act = () => Serialize(content);
            act.Should().NotThrow();
        }

        [Fact]
        public void SerializeContent_RejectsNull()
        {
            var act = () => Serialize(null);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsNegativePaInSteps()
        {
            var content = new BuildingPlanContentDto { Programs = { Regular = { new PlanStepDto { BuildingId = 1, Kind = "build", TargetRemaining = -1 } } } };
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsUnknownStepKind()
        {
            var content = new BuildingPlanContentDto { Programs = { Banned = { new PlanStepDto { BuildingId = 1, Kind = "destroy" } } } };
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsUnknownPool()
        {
            var content = new BuildingPlanContentDto { TownLines = { new PlanTownLineDto { Label = "x", Pool = "everyone", Pa = 1 } } };
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsTownLineSource()
        {
            var content = new BuildingPlanContentDto { TownLines = { new PlanTownLineDto { Label = "Dés", Pool = "regular", Pa = 0, Source = "dice", Manual = false } } };
            Serialize(content).Should().Contain("\"Source\":\"dice\"");
        }

        [Fact]
        public void SerializeContent_RejectsUnknownTownLineSource()
        {
            var content = new BuildingPlanContentDto { TownLines = { new PlanTownLineDto { Label = "x", Pool = "regular", Pa = 0, Source = "piano" } } };
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsTownLineWithoutSource()
        {
            var content = new BuildingPlanContentDto { TownLines = { new PlanTownLineDto { Label = "x", Pool = "regular", Pa = 3, Source = null } } };
            var act = () => Serialize(content);
            act.Should().NotThrow();
        }

        [Fact]
        public void SerializeContent_AcceptsNegativeTownLines()
        {
            var content = new BuildingPlanContentDto { TownLines = { new PlanTownLineDto { Label = "Portes", Pool = "regular", Pa = -2 } } };
            Serialize(content).Should().Contain("-2");
        }

        [Fact]
        public void SerializeContent_RejectsTooManyRows()
        {
            var content = new BuildingPlanContentDto();
            content.Programs.Regular.AddRange(Enumerable.Range(0, 501).Select(i => new PlanStepDto { BuildingId = i, Kind = "build" }));
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsContentOver256KiB()
        {
            var content = new BuildingPlanContentDto();
            for (var i = 0; i < 500; i++)
            {
                content.DefenseSources.Add(new PlanDefenseSourceDto { Label = new string('é', 64), Pa = 1, Def = 1, Qty = 1 });
            }
            for (var i = 0; i < 500; i++)
            {
                content.TownLines.Add(new PlanTownLineDto { Label = new string('é', 64), Pool = "regular", Pa = 1 });
            }
            for (var i = 0; i < 500; i++)
            {
                content.Citizens.Add(new PlanCitizenDto { UserId = i, Tasks = Enumerable.Range(0, 500).Select(t => new PlanTaskDto { Kind = "free", Label = new string('é', 64), Pa = 1 }).ToList() });
            }
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        private static BuildingPlanContentDto WithRegular(params PlanStepDto[] steps)
        {
            var content = new BuildingPlanContentDto();
            content.Programs.Regular.AddRange(steps);
            return content;
        }

        [Fact]
        public void SerializeContent_AcceptsLegacyStepWithoutMode()
        {
            var json = Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", TargetRemaining = 10 }));
            json.Should().Contain("\"TargetRemaining\":10");
        }

        [Theory]
        [InlineData("build", "finish")]
        [InlineData("build", "leave")]
        [InlineData("repair", "finish")]
        [InlineData("repair", "leave")]
        [InlineData("repair", "survive")]
        public void SerializeContent_AcceptsKnownModes(string kind, string mode)
        {
            Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = kind, Mode = mode }));
        }

        [Fact]
        public void SerializeContent_RejectsUnknownMode()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", Mode = "half" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsSurviveOnBuild()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", Mode = "survive" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsBuildStepWithoutBuilding()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { Kind = "repair", Mode = "finish" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsInstruction()
        {
            var json = Serialize(WithRegular(new PlanStepDto { Kind = "instruction", Text = "Attendre l'expé" }));
            json.Should().Contain("Attendre l'expé");
        }

        [Fact]
        public void SerializeContent_RejectsInstructionWithBuilding()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "instruction", Text = "x" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsInstructionWithMode()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { Kind = "instruction", Text = "x", Mode = "finish" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Theory]
        [InlineData(null)]
        [InlineData("")]
        [InlineData("   ")]
        public void SerializeContent_RejectsBlankInstruction(string? text)
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { Kind = "instruction", Text = text }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsInstructionOver200Characters()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { Kind = "instruction", Text = new string('a', 201) }));
            act.Should().Throw<MhoTechnicalException>();
        }

        private static PlanStepDto GlobalTask(PlanTaskDto? task = null) => new()
        {
            Kind = "task",
            Task = task ?? new PlanTaskDto { Id = "g1", Kind = "action", Ref = "dig_ruin", Pa = 0 },
            Note = "si soif",
            BudgetPa = 120
        };

        [Fact]
        public void SerializeContent_AcceptsGlobalTask()
        {
            var json = Serialize(WithRegular(GlobalTask()));
            json.Should().Contain("si soif");
        }

        [Fact]
        public void SerializeContent_AcceptsGlobalHomeUpgradeWithOpenLevelAndCount()
        {
            Serialize(WithRegular(GlobalTask(new PlanTaskDto { Id = "g2", Kind = "homeUpgrade", Ref = "laboLevel", Level = null, Count = null, Pa = 0 })));
        }

        [Fact]
        public void SerializeContent_AcceptsGlobalRepairTask()
        {
            var json = Serialize(WithRegular(
                GlobalTask(new PlanTaskDto { Id = "r1", Kind = "repair", Count = 12, Kit = "green", Saw = false, Pa = 0 }),
                GlobalTask(new PlanTaskDto { Id = "r2", Kind = "repair", Count = 0, Pa = 0 })));
            json.Should().Contain("\"Kit\":\"green\"");
        }

        public static IEnumerable<object[]> InvalidRepairTasks()
        {
            yield return new object[] { WithRegular(GlobalTask(new PlanTaskDto { Id = "r", Kind = "repair", Kit = "blue", Pa = 0 })) };
            yield return new object[] { WithRegular(GlobalTask(new PlanTaskDto { Id = "r", Kind = "repair", Count = -1, Pa = 0 })) };
            yield return new object[] { WithRegular(GlobalTask(new PlanTaskDto { Id = "r", Kind = "repair", Count = 1001, Pa = 0 })) };
            yield return new object[] { WithRegular(GlobalTask(new PlanTaskDto { Id = "r", Kind = "free", Label = "x", Kit = "red", Pa = 0 })) };
            yield return new object[] { WithRegular(GlobalTask(new PlanTaskDto { Id = "r", Kind = "free", Label = "x", Saw = true, Pa = 0 })) };
            yield return new object[] { WithRegular(FrozenHomeTask(new() { { "12", new PlanFrozenTargetDto { Level = 0, Pa = 1 } } }, "repair")) };
            yield return new object[] { WithTasks(new PlanTaskDto { Id = "r", Kind = "repair", Count = 2, Pa = 1 }) };
        }

        [Theory]
        [MemberData(nameof(InvalidRepairTasks))]
        public void SerializeContent_RejectsInvalidRepairTask(BuildingPlanContentDto content)
        {
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        private static PlanStepDto FrozenHomeTask(Dictionary<string, PlanFrozenTargetDto> frozen, string kind = "home", string? reference = null) => new()
        {
            Kind = "task",
            Task = new PlanTaskDto { Id = "g3", Kind = kind, Ref = reference, Pa = 0 },
            Frozen = frozen
        };

        [Fact]
        public void SerializeContent_AcceptsFrozenTargetsOnGlobalTask()
        {
            var json = Serialize(WithRegular(
                FrozenHomeTask(new() { { "12", new PlanFrozenTargetDto { Level = 3, Pa = 7 } }, { "40", new PlanFrozenTargetDto { Level = 0, Pa = 0 } } }),
                FrozenHomeTask(new() { { "12", new PlanFrozenTargetDto { Level = 4, Pa = 1000 } } }, "homeUpgrade", "laboLevel")));
            json.Should().Contain("Frozen");
        }

        public static IEnumerable<object[]> InvalidFrozenTargets()
        {
            yield return new object[] { FrozenHomeTask(new() { { "abc", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "0", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "-3", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { " 5", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "+5", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = -1, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 9, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 5, Pa = 1 } } }, "homeUpgrade", "laboLevel") };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 1, Pa = -1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 1, Pa = 1001 } } }) };
            yield return new object[] { FrozenHomeTask(Enumerable.Range(1, 101).ToDictionary(i => i.ToString(), _ => new PlanFrozenTargetDto { Level = 1, Pa = 1 })) };
            yield return new object[] { new PlanStepDto { BuildingId = 1, Kind = "build", Frozen = new() { { "5", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } } } };
            yield return new object[] { new PlanStepDto { Kind = "instruction", Text = "x", Frozen = new() } };
        }

        [Theory]
        [MemberData(nameof(InvalidFrozenTargets))]
        public void SerializeContent_RejectsInvalidFrozenTargets(PlanStepDto step)
        {
            var act = () => Serialize(WithRegular(step));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsFrozenActionAndOmittedTargets()
        {
            Serialize(WithRegular(
                FrozenHomeTask(new() { { "12", new PlanFrozenTargetDto { Count = 5, Pa = 5 } }, { "13", new PlanFrozenTargetDto { Pa = 0, Omitted = true } } }, "action", "home_scavenge"),
                FrozenHomeTask(new() { { "12", new PlanFrozenTargetDto { Pa = 0, Omitted = true } } }, "homeUpgrade", "laboLevel")));
        }

        public static IEnumerable<object[]> InvalidFrozenTargetShapes()
        {
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Count = 6, Pa = 6 } } }, "action", "home_scavenge") };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Count = 0, Pa = 0 } } }, "action", "home_scavenge") };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 1, Pa = 1 } } }, "action", "home_scavenge") };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Level = 1, Count = 2, Pa = 1 } } }) };
            yield return new object[] { FrozenHomeTask(new() { { "5", new PlanFrozenTargetDto { Pa = 2 } } }, "free") };
        }

        [Theory]
        [MemberData(nameof(InvalidFrozenTargetShapes))]
        public void SerializeContent_RejectsInvalidFrozenTargetShapes(PlanStepDto step)
        {
            var act = () => Serialize(WithRegular(step));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsHundredFrozenTargets()
        {
            Serialize(WithRegular(FrozenHomeTask(Enumerable.Range(1, 100).ToDictionary(i => i.ToString(), _ => new PlanFrozenTargetDto { Level = 1, Pa = 1 }))));
        }

        public static IEnumerable<object[]> InvalidGlobalTasks()
        {
            var valid = new PlanTaskDto { Id = "g1", Kind = "free", Label = "x", Pa = 1 };
            yield return new object[] { new PlanStepDto { Kind = "task" } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, BuildingId = 1 } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, Text = "x" } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, Mode = "finish" } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = new PlanTaskDto { Id = null, Kind = "free" } } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = new PlanTaskDto { Id = "g1", Kind = "action", Ref = null } } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = new PlanTaskDto { Id = "g1", Kind = "bogus" } } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, Note = new string('a', 201) } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, BudgetPa = -1 } };
            yield return new object[] { new PlanStepDto { Kind = "task", Task = valid, BudgetPa = 1001 } };
            yield return new object[] { new PlanStepDto { BuildingId = 1, Kind = "build", Task = valid } };
            yield return new object[] { new PlanStepDto { BuildingId = 1, Kind = "repair", BudgetPa = 5 } };
            yield return new object[] { new PlanStepDto { Kind = "instruction", Text = "x", Task = valid } };
            yield return new object[] { new PlanStepDto { Kind = "instruction", Text = "x", BudgetPa = 5 } };
        }

        [Theory]
        [MemberData(nameof(InvalidGlobalTasks))]
        public void SerializeContent_RejectsInvalidGlobalTaskSteps(PlanStepDto step)
        {
            var act = () => Serialize(WithRegular(step));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsNoteOfExactly200Characters()
        {
            Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", Note = new string('é', 200) }));
        }

        [Fact]
        public void SerializeContent_RejectsNoteOver200Characters()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", Note = new string('é', 201) }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsNoteOnInstruction()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { Kind = "instruction", Text = "x", Note = "y" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsTextOnBuildingStep()
        {
            var act = () => Serialize(WithRegular(new PlanStepDto { BuildingId = 1, Kind = "build", Text = "x" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsInstructionsOf2000Characters()
        {
            Serialize(new BuildingPlanContentDto { Instructions = new string('a', 2000) });
        }

        [Fact]
        public void SerializeContent_RejectsInstructionsOver2000Characters()
        {
            var act = () => Serialize(new BuildingPlanContentDto { Instructions = new string('a', 2001) });
            act.Should().Throw<MhoTechnicalException>();
        }

        [Theory]
        [InlineData(0)]
        [InlineData(2)]
        public void SerializeContent_AcceptsPlanTierInRange(int tier)
        {
            Serialize(new BuildingPlanContentDto { PlanTiers = new Dictionary<int, int> { { 5, tier } } });
        }

        [Theory]
        [InlineData(-1)]
        [InlineData(3)]
        public void SerializeContent_RejectsPlanTierOutOfRange(int tier)
        {
            var act = () => Serialize(new BuildingPlanContentDto { PlanTiers = new Dictionary<int, int> { { 5, tier } } });
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsTooManyPlanTiers()
        {
            var content = new BuildingPlanContentDto { PlanTiers = Enumerable.Range(0, 501).ToDictionary(i => i, _ => 1) };
            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void ValidateItemValues_RejectsNegativeValues()
        {
            var act = () => BuildingPlanValidator.ValidateItemValues(new Dictionary<int, int> { { 5, -1 } });
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void ValidateItemValues_AcceptsZeroAndEmpty()
        {
            BuildingPlanValidator.ValidateItemValues(new Dictionary<int, int> { { 5, 0 } });
            BuildingPlanValidator.ValidateItemValues(new Dictionary<int, int>());
        }

        private static BuildingPlanContentDto WithTasks(params PlanTaskDto[] tasks)
        {
            var content = new BuildingPlanContentDto();
            content.Citizens.Add(new PlanCitizenDto { UserId = 1, Tasks = tasks.ToList() });
            return content;
        }

        [Fact]
        public void SerializeContent_AcceptsActionTask()
        {
            Serialize(WithTasks(new PlanTaskDto { Id = "a1", Kind = "action", Ref = "home_crows", Pa = 1 }));
        }

        [Fact]
        public void SerializeContent_AcceptsPlannedLosses()
        {
            var content = new BuildingPlanContentDto();
            content.Losses.Add(new PlanLossDto { BuildingId = 3, Kind = "destroyed" });
            content.Losses.Add(new PlanLossDto { BuildingId = 3, Kind = "bonus" });

            Serialize(content);
        }

        [Theory]
        [InlineData("burnt", 4)]
        [InlineData("destroyed", 3)]
        public void SerializeContent_RejectsUnknownOrDuplicateLoss(string kind, int buildingId)
        {
            var content = new BuildingPlanContentDto();
            content.Losses.Add(new PlanLossDto { BuildingId = 3, Kind = "destroyed" });
            content.Losses.Add(new PlanLossDto { BuildingId = buildingId, Kind = kind });

            var act = () => Serialize(content);
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsActionTaskWithSeveralUses()
        {
            Serialize(WithTasks(new PlanTaskDto { Id = "a1", Kind = "action", Ref = "trash", Count = 5, Pa = 5 }));
        }

        [Theory]
        [InlineData("action", 0)]
        [InlineData("action", 6)]
        [InlineData("free", 2)]
        public void SerializeContent_RejectsInvalidUses(string kind, int count)
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Kind = kind, Ref = "home_scavenge", Label = "x", Count = count }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Theory]
        [InlineData("../../DataImport/all")]
        [InlineData("home crows")]
        [InlineData("Home_Crows")]
        public void SerializeContent_RejectsActionRefThatIsNotAnActionKey(string reference)
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Kind = "action", Ref = reference }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Theory]
        [InlineData(null)]
        [InlineData(" ")]
        public void SerializeContent_RejectsActionTaskWithoutRef(string? reference)
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Kind = "action", Ref = reference }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Theory]
        [InlineData(null)]
        [InlineData(0)]
        [InlineData(21)]
        public void SerializeContent_RejectsStructuredHomeUpgradeWithoutValidLevel(int? level)
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Kind = "homeUpgrade", Ref = "kitchenLevel", Level = level }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsLegacyHomeUpgradeWithLabelOnly()
        {
            Serialize(WithTasks(new PlanTaskDto { Kind = "homeUpgrade", Label = "Cuisine" }));
        }

        [Fact]
        public void SerializeContent_AcceptsTaskWithoutId()
        {
            Serialize(WithTasks(new PlanTaskDto { Kind = "free", Label = "x" }));
        }

        [Theory]
        [InlineData("")]
        [InlineData("a b")]
        [InlineData("é")]
        [InlineData("abcdefghijklmnopqrstuvwxy")]
        public void SerializeContent_RejectsInvalidTaskId(string id)
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Id = id, Kind = "free" }));
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_AcceptsBasePlans()
        {
            var act = () => Serialize(new BuildingPlanContentDto { BasePlans = new() { ["10"] = 5, ["11"] = null } });
            act.Should().NotThrow();
        }

        [Theory]
        [InlineData("0", 5)]
        [InlineData("-1", 5)]
        [InlineData("a", 5)]
        [InlineData("1.5", 5)]
        [InlineData(" 3", 5)]
        [InlineData("3", 0)]
        [InlineData("3", -2)]
        public void SerializeContent_RejectsInvalidBasePlan(string day, int id)
        {
            var act = () => Serialize(new BuildingPlanContentDto { BasePlans = new() { [day] = id } });
            act.Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsMoreThan60BasePlans()
        {
            var sixty = Enumerable.Range(1, 60).ToDictionary(day => day.ToString(), _ => (int?)null);
            ((Action)(() => Serialize(new BuildingPlanContentDto { BasePlans = sixty }))).Should().NotThrow();
            var more = Enumerable.Range(1, 61).ToDictionary(day => day.ToString(), _ => (int?)null);
            ((Action)(() => Serialize(new BuildingPlanContentDto { BasePlans = more }))).Should().Throw<MhoTechnicalException>();
        }

        [Fact]
        public void SerializeContent_RejectsDuplicateTaskIdForACitizen()
        {
            var act = () => Serialize(WithTasks(new PlanTaskDto { Id = "x_1", Kind = "free" }, new PlanTaskDto { Id = "x_1", Kind = "free" }));
            act.Should().Throw<MhoTechnicalException>();
        }
    }
}
