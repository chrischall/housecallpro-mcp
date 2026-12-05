/**
 * Boots the REAL built artifacts (the npm bin with node_modules, the .mcpb
 * bundle without) over stdio. No link is configured on purpose: the server must
 * still boot and answer tools/list, which is exactly what a host does at
 * install time. A floor, not the roster — index.test.ts owns the exact list.
 */
import { join } from 'node:path';
import { defineServerBootSuite } from '@chrischall/mcp-utils/test';

defineServerBootSuite({
  root: join(import.meta.dirname, '..'),
  minTools: 7,
  mustInclude: ['housecallpro_get_estimate', 'housecallpro_healthcheck'],
  blankEnv: ['HOUSECALLPRO_LINK', 'HOUSECALLPRO_LINKS'],
});
