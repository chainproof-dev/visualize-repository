'use client';

import { useState, useCallback } from 'react';
import { UploadCloud, FileCode, CheckCircle, AlertCircle } from 'lucide-react';
import { parseGitLog } from '@/lib/git-log-parser';
import { ProcessedCommit } from '@repo-viz/core-types';

interface LogDropZoneProps {
    onLoad: (commits: ProcessedCommit[]) => void;
}

export function LogDropZone({ onLoad }: LogDropZoneProps) {
    const [dragging, setDragging] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string | null>(null);

    const handleDrag = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'dragenter' || e.type === 'dragover') {
            setDragging(true);
        } else if (e.type === 'dragleave') {
            setDragging(false);
        }
    }, []);

    const processFile = useCallback((file: File) => {
        setError(null);
        if (!file.name.endsWith('.txt') && !file.name.endsWith('.log')) {
            // Optional check, maybe loose for now
        }
        setFileName(file.name);

        const reader = new FileReader();
        reader.onload = (e) => {
            const content = e.target?.result as string;
            try {
                const commits = parseGitLog(content);
                if (commits.length === 0) {
                    throw new Error("No valid commits found. Check log format.");
                }
                onLoad(commits);
            } catch (err) {
                setError(err instanceof Error ? err.message : "Failed to parse log file");
                setFileName(null);
            }
        };
        reader.readAsText(file);
    }, [onLoad]);

    const handleDrop = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);

        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            processFile(e.dataTransfer.files[0]);
        }
    }, [processFile]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            processFile(e.target.files[0]);
        }
    };

    return (
        <div
            className={`
                relative border-2 border-dashed rounded-xl p-8 text-center transition-all duration-300
                ${dragging
                    ? 'border-neon-cyan bg-neon-cyan/5 scale-[1.02]'
                    : 'border-border hover:border-neon-purple/50 bg-card/30'}
            `}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
        >
            <input
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={handleChange}
                accept=".txt,.log"
            />

            <div className="flex flex-col items-center gap-3">
                {fileName ? (
                    <>
                        <CheckCircle className="w-10 h-10 text-neon-green animate-bounce" />
                        <p className="text-neon-green font-mono">{fileName}</p>
                    </>
                ) : (
                    <>
                        <UploadCloud className={`w-10 h-10 ${dragging ? 'text-neon-cyan' : 'text-muted-foreground'}`} />
                        <div>
                            <p className="font-semibold text-foreground">Drop Git Log File Here</p>
                            <p className="text-xs text-muted-foreground mt-1">
                                Generated via: <code className="bg-muted px-1 py-0.5 rounded text-neon-cyan">git log --reverse --pretty=format:"COMMIT|%at|%an|%ae|%s|%h" --name-status</code>
                            </p>
                        </div>
                    </>
                )}

                {error && (
                    <div className="flex items-center gap-2 text-neon-pink text-sm mt-2">
                        <AlertCircle className="w-4 h-4" />
                        <span>{error}</span>
                    </div>
                )}
            </div>
        </div>
    );
}
