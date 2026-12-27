#!/usr/bin/env node

import { Command } from 'commander';
import { existsSync, readFileSync } from 'node:fs';
import path, { join } from 'node:path';

const packageJsonPath =
  [join(__dirname, '..', 'package.json'), join(__dirname, '..', '..', 'package.json')]
    .find((candidate) => existsSync(candidate)) ?? join(__dirname, '..', '..', 'package.json');
const packageVersion = JSON.parse(readFileSync(packageJsonPath, 'utf8')).version ?? '0.0.0';

const program = new Command();

program
  .name('architecture-guard')
  .description('SDD-tool-agnostic architecture governance orchestrator for Spec Kit, OpenSpec, and generic Markdown workflows')
  .version(packageVersion);

import { runInstallCommand, runSyncTeamRoles } from '../cli/install';
import { runDetectChangedFiles } from '../cli/detect-changed-files';
import { runValidateSyncConfig } from '../cli/validate-sync-config';
import { runValidateBacklog, runBacklogList, runBacklogShow } from '../cli/validate-backlog';
import { runQueueStatus, runQueueSnapshot, runQueueDiff, runQueueArchive } from '../cli/queue';
import { runValidateSetup } from '../cli/validate-setup';
import { runCreateContextBudgetFixtures } from '../cli/create-context-budget-fixtures';
import { runReviewArtifacts } from '../cli/review-artifacts';
import { runReviewImplementation } from '../cli/review-implementation';
import { runArchive } from '../cli/archive';
import { createRoleWorktree, mergeRoleWorktree, cleanupRoleWorktrees } from '../cli/repositories';
import { runCleanup } from '../cli/cleanup';

program
  .command('init [target]')
  .description('Install governance commands')
  .option('-y, --yes', 'Non-interactive; --agent and --framework are required unless auto-detected')
  .option('--agent <names>', 'Comma-separated agent keys')
  .option('--framework <f>', 'spec-kit | openspec | none | <custom adapter name>')
  .option('--forge <name>', 'auto | github | gitlab | bitbucket | azure-devops | generic | <custom forge> (default: auto)')
  .option('--commands <list>', 'Comma-separated command names, indices, or aliases (all, review, pr)')
  .option('--overwrite <mode>', 'replace | skip | keep-both')
  .option('--vendor', 'Copy immutable runtime resources locally (for air-gapped setups)')
  .option('--full', 'Alias for --vendor')
  .option('--codex-agents', 'Install Codex roles, enable agents.enabled in global Codex config, and remove deprecated features.multi_agent (auto-activates team execution unless manual/ask)')
  .option('--agy-agents', 'Install native Antigravity (agy) roles (auto-activates team execution unless configured manual/ask)')
  .option('--opencode-agents', 'Install native OpenCode roles (auto-activates team execution unless configured manual/ask)')
  .option('--claude-agent-teams', 'Enable Claude Code Agent Teams (Beta / Experimental)')
  .option('--claude-teams', 'Alias for --claude-agent-teams')
  .option('--team-activation <mode>', 'auto | ask | manual (default: auto when team roles selected)')
  .option('--team-isolation <mode>', 'auto | worktree | shared (default: auto)')
  .option('--autopilot', 'Enable autopilot approval for workflow runs up to PR creation')
  .option('--no-autopilot', 'Disable autopilot approval for workflow runs (default)')
  .option('--housekeeping-origin', 'Include remote git origin in ag-housekeeping inventory (default: local only)')
  .option('--no-housekeeping-origin', 'Keep ag-housekeeping local-only and never touch git origin (default)')
  .option('--critique <level>', 'standard | high: how critically each phase reviews the work it receives (default: standard)')
  .option('--design-enhanced', 'Enable enhanced Design Guard for rendered UI work')
  .option('--no-design-enhanced', 'Disable enhanced Design Guard (Standard mode)')
  .option('--design-profile <profile>', 'Design Guard profile identifier (advisory; supports known or safe custom identifiers)')
  .option('--ui-template <name>', 'Scaffold frontend layout.md from a ui-template (e.g., ant)')
  .action(async (target, options) => {
    try {
      if (options.claudeTeams) {
        options.claudeAgentTeams = true;
      }
      options.rawArgs = process.argv.slice(2);
      await runInstallCommand(target, options);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Error: " + message);
      process.exitCode = 1;
    }
  });

program
  .command('detect-changed-files')
  .description('Detect files changed since the merge-base with the default branch, plus staged, unstaged, and untracked files')
  .option('--json', 'Output results in JSON format')
  .option('--base <ref>', 'Compare against this ref instead of the default branch')
  .option('--security-sensitive', 'List only changed files matching security_sensitive_paths in .architecture-guard/config.yml')
  .option('--repo <name>', 'Limit to one repository listed under repositories in .architecture-guard/config.yml')
  .action(runDetectChangedFiles);

program
  .command('validate-sync-config [path]')
  .description('Strictly validate the external sync configuration (default: .architecture-guard/sync.yml)')
  .action(runValidateSyncConfig);

program
  .command('validate-backlog [path]')
  .description('Strictly validate the local backlog for ag-governed-backlog (default: .architecture-guard/backlog.yml)')
  .action(runValidateBacklog);

const backlog = program
  .command('backlog')
  .description('Read the local backlog in slices instead of loading the whole file');

backlog
  .command('list')
  .description('Validate the backlog and print one compact row per item (no description or acceptance), with a content hash')
  .option('--path <path>', 'Backlog file (default: .architecture-guard/backlog.yml)')
  .action(runBacklogList);

backlog
  .command('show <ids...>')
  .description('Print the full items with these ids')
  .option('--path <path>', 'Backlog file (default: .architecture-guard/backlog.yml)')
  .action(runBacklogShow);

const queue = program
  .command('queue')
  .description('Read ag-governed-backlog run state (.architecture-guard/queue.yml in the main checkout)');

queue
  .command('status')
  .description('Summarize the queue: active groups with state, lane, reason, branch, and item ids; finished and archived counts')
  .action(() => runQueueStatus());

queue
  .command('snapshot')
  .description('Print lean item snapshots (id, type, priority, size, depends_on, hash) for normalized items read as JSON')
  .option('--items <file>', 'JSON array of normalized items (default: stdin)')
  .action((options) => runQueueSnapshot(options));

queue
  .command('diff')
  .description('Compare normalized items read as JSON with the queue snapshots: new, changed (with fields), removed, archived')
  .option('--items <file>', 'JSON array of normalized items (default: stdin)')
  .action((options) => runQueueDiff(options));

queue
  .command('archive')
  .description('Move done and skipped groups, and the named published groups whose work has merged, to queue/archive/<yyyy-mm>.yml')
  .option('--group <ids...>', 'Published groups whose pull requests have merged')
  .option('--dry-run', 'Report what would move without writing')
  .action((options) => runQueueArchive(options));

program
  .command('validate-setup [target]')
  .description('Check the selected adapter, resolvable resources, constitutions, and governance config (exits non-zero on errors)')
  .option('--test-targets <entries>', 'Validate candidate name=URL entries without writing configuration')
  .action((target, options) => runValidateSetup(target, options));

program
  .command('sync-team-roles [target]')
  .description('Regenerate owned host role files (default: Claude)')
  .option('--agent <name>', 'Role target: claude | codex | antigravity | opencode (default: claude)')
  .action((target, options) => { runSyncTeamRoles(target, options); });

program
  .command('worktree <action> [role]')
  .description('Manage per-role Git worktrees for parallel agent execution (create, merge, cleanup)')
  .option('--target <dir>', 'Target repository root (default: current directory)', '.')
  .option('--base <branch>', 'Base branch to branch from for create')
  .option('--force', 'Force cleanup or recreation even if dirty/unmerged', false)
  .option('--json', 'Output machine-readable JSON result', false)
  .action((action, role, options) => {
    const root = path.resolve(options.target || '.');
    try {
      if (action === 'create') {
        if (!role) {
          throw new Error('Role name is required for worktree create');
        }
        const result = createRoleWorktree(root, role, options.base, options.force);
        if (options.json) {
          process.stdout.write(JSON.stringify({ status: 'success', action, ...result }) + '\n');
        } else {
          console.log(`Created role worktree for ${role} at ${result.worktreePath} (branch: ${result.branchName})`);
        }
      } else if (action === 'merge') {
        if (!role) {
          throw new Error('Role name is required for worktree merge');
        }
        const result = mergeRoleWorktree(root, role);
        if (options.json) {
          process.stdout.write(JSON.stringify(result) + '\n');
        } else {
          console.log(result.message);
        }
        if (!result.success) process.exitCode = 1;
      } else if (action === 'cleanup') {
        const removed = cleanupRoleWorktrees(root, options.force);
        if (options.json) {
          process.stdout.write(JSON.stringify({ status: 'success', action, removed }) + '\n');
        } else {
          console.log(`Cleaned up ${removed.length} role worktree(s).`);
        }
      } else {
        throw new Error(`Unknown worktree action: "${action}". Valid actions: create, merge, cleanup.`);
      }
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      if (options.json) {
        process.stdout.write(JSON.stringify({ status: 'error', message: msg }) + '\n');
      } else {
        console.error(`Error: ${msg}`);
      }
      process.exitCode = 1;
    }
  });

program
  .command('create-fixtures <target>')
  .description('Generate context-budget benchmark fixtures into an empty directory')
  .action(runCreateContextBudgetFixtures);

program
  .command('review-artifacts')
  .description('Evaluate specification and planning artifacts against architecture constraints')
  .action(runReviewArtifacts);

program
  .command('review-implementation')
  .description('Evaluate implementation code against the planned architecture and constraints')
  .action(runReviewImplementation);

program
  .command('archive <changeName>')
  .description('Finalize or archive a completed SDD feature')
  .option('--json', 'Output a machine-readable result')
  .option('--framework <framework>', 'Override the selected adapter: spec-kit | openspec | generic')
  .action(async (changeName, options) => {
    try {
      await runArchive(changeName, options);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error("Error: " + message);
      process.exitCode = 1;
    }
  });

program
  .command('cleanup [target]')
  .description('Safely clean verified merged work or fast-forward a direct base checkout')
  .option('--worktree <path>', 'Registered worktree to remove instead of direct-checkout mode')
  .option('--inventory', 'Inventory all registered Git worktrees and classify cleanup eligibility')
  .option('--base <branch>', 'Base branch to verify or fast-forward')
  .option('--remote <name>', 'Remote to fetch in direct-checkout mode', 'origin')
  .option('--feature-ref <ref>', 'Feature ref used for merged-ref verification in direct-checkout mode')
  .option('--merged-ref <ref>', 'Ref containing the merged feature')
  .option('--confirm-merged', 'Explicitly confirm that the work has merged')
  .option('--archive-group <ids...>', 'Queue groups to archive after successful cleanup')
  .option('--dry-run', 'Report planned actions without changing Git or queue state')
  .option('--json', 'Output a machine-readable result')
  .action((target, options) => {
    runCleanup({ ...options, target });
  });

import { runHygiene } from '../cli/hygiene';
import { runResolveCommand } from '../cli/resolve';

program
  .command('hygiene')
  .description('Run the deterministic repository hygiene checks')
  .option('--json', 'Output a machine-readable report')
  .option('--target <dir>', 'Target workspace directory (default: current working directory)')
  .option('--rules <ids>', 'Comma-separated rule identifiers to run')
  .option('--files <paths>', 'Comma-separated file paths relative to the target; report findings only for these files (for example, a pull request\'s changed files)')
  .option('--policy-root <dir>', 'Take the policy and local rules from this directory\'s .architecture-guard/ instead of the target\'s (for reviewing a checkout you do not trust)')
  .action(async (options) => {
    await runHygiene(options);
  });

program
  .command('resolve <category> [name]')
  .description('Resolve Architecture Guard engine assets or local overrides')
  .option('--list', 'List bundled resources and local workspace overrides in the category')
  .option('--path', 'Print the resolved file path instead of file content')
  .option('--json', 'Output structured JSON metadata')
  .option('--target <dir>', 'Target workspace directory (default: current working directory)')
  .action(async (category, name, options) => {
    await runResolveCommand(category, name, options);
  });

import { runSelfUpdate } from '../cli/self-update';
import {
  runPrThreads,
  runPrReply,
  runPrResolve,
  runPrComment,
} from '../cli/pr';

const prCommand = program
  .command('pr')
  .description('Pull request review thread and comment operations (GitHub via gh)');

prCommand
  .command('threads <pr>')
  .description('Fetch and display review threads for a pull request')
  .option('--unresolved', 'Return only unresolved review threads')
  .option('--json', 'Output machine-readable JSON array of review threads')
  .option('--repo <owner/repo>', 'Explicit repository in owner/repo format')
  .action((pr, options) => {
    try {
      runPrThreads(pr, options);
    } catch (err: any) {
      console.error(`Error: ${err.message || String(err)}`);
      process.exitCode = 1;
    }
  });

prCommand
  .command('reply')
  .description('Post a reply to a pull request review thread')
  .requiredOption('--thread <id>', 'GraphQL Thread ID (PRRT_...)')
  .option('--body <text>', 'Reply body text')
  .option('--file <path>', 'Path to file containing reply body')
  .option('--json', 'Output machine-readable JSON result')
  .action((options) => {
    try {
      runPrReply(options);
    } catch (err: any) {
      console.error(`Error: ${err.message || String(err)}`);
      process.exitCode = 1;
    }
  });

prCommand
  .command('resolve')
  .description('Resolve or unresolve a pull request review thread')
  .requiredOption('--thread <id>', 'GraphQL Thread ID (PRRT_...)')
  .option('--unresolve', 'Unresolve the thread instead of resolving it')
  .option('--json', 'Output machine-readable JSON result')
  .action((options) => {
    try {
      runPrResolve(options);
    } catch (err: any) {
      console.error(`Error: ${err.message || String(err)}`);
      process.exitCode = 1;
    }
  });

prCommand
  .command('comment <pr>')
  .description('Post a top-level comment to a pull request')
  .option('--body <text>', 'Comment body text')
  .option('--file <path>', 'Path to file containing comment body')
  .option('--repo <owner/repo>', 'Explicit repository in owner/repo format')
  .option('--json', 'Output machine-readable JSON result')
  .action((pr, options) => {
    try {
      runPrComment(pr, options);
    } catch (err: any) {
      console.error(`Error: ${err.message || String(err)}`);
      process.exitCode = 1;
    }
  });

program
  .command('update')
  .alias('self-update')
  .description('Update the globally installed architecture-guard CLI to the latest version')
  .action(runSelfUpdate);

program.parse(process.argv);
