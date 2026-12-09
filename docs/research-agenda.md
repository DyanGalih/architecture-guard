# Research and Evaluation Agenda

Architecture Guard is an open-source, harness-agnostic Spec-Driven Development (SDD) orchestration and engineering governance framework. Beyond orchestrating AI-assisted delivery, it provides a structured foundation for investigating how AI coding agents perform across real-world software development lifecycles.

> **Capability & Measurement Disclosure**:
> - Existing benchmark protocols ([context-budget-benchmark.md](context-budget-benchmark.md) and [layer-critique-measurement.md](layer-critique-measurement.md)) currently have **`0` recorded empirical measurements**.
> - This document defines Architecture Guard's research motivation, testable hypotheses, and evaluation principles; it does not claim unmeasured performance or token-reduction outcomes.

## Why Empirical Research Is Needed

AI coding agents are increasingly capable, yet fundamental engineering challenges remain unresolved in practice:

- Understanding large, unfamiliar, and evolving codebases.
- Discovering relevant context without excessive token consumption.
- Maintaining architectural integrity throughout implementation.
- Translating human intent into reliable, verifiable engineering outcomes.
- Executing complex tasks through recoverable, verifiable agent loops.
- Coordinating multiple agents and independent tasks safely.
- Determining which lifecycle activities genuinely require advanced reasoning capabilities.
- Balancing implementation quality, reliability, inference cost, and execution efficiency.
- Reducing dependence on probabilistic model behavior through deterministic tooling and verification.

Synthetic examples and isolated demonstrations cannot adequately characterize these trade-offs. They require systematic empirical investigation across real-world software engineering environments, including public open-source repositories.

## Current Baseline: Implemented vs. Hypothesis

To keep documentation accurate and falsifiable, Architecture Guard distinguishes what is implemented today from what remains unmeasured or exploratory:

| Area | Implemented Today | Unmeasured / Research Hypothesis |
|---|---|---|
| **Context Discovery & Budgeting** | Budgeted SDD retrieval (`budgeted_context_sdd`), Flash-Mem fallback to local governance, and fixture generator (`create-fixtures`) | Empirical token/quality impact across [context-budget-benchmark.md](context-budget-benchmark.md) (`0` recorded runs) |
| **Model Allocation** | `architecture-guard init` prompts separately for each newly selected host profile (`codex`, `antigravity`, `opencode`)—skipping existing profiles—and applies one `model` override across that host's roles (so different hosts can use different models); `agy-agents.yml`, `codex-agents.yml`, and `opencode-agents.yml` also support per-role `model` fields | Interactive stage-aware/task-aware CLI allocation and downstream quality-cost trade-offs |
| **Agent Loops & Critique** | Governed SDLC phases, bounded artifact/implementation review loops, and `critique.level: high` | Empirical defect-catch comparison via [layer-critique-measurement.md](layer-critique-measurement.md) (`0` recorded runs) |
| **Deterministic Governance** | Deterministic CLI tools (`hygiene` with 14 rules + policy, `validate-setup`, schema validation) and `ag-verify`, paired with prompt-driven heuristic implementation review (37 static Sonar-inspired Markdown patterns) | Quantifying how deterministic gates reduce drift and regressions across models |
| **Multi-Agent Execution** | Multi-host role setup (`codex`, `antigravity`, `opencode`) and worktree/native workspace isolation | Throughput, conflict rate, and coordination overhead vs. sequential execution |
| **Cross-Harness Evaluation** | Harness-agnostic SDD adapters ([ADAPTERS.md](../ADAPTERS.md)) and forge adapters ([FORGES.md](../FORGES.md)) | Isolating native harness capabilities from Architecture Guard orchestration overhead |
| **Real-World OSS Evaluation** | Governance workflows and verification gates usable on any repository | Longitudinal benchmark suites and public OSS evaluation reports |

## Research Areas

### 1. Context Discovery and Context Engineering
Investigate how AI agents discover, organize, and consume engineering context, and how discovery quality affects downstream specification, planning, implementation, and verification. Evaluate whether structured, budgeted retrieval reduces redundant exploration, token consumption, architectural misunderstandings, and rework. See [Engineering Intelligence](engineering-intelligence.md) and [Budgeted Context Benchmark](context-budget-benchmark.md).

### 2. Task-Aware and Stage-Aware Model Allocation
Investigate whether different SDLC stages benefit from different model capabilities and reasoning depths. One hypothesis to test is whether allocating stronger reasoning models to discovery and architectural understanding produces higher-quality context that enables cost-efficient models to execute well-defined specification, planning, or implementation tasks reliably—and under what conditions stronger models remain necessary throughout the lifecycle. The objective is empirical characterization, not assuming any single allocation strategy is optimal.

### 3. Effective Agent Loops
Investigate how structured, iterative, recoverable, and verifiable execution loops compare with simpler workflows. Explore the interplay between agent reasoning, deterministic feedback, failure detection, recovery strategies, termination conditions, and verification evidence. See [Layer Critique Measurement](layer-critique-measurement.md).

### 4. Deterministic Engineering Governance
Investigate how deterministic tools (`hygiene`, `validate-setup`, schema validation, `ag-verify`), architectural constraints, and verification gates complement probabilistic AI reasoning—measuring their effect on architectural compliance, implementation consistency, and regression prevention across models and harnesses. See [Engineering Assurance](engineering-assurance.md).

### 5. Parallel and Multi-Agent Execution
Investigate how independent engineering tasks can be distributed across multiple agents with worktree or native workspace isolation while preserving architectural consistency and verification. Measure trade-offs between parallelism, coordination overhead, resource consumption, and throughput.

### 6. Cross-Model and Cross-Harness Evaluation
Distinguish capabilities provided natively by an agent harness from capabilities introduced or enhanced by Architecture Guard. Identify where orchestration provides measurable benefits, where native harness capabilities suffice, and where extra orchestration adds unnecessary overhead—preserving Architecture Guard's harness-agnostic philosophy.

### 7. Real-World Open-Source Engineering Evaluation
Evaluate workflows on representative public open-source repositories spanning diverse languages, architectural patterns, sizes, documentation maturity, test coverage, and maintenance workflows (bug fixes, feature delivery, refactoring, regression prevention, and PR preparation). All evaluation activities should respect repository licenses, contribution guidelines, maintainer expectations, and responsible resource usage.

## Evaluation Principles

Architecture Guard promotes empirical, transparent, and reproducible evaluation:

- **Dimensions**: Task completion/success rate, discovery relevance, specification/implementation correctness, architectural compliance, test/verification outcomes, regression rate, recovery effectiveness, human intervention rate, token consumption, inference cost per successful outcome, execution time/throughput, cross-run consistency, and orchestration overhead.
- **Methodology**: Compare against explicit baselines (native harness execution, Architecture Guard-assisted execution, homogeneous vs. heterogeneous model configurations) with controlled variables, repeated runs, and documented limitations.
- **Neutral Reporting**: Negative findings, null results, and cases where orchestration adds overhead without measurable benefit are valued equally with positive results.

## Reproducibility and Resource Requirements

Evaluating probabilistic AI agents requires repeated executions across repositories, task types, models, reasoning settings, and harnesses—a single run cannot establish reliability or reproducibility. Meaningful empirical evaluation therefore requires:

- Access to models spanning different reasoning and coding capability tiers.
- Sufficient inference capacity for repository-scale context discovery and repeated trials.
- Compute and API budgets for parallel agent execution, failure-recovery cycles, and cross-harness baselines.

The goal is not to maximize inference consumption, but to determine how intelligence and deterministic tooling can be combined for reliable engineering outcomes with disciplined resource efficiency.

## Expected Open-Source Contributions

Architecture Guard remains primarily an engineering governance and SDD orchestration framework, with research informing its evolution through:

- Publicly documented empirical findings, limitations, and negative results.
- Reproducible evaluation methodologies, benchmark scenarios, and measurement tooling.
- Evidence-based improvements to context engineering, model allocation strategies, deterministic verification, and cross-harness integrations.

See [Engineering Intelligence](engineering-intelligence.md), [Engineering Assurance](engineering-assurance.md), and [Governance Model](governance-model.md).
