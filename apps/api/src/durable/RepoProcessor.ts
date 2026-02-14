import { GitHubClient } from '@repo-viz/github-client';
import type {
    ProcessedCommit,
    CommitChunk,
    ChunkManifest,
    RepoStats,
    Job,
} from '@repo-viz/core-types';
import type { Env } from '../types';

const COMMITS_PER_PAGE = 100;
const COMMITS_PER_CHUNK = 500;

interface ProcessorState {
    repoId: string;
    jobId: string;
    owner: string;
    name: string;
    currentPage: number;
    allCommits: ProcessedCommit[];
    totalFetched: number;
    isComplete: boolean;
    error: string | null;
}

export class RepoProcessor implements DurableObject {
    private state: DurableObjectState;
    private env: Env;
    private processorState: ProcessorState | null = null;
    private webSockets: Set<WebSocket> = new Set();

    constructor(state: DurableObjectState, env: Env) {
        this.state = state;
        this.env = env;
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);

        // WebSocket upgrade for progress
        if (request.headers.get('Upgrade') === 'websocket') {
            const pair = new WebSocketPair();
            const [client, server] = Object.values(pair);

            this.state.acceptWebSocket(server);
            this.webSockets.add(server);

            // Send current state immediately
            if (this.processorState) {
                server.send(JSON.stringify({
                    type: this.processorState.isComplete ? 'complete' : 'progress',
                    progress: this.processorState.isComplete ? 100 :
                        Math.min(95, Math.round((this.processorState.totalFetched / Math.max(1, this.processorState.totalFetched + 100)) * 100)),
                    commits_fetched: this.processorState.totalFetched,
                    message: this.processorState.isComplete ? 'Processing complete' : 'Processing in progress...',
                }));
            }

            return new Response(null, { status: 101, webSocket: client });
        }

        // Start processing
        if (url.pathname === '/start' && request.method === 'POST') {
            const body = await request.json() as { repoId: string; jobId: string; owner: string; name: string };

            this.processorState = {
                repoId: body.repoId,
                jobId: body.jobId,
                owner: body.owner,
                name: body.name,
                currentPage: 1,
                allCommits: [],
                totalFetched: 0,
                isComplete: false,
                error: null,
            };

            // Store state
            await this.state.storage.put('processorState', this.processorState);

            // Schedule first batch via alarm (50ms delay to return response first)
            await this.state.storage.setAlarm(Date.now() + 50);

            return new Response(JSON.stringify({ status: 'started' }), {
                headers: { 'Content-Type': 'application/json' },
            });
        }

        return new Response('Not found', { status: 404 });
    }

    async alarm(): Promise<void> {
        // Load state
        if (!this.processorState) {
            this.processorState = await this.state.storage.get('processorState') as ProcessorState | null;
        }

        if (!this.processorState || this.processorState.isComplete) return;

        const { repoId, jobId, owner, name } = this.processorState;

        try {
            // Update job status
            await this.env.DB.prepare(
                "UPDATE jobs SET status = 'fetching', current_page = ? WHERE id = ?"
            ).bind(this.processorState.currentPage, jobId).run();

            await this.env.DB.prepare(
                "UPDATE repositories SET status = 'processing' WHERE id = ?"
            ).bind(repoId).run();

            // Fetch commits
            const github = new GitHubClient(this.env.GITHUB_TOKEN);
            const { commits, hasMore } = await github.fetchCommitsPaginated(
                owner, name,
                this.processorState.currentPage,
                COMMITS_PER_PAGE,
            );

            // Fetch details and normalize
            const processed: ProcessedCommit[] = [];
            for (const commit of commits) {
                try {
                    const detail = await github.fetchCommitDetail(owner, name, commit.sha);
                    processed.push(GitHubClient.normalizeCommit(detail));
                } catch {
                    // If detail fetch fails, normalize without files
                    processed.push(GitHubClient.normalizeCommit(commit));
                }
            }

            this.processorState.allCommits.push(...processed);
            this.processorState.totalFetched += processed.length;
            this.processorState.currentPage++;

            // Broadcast progress
            this.broadcastProgress();

            // Update job progress
            await this.env.DB.prepare(
                'UPDATE jobs SET total_commits_fetched = ?, current_page = ? WHERE id = ?'
            ).bind(this.processorState.totalFetched, this.processorState.currentPage, jobId).run();

            if (hasMore) {
                // Save state and schedule next batch
                await this.state.storage.put('processorState', this.processorState);
                await this.state.storage.setAlarm(Date.now() + 200); // Small delay between batches
            } else {
                // Processing complete — write chunks to R2
                await this.finalizeProcessing();
            }
        } catch (err) {
            const errorMsg = err instanceof Error ? err.message : 'Unknown error';
            console.error('RepoProcessor error:', errorMsg);

            this.processorState.error = errorMsg;

            await this.env.DB.prepare(
                "UPDATE jobs SET status = 'error', error_message = ? WHERE id = ?"
            ).bind(errorMsg, jobId).run();

            await this.env.DB.prepare(
                "UPDATE repositories SET status = 'error' WHERE id = ?"
            ).bind(repoId).run();

            this.broadcastError(errorMsg);
            await this.state.storage.put('processorState', this.processorState);
        }
    }

    private async finalizeProcessing(): Promise<void> {
        if (!this.processorState) return;

        const { repoId, jobId, allCommits } = this.processorState;

        // Sort commits by timestamp (oldest first)
        allCommits.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

        // Split into chunks
        const chunks: CommitChunk[] = [];
        for (let i = 0; i < allCommits.length; i += COMMITS_PER_CHUNK) {
            const chunkCommits = allCommits.slice(i, i + COMMITS_PER_CHUNK);
            const chunkIndex = Math.floor(i / COMMITS_PER_CHUNK);
            chunks.push({
                chunk_index: chunkIndex,
                total_chunks: Math.ceil(allCommits.length / COMMITS_PER_CHUNK),
                commits: chunkCommits,
                repo_id: repoId,
            });
        }

        // Write chunks to R2
        for (const chunk of chunks) {
            const key = `repos/${repoId}/commits.chunk.${String(chunk.chunk_index).padStart(3, '0')}.json`;
            await this.env.BUCKET.put(key, JSON.stringify(chunk));
        }

        // Compute stats
        const stats = this.computeStats(allCommits);
        await this.env.BUCKET.put(`repos/${repoId}/stats.json`, JSON.stringify(stats));

        // Build manifest
        const manifest: ChunkManifest = {
            repo_id: repoId,
            total_commits: allCommits.length,
            total_chunks: chunks.length,
            chunks: chunks.map((c) => ({
                index: c.chunk_index,
                key: `repos/${repoId}/commits.chunk.${String(c.chunk_index).padStart(3, '0')}.json`,
                commit_count: c.commits.length,
                time_range: {
                    start: c.commits[0]?.timestamp || '',
                    end: c.commits[c.commits.length - 1]?.timestamp || '',
                },
            })),
            stats,
            created_at: new Date().toISOString(),
        };
        await this.env.BUCKET.put(`repos/${repoId}/manifest.json`, JSON.stringify(manifest));

        // Update DB
        await this.env.DB.prepare(
            "UPDATE jobs SET status = 'complete', progress = 100, completed_at = datetime('now') WHERE id = ?"
        ).bind(jobId).run();

        await this.env.DB.prepare(
            "UPDATE repositories SET status = 'complete', commit_count = ?, total_chunks = ?, updated_at = datetime('now') WHERE id = ?"
        ).bind(allCommits.length, chunks.length, repoId).run();

        this.processorState.isComplete = true;
        await this.state.storage.put('processorState', this.processorState);

        // Broadcast completion
        this.broadcastProgress();
    }

    private computeStats(commits: ProcessedCommit[]): RepoStats {
        const authorMap = new Map<string, { name: string; login: string | null; avatar_url: string | null; count: number }>();
        const fileMap = new Map<string, number>();
        const extensionMap = new Map<string, number>();
        const activityMap = new Map<string, number>();

        for (const commit of commits) {
            // Authors
            const authorKey = commit.author.login || commit.author.name;
            const existing = authorMap.get(authorKey);
            if (existing) {
                existing.count++;
            } else {
                authorMap.set(authorKey, {
                    name: commit.author.name,
                    login: commit.author.login,
                    avatar_url: commit.author.avatar_url,
                    count: 1,
                });
            }

            // Files
            for (const file of commit.files) {
                fileMap.set(file.path, (fileMap.get(file.path) || 0) + 1);
                const ext = file.path.split('.').pop() || 'none';
                extensionMap.set(ext, (extensionMap.get(ext) || 0) + 1);
            }

            // Activity heatmap (by date)
            const date = commit.timestamp.split('T')[0];
            activityMap.set(date, (activityMap.get(date) || 0) + 1);
        }

        const topAuthors = [...authorMap.values()]
            .sort((a, b) => b.count - a.count)
            .slice(0, 20)
            .map((a) => ({ name: a.name, login: a.login, avatar_url: a.avatar_url, commit_count: a.count }));

        const topFiles = [...fileMap.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 50)
            .map(([path, count]) => ({ path, change_count: count }));

        const languageBreakdown: Record<string, number> = {};
        for (const [ext, count] of extensionMap) {
            languageBreakdown[ext] = count;
        }

        const activityHeatmap = [...activityMap.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, count]) => ({ date, count }));

        // Collect unique file paths
        const allFilePaths = new Set<string>();
        for (const commit of commits) {
            for (const file of commit.files) {
                allFilePaths.add(file.path);
            }
        }

        return {
            total_commits: commits.length,
            total_files: allFilePaths.size,
            total_authors: authorMap.size,
            time_range: {
                start: commits[0]?.timestamp || '',
                end: commits[commits.length - 1]?.timestamp || '',
            },
            top_authors: topAuthors,
            top_files: topFiles,
            language_breakdown: languageBreakdown,
            activity_heatmap: activityHeatmap,
        };
    }

    private broadcastProgress(): void {
        if (!this.processorState) return;
        const message = JSON.stringify({
            type: this.processorState.isComplete ? 'complete' : 'progress',
            progress: this.processorState.isComplete ? 100 :
                Math.min(95, Math.round((this.processorState.totalFetched / Math.max(1, this.processorState.totalFetched + 100)) * 100)),
            commits_fetched: this.processorState.totalFetched,
            message: this.processorState.isComplete ? 'Processing complete!' : `Fetched ${this.processorState.totalFetched} commits...`,
        });

        for (const ws of this.webSockets) {
            try { ws.send(message); } catch { this.webSockets.delete(ws); }
        }
    }

    private broadcastError(error: string): void {
        const message = JSON.stringify({ type: 'error', message: error });
        for (const ws of this.webSockets) {
            try { ws.send(message); } catch { this.webSockets.delete(ws); }
        }
    }

    webSocketClose(ws: WebSocket): void {
        this.webSockets.delete(ws);
    }

    webSocketError(ws: WebSocket): void {
        this.webSockets.delete(ws);
    }
}
