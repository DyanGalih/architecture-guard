# Security Constitution

## 1. Trust Boundaries & Path Traversal Protections
- All filesystem operations operating on user-specified change names or paths must resolve strictly within the project root (`path.resolve`, `path.relative` bounds checks).
- Never allow path traversal (e.g. `../`) outside the repository boundary.
- Cross-Repository Boundary: Prevent unauthorized directory escapes or accidental cross-repository writes between root spec files and `src/` codebase files.

## 2. Subprocess & Process Spawning Safety
- Subprocesses (`child_process.spawnSync` / `exec`) must use validated arguments and bounded working directories.
- No dynamic shell execution with unescaped user input strings.
- Git operations targeting separate cloud remotes must execute strictly within their respective repository contexts.

## 3. Destructive Command Prevention
- Zero tolerance for destructive database wiping or unconstrained file deletion outside designated change/archive directories.
- Temporary files must be created in designated scratch/temp locations and cleaned up deterministically.
