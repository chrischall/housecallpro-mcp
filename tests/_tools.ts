/** The full served `tools/list` (annotations, schemas, `_meta`), registered in-process. */
import { listRegisteredTools } from '@chrischall/mcp-utils/test';
import { HousecallProClient } from '../src/client.js';
import { LinkRegistry } from '../src/links.js';
import { registerEstimateTools } from '../src/tools/estimates.js';
import { registerHealthcheckTools } from '../src/tools/healthcheck.js';

export function servedTools() {
  const client = new HousecallProClient(new LinkRegistry({}));
  return listRegisteredTools([
    (server) => registerEstimateTools(server, client),
    (server) => registerHealthcheckTools(server, client),
  ]);
}
