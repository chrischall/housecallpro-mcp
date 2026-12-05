/**
 * `_meta.mint` hints (the mcp-host context-groups contract), via the shared
 * `@chrischall/mcp-utils/mint` builder. Every tool here is in the `home` domain.
 *
 * No tool here is canonical and none names a subject: Housecall Pro has no
 * customer account to list from — every estimate or invoice is reached only
 * through the disposable link the contractor sent — so nothing answers a
 * "what's new / due / on" ask across the person's documents.
 */
import { mintMeta } from '@chrischall/mcp-utils/mint';

export const homeMeta = mintMeta('home');
