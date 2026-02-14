// API base URL — uses env var in production, falls back to local worker in development
export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'https://repo-visualizer-api.heictojpg-pics.workers.dev';

export function apiUrl(path: string): string {
    return `${API_BASE}${path}`;
}
