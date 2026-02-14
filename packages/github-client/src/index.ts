import type {
    GitHubRepoInfo,
    GitHubCommitResponse,
    GitHubFileChange,
    ProcessedCommit,
    CommitFile,
} from '@repo-viz/core-types';

const GITHUB_API_BASE = 'https://api.github.com';
const DEFAULT_PER_PAGE = 100;
const MAX_RETRIES = 3;
const BACKOFF_BASE_MS = 1000;

interface RateLimitInfo {
    remaining: number;
    reset: number; // Unix timestamp
    limit: number;
}

export class GitHubClient {
    private token: string | null;
    private rateLimit: RateLimitInfo = { remaining: 60, reset: 0, limit: 60 };

    constructor(token?: string) {
        this.token = token || null;
    }

    private getHeaders(): Record<string, string> {
        const headers: Record<string, string> = {
            Accept: 'application/vnd.github.v3+json',
            'User-Agent': 'RepoVisualizer/1.0',
        };
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        return headers;
    }

    private updateRateLimit(response: Response): void {
        const remaining = response.headers.get('X-RateLimit-Remaining');
        const reset = response.headers.get('X-RateLimit-Reset');
        const limit = response.headers.get('X-RateLimit-Limit');
        if (remaining) this.rateLimit.remaining = parseInt(remaining, 10);
        if (reset) this.rateLimit.reset = parseInt(reset, 10);
        if (limit) this.rateLimit.limit = parseInt(limit, 10);
    }

    getRateLimit(): RateLimitInfo {
        return { ...this.rateLimit };
    }

    private async waitForRateLimit(): Promise<void> {
        if (this.rateLimit.remaining <= 1) {
            const waitMs = Math.max(0, (this.rateLimit.reset * 1000) - Date.now()) + 1000;
            if (waitMs > 0 && waitMs < 900_000) { // max 15 min wait
                await new Promise((resolve) => setTimeout(resolve, waitMs));
            }
        }
    }

    private async fetchWithRetry(url: string, retries = MAX_RETRIES): Promise<Response> {
        await this.waitForRateLimit();

        for (let attempt = 0; attempt <= retries; attempt++) {
            const response = await fetch(url, { headers: this.getHeaders() });
            this.updateRateLimit(response);

            if (response.ok) return response;

            if (response.status === 403 && this.rateLimit.remaining === 0) {
                // Rate limited — wait and retry
                const waitMs = Math.max(0, (this.rateLimit.reset * 1000) - Date.now()) + 1000;
                await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 60_000)));
                continue;
            }

            if (response.status === 404) {
                throw new GitHubApiError('Repository not found', 404);
            }

            if (response.status >= 500 && attempt < retries) {
                const backoff = BACKOFF_BASE_MS * Math.pow(2, attempt);
                await new Promise((resolve) => setTimeout(resolve, backoff));
                continue;
            }

            throw new GitHubApiError(
                `GitHub API error: ${response.status} ${response.statusText}`,
                response.status,
            );
        }

        throw new GitHubApiError('Max retries exceeded', 429);
    }

    /**
     * Validate a repository exists and return its info.
     */
    async validateRepo(owner: string, name: string): Promise<GitHubRepoInfo> {
        const response = await this.fetchWithRetry(
            `${GITHUB_API_BASE}/repos/${owner}/${name}`,
        );
        return response.json() as Promise<GitHubRepoInfo>;
    }

    /**
     * Fetch a page of commits for a repository.
     */
    async fetchCommitsPaginated(
        owner: string,
        name: string,
        page: number = 1,
        perPage: number = DEFAULT_PER_PAGE,
    ): Promise<{ commits: GitHubCommitResponse[]; hasMore: boolean }> {
        const url = `${GITHUB_API_BASE}/repos/${owner}/${name}/commits?page=${page}&per_page=${perPage}`;
        const response = await this.fetchWithRetry(url);
        const commits = (await response.json()) as GitHubCommitResponse[];

        // Check Link header for next page
        const linkHeader = response.headers.get('Link');
        const hasMore = linkHeader ? linkHeader.includes('rel="next"') : commits.length === perPage;

        return { commits, hasMore };
    }

    /**
     * Fetch full commit details (including file changes).
     */
    async fetchCommitDetail(
        owner: string,
        name: string,
        sha: string,
    ): Promise<GitHubCommitResponse> {
        const response = await this.fetchWithRetry(
            `${GITHUB_API_BASE}/repos/${owner}/${name}/commits/${sha}`,
        );
        return response.json() as Promise<GitHubCommitResponse>;
    }

    /**
     * Normalize a GitHub commit response into our processed format.
     */
    static normalizeCommit(commit: GitHubCommitResponse): ProcessedCommit {
        const fileStatusMap: Record<string, CommitFile['status']> = {
            added: 'A',
            removed: 'D',
            modified: 'M',
            renamed: 'R',
            copied: 'A',
            changed: 'M',
            unchanged: 'M',
        };

        return {
            sha: commit.sha,
            message: commit.commit.message.split('\n')[0], // First line only
            timestamp: commit.commit.author.date,
            author: {
                name: commit.commit.author.name,
                login: commit.author?.login || null,
                avatar_url: commit.author?.avatar_url || null,
            },
            files: (commit.files || []).map((f: GitHubFileChange) => ({
                path: f.filename,
                status: fileStatusMap[f.status] || 'M',
                additions: f.additions,
                deletions: f.deletions,
                previous_path: f.previous_filename,
            })),
            stats: {
                additions: commit.stats?.additions || 0,
                deletions: commit.stats?.deletions || 0,
                total: commit.stats?.total || 0,
            },
        };
    }
}

export class GitHubApiError extends Error {
    constructor(
        message: string,
        public statusCode: number,
    ) {
        super(message);
        this.name = 'GitHubApiError';
    }
}
