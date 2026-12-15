// HTTP surface for claims status self-service.
// Policy: .claude/skills/secure-api-review/SKILL.md (auth on every route but
// /health, no PII in responses or logs).
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { toCustomerStatus } from '../claims/status.mjs';
import { createTtlCache } from '../claims/cache.mjs';

const STATUS_ROUTE = /^\/claims\/([A-Za-z0-9-]{1,40})\/status$/;

/**
 * @param {object} deps
 * @param {(token: string) => Promise<{customerId: string} | null>} deps.verifyToken existing auth
 * @param {(claimId: string) => Promise<object | null>} deps.fetchClaim claims-core client
 */
export function createServer({ verifyToken, fetchClaim, cacheTtlMs = 30_000, now = () => new Date() }) {
  const cache = createTtlCache({ ttlMs: cacheTtlMs });

  async function claimFor(claimId) {
    const cached = cache.get(claimId);
    if (cached !== undefined) return cached;
    const claim = await fetchClaim(claimId);
    cache.set(claimId, claim);
    return claim;
  }

  return http.createServer(async (req, res) => {
    const send = (code, body) => {
      res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });

      const match = req.method === 'GET' ? STATUS_ROUTE.exec(req.url ?? '') : null;
      if (!match) return send(404, { error: 'not found' });

      const header = req.headers.authorization ?? '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      const principal = token ? await verifyToken(token) : null;
      if (!principal) return send(401, { error: 'unauthorized' });

      const claim = await claimFor(match[1]);
      // A claim that is not the caller's is reported exactly like a missing one.
      if (!claim || claim.customerId !== principal.customerId) return send(404, { error: 'not found' });

      return send(200, toCustomerStatus(claim, now()));
    } catch {
      return send(500, { error: 'internal error' });
    }
  });
}

// Local run: `npm start` serves a fake claims-core so the panel can be exercised.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const claims = {
    'C-1001': { id: 'C-1001', customerId: 'cust-1', state: 'IN_REVIEW', stateChangedAt: new Date().toISOString() },
  };
  const server = createServer({
    verifyToken: async (t) => (t === 'dev-token' ? { customerId: 'cust-1' } : null),
    fetchClaim: async (id) => claims[id] ?? null,
  });
  const port = Number(process.env.PORT ?? 7070);
  server.listen(port, () => process.stdout.write(`claims-status listening on :${port}\n`));
}
