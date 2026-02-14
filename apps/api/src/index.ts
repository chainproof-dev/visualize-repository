import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { repoRoutes } from './routes/repos';
import { dataRoutes } from './routes/data';
import type { Env } from './types';

export { RepoProcessor } from './durable/RepoProcessor';

const app = new Hono<{ Bindings: Env }>();

// CORS
app.use('*', cors({
    origin: (origin) => origin || '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
}));

// Health check
app.get('/api/health', (c) => c.json({ status: 'ok', timestamp: new Date().toISOString() }));

// Routes
app.route('/api/repos', repoRoutes);
app.route('/api/data', dataRoutes);

// 404
app.notFound((c) => c.json({ error: 'Not found' }, 404));

// Error handler
app.onError((err, c) => {
    console.error('API Error:', err);
    return c.json({ error: err.message || 'Internal server error' }, 500);
});

export default app;
