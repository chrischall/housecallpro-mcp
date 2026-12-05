import { annotationProblems } from '@chrischall/mcp-utils/test';
import { describe, expect, it } from 'vitest';
import { servedTools } from './_tools.js';

/**
 * Every tool classifies itself, read off the SERVED list rather than a
 * hand-kept one. `destructiveHint` defaults to TRUE whenever readOnlyHint is
 * false, and an absent `openWorldHint` defaults to true — so a forgotten hint
 * and a considered one are indistinguishable unless something checks.
 */
describe('every tool declares its annotations', () => {
  it('meets the fleet annotation rules', async () => {
    expect(annotationProblems(await servedTools())).toEqual([]);
  });

  it('marks only the purely local tools closed-world', async () => {
    // list_links reads the env-configured registry; approve_estimate always
    // refuses before any request. Neither touches the network.
    const local = (await servedTools())
      .filter((t) => t.annotations?.openWorldHint === false)
      .map((t) => t.name)
      .sort();
    expect(local).toEqual(['housecallpro_approve_estimate', 'housecallpro_list_links']);
  });

  it('keeps decline destructive: it notifies the contractor and has no inverse here', async () => {
    const decline = (await servedTools()).find((t) => t.name === 'housecallpro_decline_estimate');
    expect(decline?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });
});
