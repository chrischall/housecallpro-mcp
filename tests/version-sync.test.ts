import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { checkPackaging, checkReleaseFiles, versionSyncTest } from '@chrischall/mcp-utils/test';

const root = join(import.meta.dirname, '..');

describe('version sync and packaging', () => {
  it('keeps every release-please-marked literal in sync with package.json', () => {
    expect(
      versionSyncTest({ srcDir: join(root, 'src'), pkgPath: join(root, 'package.json') }),
    ).toEqual([]);
  });

  // release-please rewrites the manifests through `extra-files`; one missing
  // from that list drifts silently until a release PR fails CI.
  it('registers every version-bearing file with release-please', () => {
    expect(checkReleaseFiles({ root, versionFiles: ['src/version.ts'] })).toEqual([]);
  });

  // repository.url (provenance), publishConfig, files, plugin mcpServers,
  // .mcp.json launch, server.json limits and schema, manifest schema.
  it('meets the publish-time packaging invariants', () => {
    expect(checkPackaging({ root })).toEqual([]);
  });

  it('publishes under the scoped name, since bare housecallpro-mcp risks npm name-similarity rejection', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name: string };
    expect(pkg.name).toBe('@chrischall/housecallpro-mcp');
  });
});
