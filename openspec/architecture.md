# Architecture Constitution

## 1. System Layers & Boundaries

1. **CLI Entrypoint (`src/bin/cli.ts`)**:
   - Thin command routing and option parsing via Commander.
   - Delegates all business logic and file/system execution to `src/cli/*`.
   - Never contains inline business logic or complex file manipulation.

2. **CLI Command Modules (`src/cli/*`)**:
   - Encapsulates discrete command workflows (`install.ts`, `archive.ts`, `detect-changed-files.ts`, etc.).
   - Standard library first: Use `node:fs/promises`, `node:path`, `node:child_process`.
   - Boundary validation: Use Zod for schema parsing and external state validation.

3. **SDD Adapter Layer (`adapters/*`)**:
   - Provides path and command mappings for SDD frameworks (OpenSpec, SpecKit, Generic).
   - Keeps governance prompts technology-agnostic.

4. **Governance Orchestration (`orchestration/*`, `.agent/skills/*`)**:
   - Pure declarative Markdown prompt templates.
   - All paths and tool invocations must use resolved `{adapter_path:*}` and `{adapter_command:*}` tokens.

5. **Dual-Repository Boundary (`root` vs `src/`)**:
   - **Root Repository (Spec Target)**: Manages `openspec/`, constitutions, adapter definitions, and governance tooling.
   - **Codebase Repository (`src/` Target)**: Manages implementation source, unit tests, and runtime build configuration targeting its own cloud remote.
   - Path resolution within CLI tooling must strictly identify whether an operation targets spec artifacts (root) or implementation code (`src/`).

## 2. P0 Blocking Violations
- Direct execution of business logic inside `src/bin/cli.ts`.
- Introducing unapproved external heavy dependencies where Node built-ins suffice.
- Hardcoding tool-specific paths in generic orchestration prompts instead of using adapter tokens.
- Cross-repository leakage: Storing implementation files outside `src/` or storing spec/governance files inside `src/`.
- Unhandled async rejections or unvalidated external state.
