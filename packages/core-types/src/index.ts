// ============================================================
// Repository & Job Types (D1 Schema)
// ============================================================

export type RepoStatus = 'pending' | 'processing' | 'complete' | 'error';
export type JobStatus = 'queued' | 'fetching' | 'processing' | 'complete' | 'error';

export interface Repository {
    id: string;
    owner: string;
    name: string;
    full_name: string;
    default_branch: string;
    status: RepoStatus;
    commit_count: number;
    total_chunks: number;
    description: string | null;
    stars: number;
    language: string | null;
    created_at: string;
    updated_at: string;
}

export interface Job {
    id: string;
    repo_id: string;
    progress: number; // 0-100
    status: JobStatus;
    current_page: number;
    total_commits_fetched: number;
    started_at: string;
    completed_at: string | null;
    error_message: string | null;
}

// ============================================================
// GitHub API Response Types
// ============================================================

export interface GitHubRepoInfo {
    id: number;
    name: string;
    full_name: string;
    owner: { login: string; avatar_url: string };
    default_branch: string;
    description: string | null;
    stargazers_count: number;
    language: string | null;
    private: boolean;
}

export interface GitHubCommitResponse {
    sha: string;
    commit: {
        message: string;
        author: {
            name: string;
            email: string;
            date: string;
        };
        committer: {
            name: string;
            date: string;
        };
    };
    author: {
        login: string;
        avatar_url: string;
    } | null;
    stats?: {
        additions: number;
        deletions: number;
        total: number;
    };
    files?: GitHubFileChange[];
}

export interface GitHubFileChange {
    sha: string;
    filename: string;
    status: 'added' | 'removed' | 'modified' | 'renamed' | 'copied' | 'changed' | 'unchanged';
    additions: number;
    deletions: number;
    changes: number;
    patch?: string;
    previous_filename?: string;
}

// ============================================================
// Processed / Normalized Data Types (stored in R2)
// ============================================================

export interface ProcessedCommit {
    sha: string;
    message: string;
    timestamp: string; // ISO 8601
    author: {
        name: string;
        login: string | null;
        avatar_url: string | null;
    };
    files: CommitFile[];
    stats: {
        additions: number;
        deletions: number;
        total: number;
    };
}

export interface CommitFile {
    path: string;
    status: 'A' | 'M' | 'D' | 'R'; // Added, Modified, Deleted, Renamed
    additions: number;
    deletions: number;
    previous_path?: string;
}

export interface CommitChunk {
    chunk_index: number;
    total_chunks: number;
    commits: ProcessedCommit[];
    repo_id: string;
}

export interface ChunkManifest {
    repo_id: string;
    total_commits: number;
    total_chunks: number;
    chunks: {
        index: number;
        key: string; // R2 key
        commit_count: number;
        time_range: { start: string; end: string };
    }[];
    stats: RepoStats;
    created_at: string;
}

// ============================================================
// Visualization Types
// ============================================================

export interface RepoStats {
    total_commits: number;
    total_files: number;
    total_authors: number;
    time_range: { start: string; end: string };
    top_authors: { name: string; login: string | null; avatar_url: string | null; commit_count: number }[];
    top_files: { path: string; change_count: number }[];
    language_breakdown: Record<string, number>;
    activity_heatmap: { date: string; count: number }[];
}

export interface VisualizationNode {
    id: string;
    type: 'directory' | 'file';
    name: string;
    path: string;
    parent_id: string | null;
    depth: number;
    children_count: number;
    file_extension?: string;
    color: [number, number, number]; // RGB 0-1
    position: [number, number, number]; // x, y, z
    size: number;
}

export interface VisualizationEdge {
    source_id: string;
    target_id: string;
}

// ============================================================
// API Request/Response Types
// ============================================================

export interface SubmitRepoRequest {
    url: string; // e.g. "https://github.com/facebook/react"
}

export interface SubmitRepoResponse {
    repo_id: string;
    job_id: string;
    status: RepoStatus;
}

export interface RepoStatusResponse {
    repo: Repository;
    job: Job | null;
}

export interface ProcessingProgressEvent {
    type: 'progress' | 'complete' | 'error';
    progress: number;
    commits_fetched: number;
    total_estimated?: number;
    message: string;
}
