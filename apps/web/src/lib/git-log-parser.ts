import type { ProcessedCommit, CommitFile } from '@repo-viz/core-types';

/**
 * Parses a custom git log format:
 * Format: "timestamp|author_name|author_email|subject|hash"
 * Followed by lines of "status|path" (e.g., "M\tsrc/index.ts")
 * Empty line separates commits.
 * 
 * Command to generate:
 * git log --reverse --pretty=format:"COMMIT|%at|%an|%ae|%s|%h" --name-status
 */
export function parseGitLog(logContent: string): ProcessedCommit[] {
    const commits: ProcessedCommit[] = [];
    const lines = logContent.split('\n');

    let currentCommit: ProcessedCommit | null = null;

    for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        if (trimmed.startsWith('COMMIT|')) {
            // New commit start
            const parts = trimmed.split('|');
            // Expected: COMMIT|timestamp|author|email|subject|hash
            if (parts.length >= 6) {
                const ts = parseInt(parts[1], 10) * 1000; // git gives seconds, we need ms

                currentCommit = {
                    sha: parts[5],
                    message: parts[4],
                    timestamp: new Date(ts).toISOString(),
                    author: {
                        name: parts[2],
                        login: parts[2].replace(/\s+/g, '').toLowerCase(), // heuristic
                        avatar_url: null, // no avatar in local log
                    },
                    files: [],
                    stats: {
                        additions: 0,
                        deletions: 0,
                        total: 0
                    }
                };
                commits.push(currentCommit);
            }
        } else if (currentCommit) {
            // File line: "M\tpath/to/file" or "A\t..."
            // stats are not available in --name-status, so we mock them or leave as 0
            // Gource log doesn't strictly have stats either, just "M|/path/to/file"

            // Handle tab or pipe separation
            const fileParts = line.split(/\t|\|/);
            if (fileParts.length >= 2) {
                const statusChar = fileParts[0][0].toUpperCase(); // M, A, D, R
                const path = fileParts[1].trim();

                // Map git status to our types: A, M, D, R
                let status: 'A' | 'M' | 'D' | 'R' = 'M';
                if (statusChar === 'A') status = 'A';
                else if (statusChar === 'D') status = 'D';
                else if (statusChar === 'R') status = 'R';

                // Simple heuristic for stats since local log doesn't have them easily per file without --numstat
                // We'll give 10 lines for now to make visuals work
                const changes = 10;

                currentCommit.files.push({
                    path,
                    status,
                    additions: changes,
                    deletions: 0
                });

                currentCommit.stats.total += changes;
                currentCommit.stats.additions += changes;
            }
        }
    }

    return commits;
}
