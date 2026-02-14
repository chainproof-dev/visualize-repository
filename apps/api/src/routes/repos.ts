import { Hono } from 'hono';
import { GitHubClient, GitHubApiError } from '@repo-viz/github-client';
import type { Env } from '../types';
import type { Repository, Job, SubmitRepoResponse, RepoStatusResponse } from '@repo-viz/core-types';

export const repoRoutes = new Hono<{ Bindings: Env }>();

/**
 * POST /api/repos — Submit a repository URL for processing
 */
repoRoutes.post('/', async (c) => {
    const body = await c.req.json<{ url: string }>();
    const { url } = body;

    if (!url) {
        return c.json({ error: 'Missing "url" field' }, 400);
    }

    // Parse GitHub URL
    const match = url.match(/github\.com\/([^/]+)\/([^/\s?#]+)/);
    if (!match) {
        return c.json({ error: 'Invalid GitHub repository URL' }, 400);
    }

    const owner = match[1];
    const name = match[2].replace(/\.git$/, '');

    // Check if repo already exists and is complete
    const existing = await c.env.DB.prepare(
        'SELECT * FROM repositories WHERE owner = ? AND name = ?'
    ).bind(owner, name).first<Repository>();

    if (existing && existing.status === 'complete') {
        return c.json<SubmitRepoResponse>({
            repo_id: existing.id,
            job_id: '',
            status: existing.status,
        });
    }

    if (existing && (existing.status === 'processing' || existing.status === 'pending')) {
        const activeJob = await c.env.DB.prepare(
            "SELECT * FROM jobs WHERE repo_id = ? AND status IN ('queued', 'fetching', 'processing') ORDER BY started_at DESC LIMIT 1"
        ).bind(existing.id).first<Job>();

        return c.json<SubmitRepoResponse>({
            repo_id: existing.id,
            job_id: activeJob?.id || '',
            status: existing.status,
        });
    }

    // Validate repo exists on GitHub
    const github = new GitHubClient(c.env.GITHUB_TOKEN);
    let repoInfo;
    try {
        repoInfo = await github.validateRepo(owner, name);
    } catch (err) {
        if (err instanceof GitHubApiError && err.statusCode === 404) {
            return c.json({ error: 'Repository not found on GitHub' }, 404);
        }
        throw err;
    }

    if (repoInfo.private) {
        return c.json({ error: 'Private repositories require authentication (coming in Phase 2)' }, 403);
    }

    // Create repo + job records
    const repoId = crypto.randomUUID();
    const jobId = crypto.randomUUID();

    await c.env.DB.batch([
        c.env.DB.prepare(
            `INSERT INTO repositories (id, owner, name, full_name, default_branch, status, description, stars, language)
       VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
        ).bind(repoId, owner, name, repoInfo.full_name, repoInfo.default_branch, repoInfo.description, repoInfo.stargazers_count, repoInfo.language),
        c.env.DB.prepare(
            `INSERT INTO jobs (id, repo_id, status) VALUES (?, ?, 'queued')`
        ).bind(jobId, repoId),
    ]);

    // Trigger Durable Object to start processing
    const doId = c.env.REPO_PROCESSOR.idFromName(repoId);
    const doStub = c.env.REPO_PROCESSOR.get(doId);
    await doStub.fetch(new Request('https://do/start', {
        method: 'POST',
        body: JSON.stringify({ repoId, jobId, owner, name }),
        headers: { 'Content-Type': 'application/json' },
    }));

    return c.json<SubmitRepoResponse>({
        repo_id: repoId,
        job_id: jobId,
        status: 'pending',
    }, 201);
});

/**
 * GET /api/repos/:id — Get repository status
 */
repoRoutes.get('/:id', async (c) => {
    const repoId = c.req.param('id');

    const repo = await c.env.DB.prepare(
        'SELECT * FROM repositories WHERE id = ?'
    ).bind(repoId).first<Repository>();

    if (!repo) {
        return c.json({ error: 'Repository not found' }, 404);
    }

    const job = await c.env.DB.prepare(
        'SELECT * FROM jobs WHERE repo_id = ? ORDER BY started_at DESC LIMIT 1'
    ).bind(repoId).first<Job>();

    return c.json<RepoStatusResponse>({ repo, job: job || null });
});

/**
 * GET /api/repos/:id/stats — Get precomputed stats from R2
 */
repoRoutes.get('/:id/stats', async (c) => {
    const repoId = c.req.param('id');

    // Try cache first
    const cached = await c.env.CACHE.get(`stats:${repoId}`, 'json');
    if (cached) {
        return c.json(cached);
    }

    const obj = await c.env.BUCKET.get(`repos/${repoId}/stats.json`);
    if (!obj) {
        return c.json({ error: 'Stats not available yet' }, 404);
    }

    const stats = await obj.json();

    // Cache for 5 minutes
    await c.env.CACHE.put(`stats:${repoId}`, JSON.stringify(stats), { expirationTtl: 300 });

    return c.json(stats);
});
