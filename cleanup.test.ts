import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { parse, stringify } from 'yaml';
import { cleanup } from './cli/cleanup';

function git(cwd: string, ...args: string[]) {
  return execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function repo(prefix = 'ag-cleanup-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  git(root, 'init', '-b', 'main');
  git(root, 'config', 'user.email', 'test@example.com');
  git(root, 'config', 'user.name', 'Test User');
  fs.writeFileSync(path.join(root, 'README.md'), 'initial\n');
  git(root, 'add', 'README.md');
  git(root, 'commit', '-m', 'initial');
  return root;
}

function mergeableWorktree() {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/merged', worktree);
  fs.writeFileSync(path.join(worktree, 'feature.txt'), 'feature\n');
  git(worktree, 'add', 'feature.txt');
  git(worktree, 'commit', '-m', 'feature');
  git(root, 'merge', '--ff-only', 'feat/merged');
  return { root, worktree };
}

function cleanupRoot(root: string) {
  fs.rmSync(root, { recursive: true, force: true });
  fs.rmSync(`${root}-worktree`, { recursive: true, force: true });
}

test('removes a clean registered worktree and merged local branch', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'success');
    assert.equal(fs.existsSync(worktree), false);
    assert.throws(() => git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'));
    assert.match(git(root, 'branch', '--show-current'), /^main$/);
  } finally {
    cleanupRoot(root);
  }
});

test('dry-run leaves a clean merged worktree and branch untouched', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      dryRun: true,
    });

    assert.equal(result.status, 'success');
    assert.equal(result.dryRun, true);
    assert.equal(fs.existsSync(worktree), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses a dirty worktree before removing it', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.writeFileSync(path.join(worktree, 'uncommitted.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(fs.existsSync(path.join(worktree, 'uncommitted.txt')), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an ignored file before removing its worktree', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.writeFileSync(path.join(worktree, '.gitignore'), 'ignored.txt\n');
    git(worktree, 'add', '.gitignore');
    git(worktree, 'commit', '-m', 'ignore generated file');
    fs.writeFileSync(path.join(worktree, 'ignored.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(fs.existsSync(path.join(worktree, 'ignored.txt')), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/merged'), /feat\/merged/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an unverified worktree before mutation', () => {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/unmerged', worktree);
  try {
    fs.writeFileSync(path.join(worktree, 'feature.txt'), 'unmerged\n');
    git(worktree, 'add', 'feature.txt');
    git(worktree, 'commit', '-m', 'unmerged');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /not verified as merged/);
    assert.equal(fs.existsSync(worktree), true);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/unmerged'), /feat\/unmerged/);
  } finally {
    cleanupRoot(root);
  }
});

test('explicit confirmation can remove the worktree but preserves an unmerged branch when normal deletion refuses', () => {
  const root = repo();
  const worktree = `${root}-worktree`;
  git(root, 'worktree', 'add', '-b', 'feat/squashed', worktree);
  try {
    fs.writeFileSync(path.join(worktree, 'feature.txt'), 'squashed\n');
    git(worktree, 'add', 'feature.txt');
    git(worktree, 'commit', '-m', 'squashed source');
    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'partial');
    assert.equal(fs.existsSync(worktree), false);
    assert.match(git(root, 'show-ref', '--verify', 'refs/heads/feat/squashed'), /feat\/squashed/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses an unregistered or unsafe worktree path', () => {
  const root = repo();
  try {
    const result = cleanup({
      target: root,
      worktree: path.join(root, '..', 'not-registered'),
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /registered worktree/);
  } finally {
    cleanupRoot(root);
  }
});

test('refuses to remove a registered worktree holding the named base branch', () => {
  const root = repo();
  const target = `${root}-target`;
  git(root, 'worktree', 'add', '-b', 'feat/cleanup', target);
  try {
    const result = cleanup({
      target,
      worktree: root,
      base: 'main',
      confirmMerged: true,
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /base branch main cannot be removed/);
    assert.equal(fs.existsSync(root), true);
    assert.match(git(target, 'show-ref', '--verify', 'refs/heads/main'), /main/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(target, { recursive: true, force: true });
  }
});

test('direct mode fetches and fast-forwards only the named base branch', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    fs.writeFileSync(path.join(seed, 'remote.txt'), 'remote\n');
    git(seed, 'add', 'remote.txt');
    git(seed, 'commit', '-m', 'remote update');
    git(seed, 'push', 'origin', 'main');
    const before = git(client, 'rev-parse', 'main');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
      remote: 'origin',
    });

    assert.equal(result.status, 'success');
    assert.notEqual(git(client, 'rev-parse', 'main'), before);
    assert.equal(fs.existsSync(path.join(client, 'remote.txt')), true);
    assert.equal(git(client, 'branch', '--show-current'), 'main');
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('direct mode refreshes remote merge evidence before checking ancestry', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    git(seed, 'switch', '-c', 'feat/merged');
    fs.writeFileSync(path.join(seed, 'feature.txt'), 'feature\n');
    git(seed, 'add', 'feature.txt');
    git(seed, 'commit', '-m', 'feature');
    git(seed, 'push', '-u', 'origin', 'feat/merged');
    git(seed, 'switch', 'main');
    git(seed, 'merge', '--ff-only', 'feat/merged');
    git(seed, 'push', 'origin', 'main');
    git(client, 'fetch', 'origin', 'feat/merged');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'origin/feat/merged',
      mergedRef: 'origin/main',
      remote: 'origin',
    });

    assert.equal(result.status, 'success');
    assert.equal(fs.existsSync(path.join(client, 'feature.txt')), true);
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('direct mode refuses dirty and non-base checkouts before fetching', () => {
  const root = repo();
  try {
    fs.writeFileSync(path.join(root, 'dirty.txt'), 'keep\n');
    const result = cleanup({
      target: root,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /uncommitted changes/);
    assert.equal(git(root, 'rev-parse', 'HEAD'), git(root, 'rev-parse', 'main'));
  } finally {
    cleanupRoot(root);
  }
});

test('direct mode refuses a diverged base without changing the local base', () => {
  const remote = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-cleanup-remote-'));
  const seed = repo('ag-cleanup-seed-');
  const client = `${seed}-client`;
  try {
    git(remote, 'init', '--bare', '-b', 'main');
    git(seed, 'remote', 'add', 'origin', remote);
    git(seed, 'push', '-u', 'origin', 'main');
    git(seed, 'clone', remote, client);
    git(client, 'config', 'user.email', 'test@example.com');
    git(client, 'config', 'user.name', 'Test User');
    fs.writeFileSync(path.join(seed, 'remote.txt'), 'remote\n');
    git(seed, 'add', 'remote.txt');
    git(seed, 'commit', '-m', 'remote update');
    git(seed, 'push', 'origin', 'main');
    fs.writeFileSync(path.join(client, 'local.txt'), 'local\n');
    git(client, 'add', 'local.txt');
    git(client, 'commit', '-m', 'local divergence');
    const before = git(client, 'rev-parse', 'HEAD');

    const result = cleanup({
      target: client,
      base: 'main',
      featureRef: 'main',
      mergedRef: 'main',
      remote: 'origin',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /fast-forward|synchronization failed/i);
    assert.equal(git(client, 'rev-parse', 'HEAD'), before);
    assert.equal(git(client, 'branch', '--show-current'), 'main');
  } finally {
    fs.rmSync(remote, { recursive: true, force: true });
    fs.rmSync(seed, { recursive: true, force: true });
    fs.rmSync(client, { recursive: true, force: true });
  }
});

test('invalid refs are rejected before any Git mutation', () => {
  const root = repo();
  try {
    const result = cleanup({
      target: root,
      base: '../main',
      featureRef: 'main',
      mergedRef: 'main',
    });

    assert.equal(result.status, 'error');
    assert.match(result.message, /Invalid base branch/);
  } finally {
    cleanupRoot(root);
  }
});

test('archives an explicitly named merged queue group after Git cleanup', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.mkdirSync(path.join(root, '.architecture-guard', 'queue'), { recursive: true });
    fs.writeFileSync(path.join(root, '.architecture-guard', 'config.yml'), 'adapter: openspec\n');
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue.yml'), stringify({
      groups: [{
        id: 'merged',
        state: 'published',
        pr: 'https://example.test/pr/1',
        items: [{ id: 'STORY-1', type: 'story', priority: 'high' }],
      }],
    }));
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue', 'merged.discovery.md'), '# merged\n');

    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      archiveGroup: ['merged'],
    });

    assert.equal(result.status, 'success');
    const queue = parse(fs.readFileSync(path.join(root, '.architecture-guard', 'queue.yml'), 'utf8'));
    assert.deepEqual(queue.groups, []);
    assert.deepEqual(queue.archived[0].items, ['STORY-1']);
    assert.equal(fs.existsSync(path.join(root, '.architecture-guard', 'queue', 'archive', 'merged.discovery.md')), true);
  } finally {
    cleanupRoot(root);
  }
});

test('reports partial cleanup and preserves queue history when archive fails', () => {
  const { root, worktree } = mergeableWorktree();
  try {
    fs.mkdirSync(path.join(root, '.architecture-guard', 'queue'), { recursive: true });
    fs.writeFileSync(path.join(root, '.architecture-guard', 'config.yml'), 'adapter: openspec\n');
    fs.writeFileSync(path.join(root, '.architecture-guard', 'queue.yml'), stringify({ groups: [{ id: 'merged', state: 'published' }] }));

    const result = cleanup({
      target: root,
      worktree,
      base: 'main',
      mergedRef: 'main',
      archiveGroup: ['missing'],
    });

    assert.equal(result.status, 'partial');
    assert.equal(fs.existsSync(worktree), false);
    const queue = parse(fs.readFileSync(path.join(root, '.architecture-guard', 'queue.yml'), 'utf8'));
    assert.deepEqual(queue.groups.map((group: { id: string }) => group.id), ['merged']);
  } finally {
    cleanupRoot(root);
  }
});
