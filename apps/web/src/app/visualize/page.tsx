'use client';

import { useEffect, useRef, useState, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Play,
    Pause,
    SkipForward,
    SkipBack,
    Gauge,
    Camera,
    Users,
    FileCode,
    Loader2,
    AlertCircle,
} from 'lucide-react';
import type { RepoStatusResponse, CommitChunk, ProcessedCommit } from '@repo-viz/core-types';
import { apiUrl } from '@/lib/api';

function VisualizeContent() {
    const searchParams = useSearchParams();
    const repoId = searchParams.get('id') || '';
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<any>(null);

    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(0.2);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [totalCommits, setTotalCommits] = useState(0);
    const [currentTime, setCurrentTime] = useState('');
    const [activeFiles, setActiveFiles] = useState(0);
    const [activeUsers, setActiveUsers] = useState(0);
    const [cameraMode, setCameraMode] = useState<'overview' | 'track'>('overview');
    const [loaded, setLoaded] = useState(false);

    // Fetch repo status
    const { data: repoStatus, isLoading: statusLoading } = useQuery<RepoStatusResponse>({
        queryKey: ['repo', repoId],
        queryFn: () => fetch(apiUrl(`/api/repos/${repoId}`)).then((r) => r.json()),
        enabled: !!repoId,
        refetchInterval: (query) => {
            const data = query.state.data;
            return data?.repo.status === 'complete' ? false : 3000;
        },
    });

    // Load commit data once complete
    const loadData = useCallback(async () => {
        if (!repoId || !containerRef.current) return;

        try {
            // Fetch manifest
            const manifestRes = await fetch(apiUrl(`/api/data/${repoId}/manifest`));
            if (!manifestRes.ok) return;
            const manifest = await manifestRes.json();

            // Fetch all chunks
            const allCommits: ProcessedCommit[] = [];
            for (let i = 0; i < manifest.total_chunks; i++) {
                const chunkRes = await fetch(apiUrl(`/api/data/${repoId}/chunks/${i}`));
                if (chunkRes.ok) {
                    const chunk: CommitChunk = await chunkRes.json();
                    allCommits.push(...chunk.commits);
                }
            }

            // Initialize engine
            const { VisualizationEngine } = await import('@repo-viz/visual-engine');
            const engine = new VisualizationEngine({
                container: containerRef.current!,
                onTimeUpdate: (time: string, index: number, total: number) => {
                    setCurrentTime(time);
                    setCurrentIndex(index);
                    setTotalCommits(total);
                },
                onStatsUpdate: (files: number, users: number) => {
                    setActiveFiles(files);
                    setActiveUsers(users);
                },
            });

            engine.loadCommits(allCommits);
            engineRef.current = engine;
            setTotalCommits(allCommits.length);
            setLoaded(true);
        } catch (err) {
            console.error('Failed to load visualization data:', err);
        }
    }, [repoId]);

    useEffect(() => {
        if (repoStatus?.repo.status === 'complete') {
            loadData();
        }
        return () => {
            engineRef.current?.dispose();
        };
    }, [repoStatus?.repo.status, loadData]);

    const togglePlay = () => {
        if (!engineRef.current) return;
        if (playing) {
            engineRef.current.pause();
        } else {
            engineRef.current.play();
        }
        setPlaying(!playing);
    };

    const changeSpeed = (newSpeed: number) => {
        setSpeed(newSpeed);
        engineRef.current?.setSpeed(newSpeed);
    };

    const toggleCamera = () => {
        const newMode = cameraMode === 'overview' ? 'track' : 'overview';
        setCameraMode(newMode);
        engineRef.current?.setCameraMode(newMode);
    };

    const seekBackward = () => {
        const newIdx = Math.max(0, currentIndex - Math.floor(totalCommits * 0.05));
        engineRef.current?.seekTo(newIdx);
    };

    const seekForward = () => {
        const newIdx = Math.min(totalCommits - 1, currentIndex + Math.floor(totalCommits * 0.05));
        engineRef.current?.seekTo(newIdx);
    };

    const formatDate = (timestamp: string) => {
        if (!timestamp) return '';
        try {
            return new Date(timestamp).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
            });
        } catch {
            return '';
        }
    };

    if (!repoId) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <p className="text-muted-foreground">No repository ID specified.</p>
            </div>
        );
    }

    // Processing state
    const isProcessing = repoStatus?.repo.status === 'processing' || repoStatus?.repo.status === 'pending';
    const hasError = repoStatus?.repo.status === 'error';

    return (
        <div className="relative w-full h-screen bg-background overflow-hidden">
            {/* Three.js container */}
            <div ref={containerRef} className="absolute inset-0 viz-canvas" />

            {/* Loading / Processing overlay */}
            <AnimatePresence>
                {(statusLoading || isProcessing) && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="absolute inset-0 flex items-center justify-center bg-background/90 z-20"
                    >
                        <div className="text-center">
                            <Loader2 className="w-12 h-12 text-neon-cyan animate-spin mx-auto mb-6" />
                            <h2 className="text-2xl font-bold mb-2">
                                {statusLoading ? 'Loading...' : 'Processing Repository'}
                            </h2>
                            {repoStatus?.job && (
                                <div className="space-y-3 mt-4">
                                    <p className="text-muted-foreground">
                                        {repoStatus.job.total_commits_fetched} commits fetched
                                    </p>
                                    <div className="w-64 h-2 bg-muted rounded-full mx-auto overflow-hidden">
                                        <motion.div
                                            className="h-full bg-gradient-to-r from-neon-cyan to-neon-purple rounded-full"
                                            initial={{ width: 0 }}
                                            animate={{ width: `${repoStatus.job.progress}%` }}
                                            transition={{ duration: 0.5 }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Error overlay */}
            {hasError && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/90 z-20">
                    <div className="text-center">
                        <AlertCircle className="w-12 h-12 text-neon-pink mx-auto mb-4" />
                        <h2 className="text-2xl font-bold mb-2">Processing Failed</h2>
                        <p className="text-muted-foreground">
                            {repoStatus?.job?.error_message || 'An unknown error occurred'}
                        </p>
                    </div>
                </div>
            )}

            {/* HUD — Top bar */}
            {loaded && (
                <motion.div
                    initial={{ y: -50, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between"
                >
                    <div className="glass rounded-xl px-4 py-2 flex items-center gap-4">
                        <span className="text-sm font-mono text-neon-cyan">
                            {repoStatus?.repo.full_name}
                        </span>
                        <div className="w-px h-4 bg-border" />
                        <span className="text-sm text-muted-foreground">
                            {formatDate(currentTime)}
                        </span>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="glass rounded-xl px-3 py-2 flex items-center gap-2">
                            <FileCode className="w-3.5 h-3.5 text-neon-green" />
                            <span className="text-xs font-mono">{activeFiles}</span>
                        </div>
                        <div className="glass rounded-xl px-3 py-2 flex items-center gap-2">
                            <Users className="w-3.5 h-3.5 text-neon-purple" />
                            <span className="text-xs font-mono">{activeUsers}</span>
                        </div>
                    </div>
                </motion.div>
            )}

            {/* HUD — Bottom controls */}
            {loaded && (
                <motion.div
                    initial={{ y: 50, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.5 }}
                    className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10"
                >
                    <div className="glass rounded-2xl px-6 py-3 flex items-center gap-4">
                        {/* Timeline progress */}
                        <div className="w-48 relative">
                            <input
                                type="range"
                                min={0}
                                max={totalCommits - 1}
                                value={currentIndex}
                                onChange={(e) => engineRef.current?.seekTo(parseInt(e.target.value))}
                                className="w-full h-1 bg-muted rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-neon-cyan [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(0,245,255,0.6)]"
                            />
                            <div className="text-[10px] text-muted-foreground mt-1 text-center font-mono">
                                {currentIndex} / {totalCommits}
                            </div>
                        </div>

                        <div className="w-px h-8 bg-border" />

                        {/* Playback controls */}
                        <button onClick={seekBackward} className="p-1.5 hover:text-neon-cyan transition-colors">
                            <SkipBack className="w-4 h-4" />
                        </button>
                        <button
                            onClick={togglePlay}
                            className="p-2.5 rounded-full bg-gradient-to-r from-neon-cyan to-neon-purple hover:opacity-90 transition-opacity"
                        >
                            {playing ? (
                                <Pause className="w-4 h-4 text-background" />
                            ) : (
                                <Play className="w-4 h-4 text-background" />
                            )}
                        </button>
                        <button onClick={seekForward} className="p-1.5 hover:text-neon-cyan transition-colors">
                            <SkipForward className="w-4 h-4" />
                        </button>

                        <div className="w-px h-8 bg-border" />

                        {/* Speed control */}
                        <div className="flex items-center gap-2">
                            <Gauge className="w-3.5 h-3.5 text-muted-foreground" />
                            <div className="flex gap-1">
                                {[0.2, 0.5, 1, 2, 5].map((s) => (
                                    <button
                                        key={s}
                                        onClick={() => changeSpeed(s)}
                                        className={`px-2 py-0.5 text-[10px] font-mono rounded ${speed === s
                                            ? 'bg-neon-cyan/20 text-neon-cyan'
                                            : 'text-muted-foreground hover:text-foreground'
                                            } transition-colors`}
                                    >
                                        {s} d/s
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="w-px h-8 bg-border" />

                        {/* Camera mode */}
                        <button
                            onClick={toggleCamera}
                            className={`p-1.5 rounded-lg transition-colors ${cameraMode === 'track' ? 'text-neon-cyan bg-neon-cyan/10' : 'text-muted-foreground hover:text-foreground'
                                }`}
                            title={cameraMode === 'overview' ? 'Switch to tracking' : 'Switch to overview'}
                        >
                            <Camera className="w-4 h-4" />
                        </button>
                    </div>
                </motion.div>
            )}
        </div>
    );
}

export default function VisualizePage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="w-10 h-10 text-neon-cyan animate-spin" />
            </div>
        }>
            <VisualizeContent />
        </Suspense>
    );
}
