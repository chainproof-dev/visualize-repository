import { Hono } from 'hono';
import type { Env } from '../types';

export const dataRoutes = new Hono<{ Bindings: Env }>();

/**
 * GET /api/data/:repoId/manifest — Get chunk manifest from R2
 */
dataRoutes.get('/:repoId/manifest', async (c) => {
    const repoId = c.req.param('repoId');

    // Try cache
    const cached = await c.env.CACHE.get(`manifest:${repoId}`, 'json');
    if (cached) {
        return c.json(cached);
    }

    const obj = await c.env.BUCKET.get(`repos/${repoId}/manifest.json`);
    if (!obj) {
        return c.json({ error: 'Data not available yet' }, 404);
    }

    const manifest = await obj.json();
    await c.env.CACHE.put(`manifest:${repoId}`, JSON.stringify(manifest), { expirationTtl: 600 });

    return c.json(manifest);
});

/**
 * GET /api/data/:repoId/chunks/:index — Stream a commit chunk from R2
 */
dataRoutes.get('/:repoId/chunks/:index', async (c) => {
    const repoId = c.req.param('repoId');
    const index = parseInt(c.req.param('index'), 10);

    if (isNaN(index) || index < 0) {
        return c.json({ error: 'Invalid chunk index' }, 400);
    }

    const key = `repos/${repoId}/commits.chunk.${String(index).padStart(3, '0')}.json`;
    const obj = await c.env.BUCKET.get(key);

    if (!obj) {
        return c.json({ error: 'Chunk not found' }, 404);
    }

    const headers = new Headers();
    headers.set('Content-Type', 'application/json');
    headers.set('Cache-Control', 'public, max-age=3600');

    return new Response(obj.body, { headers });
});

/**
 * GET /api/data/:repoId/progress — WebSocket for real-time progress
 */
dataRoutes.get('/:repoId/progress', async (c) => {
    const repoId = c.req.param('repoId');

    // Upgrade to WebSocket via Durable Object
    const upgradeHeader = c.req.header('Upgrade');
    if (upgradeHeader !== 'websocket') {
        return c.json({ error: 'Expected WebSocket upgrade' }, 426);
    }

    const doId = c.env.REPO_PROCESSOR.idFromName(repoId);
    const doStub = c.env.REPO_PROCESSOR.get(doId);

    return doStub.fetch(c.req.raw);
});
