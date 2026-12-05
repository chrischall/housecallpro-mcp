import { expectMintHintContract, mintHintReport } from '@chrischall/mcp-utils/test';
import { describe, expect, it } from 'vitest';
import { servedTools } from './_tools.js';

/**
 * Context-group hints (`_meta.mint`, the mcp-host context-groups contract),
 * asserted against the served tool list — what a host actually sees. The kit
 * checks the contract rules; the intent table below is this repo's decision.
 */
const EXPECTED_BY_INTENT = {
  lookup: [
    'housecallpro_get_company',
    'housecallpro_get_estimate',
    'housecallpro_get_invoice',
    'housecallpro_list_links',
  ],
  change: ['housecallpro_decline_estimate'],
  // Always refuses (approval is reCAPTCHA-gated): it changes nothing.
  other: ['housecallpro_approve_estimate'],
};

const sorted = (by: Record<string, string[]>) =>
  Object.fromEntries(Object.entries(by).map(([k, v]) => [k, [...v].sort()]));

describe('_meta.mint hints', () => {
  it('meets the mcp-host contract with domain home on every tool but the healthcheck', async () => {
    expectMintHintContract(await servedTools(), { prefix: 'housecallpro', domain: 'home' });
  });

  it('declares the expected intent per tool, and none on the healthcheck', async () => {
    const tools = await servedTools();
    expect(sorted(mintHintReport(tools, { prefix: 'housecallpro' }).byIntent)).toEqual(EXPECTED_BY_INTENT);
    expect(tools.find((t) => t.name === 'housecallpro_healthcheck')?._meta?.['mint']).toBeUndefined();
  });

  it('declares no canonical read: every read here addresses one document by its link, so none answers "what is new/due/on"', async () => {
    // Housecall Pro has no customer account and no listing: each estimate or
    // invoice is reached only through the disposable link the contractor sent.
    // Nothing can be listed at start, so there is no subject and no feed.
    expect(mintHintReport(await servedTools(), { prefix: 'housecallpro' }).canonical).toEqual([]);
  });

  it('no tool declares a subject: there is no listable set of subjects', async () => {
    for (const t of await servedTools()) {
      expect((t._meta?.['mint'] as { subject?: string } | undefined)?.subject, t.name).toBeUndefined();
    }
  });

  it('the document reads carry the words people say about them', async () => {
    const tools = await servedTools();
    const aliases = (name: string) =>
      (tools.find((t) => t.name === name)?._meta?.['mint'] as { aliases?: string[] }).aliases;
    expect(aliases('housecallpro_get_estimate')).toContain('quote');
    expect(aliases('housecallpro_get_invoice')).toContain('bill');
    expect(aliases('housecallpro_get_company')).toContain('contractor');
  });
});
