export interface Env {
    DB: D1Database;
    BUCKET: R2Bucket;
    CACHE: KVNamespace;
    REPO_PROCESSOR: DurableObjectNamespace;
    ENVIRONMENT: string;
    FRONTEND_URL: string;
    GITHUB_TOKEN?: string;
}
