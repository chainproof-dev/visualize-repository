'use client';

import { useRef, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Play, Pause, SkipForward, SkipBack, Gauge, Camera,
    Users, FileCode, ArrowLeft
} from 'lucide-react';
import type { ProcessedCommit } from '@repo-viz/core-types';
import { LogDropZone } from '@/components/LogDropZone';

export default function LocalVisualizePage() {
    const router = useRouter();
    const containerRef = useRef<HTMLDivElement>(null);
    const engineRef = useRef<any>(null);

    const [commits, setCommits] = useState<ProcessedCommit[] | null>(null);
    const [playing, setPlaying] = useState(false);
    const [speed, setSpeed] = useState(0.2); // days per second
    const [currentIndex, setCurrentIndex] = useState(0);
    const [currentTime, setCurrentTime] = useState('');
    const [activeFiles, setActiveFiles] = useState(0);
    const [activeUsers, setActiveUsers] = useState(0);
    const [cameraMode, setCameraMode] = useState<'overview' | 'track'>('overview');

    // Stats
    const [totalAdded, setTotalAdded] = useState(0);
    const [totalDeleted, setTotalDeleted] = useState(0);

    const handleLoad = (loadedCommits: ProcessedCommit[]) => {
        setCommits(loadedCommits);
        setTotalAdded(loadedCommits.reduce((acc, c) => acc + c.stats.additions, 0));
        setTotalDeleted(loadedCommits.reduce((acc, c) => acc + c.stats.deletions, 0));
    };

    useEffect(() => {
        if (!commits || !containerRef.current) return;

        // Dynamically load engine to avoid SSR issues with Three.js
        import('@repo-viz/visual-engine').then(({ VisualizationEngine }) => {
            const engine = new VisualizationEngine({
                container: containerRef.current!,
                onTimeUpdate: (time: string, index: number, total: number) => {
                    setCurrentTime(time);
                    setCurrentIndex(index);
                },
                onStatsUpdate: (files: number, users: number) => {
                    setActiveFiles(files);
                    setActiveUsers(users);
                },
            });

            engine.loadCommits(commits);
            engineRef.current = engine;

            // Start playing automatically
            engine.play();
            setPlaying(true);
        });

        return () => {
            if (engineRef.current) {
                engineRef.current.dispose();
            }
        };
    }, [commits]);

    const togglePlay = () => {
        if (!engineRef.current) return;
        if (playing) engineRef.current.pause();
        else engineRef.current.play();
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
        if (!commits) return;
        const newIdx = Math.max(0, currentIndex - Math.floor(commits.length * 0.05));
        engineRef.current?.seekTo(newIdx);
    };

    const seekForward = () => {
        if (!commits) return;
        const newIdx = Math.min(commits.length - 1, currentIndex + Math.floor(commits.length * 0.05));
        engineRef.current?.seekTo(newIdx);
    };

    const formatDate = (timestamp: string) => {
        if (!timestamp) return '';
        try {
            return new Date(timestamp).toLocaleDateString('en-US', {
                year: 'numeric', month: 'short', day: 'numeric'
            });
        } catch { return ''; }
    };

    if (!commits) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4 relative">
                <button
                    onClick={() => router.push('/')}
                    className="absolute top-8 left-8 flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors"
                >
                    <ArrowLeft className="w-5 h-5" />
                    Back to Home
                </button>

                <h1 className="text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-neon-cyan to-neon-purple mb-8">
                    Local Log Visualizer
                </h1>

                <div className="w-full max-w-2xl">
                    <LogDropZone onLoad={handleLoad} />
                </div>
            </div>
        );
    }

    return (
        <div className="relative w-full h-screen bg-background overflow-hidden">
            {/* Three.js container */}
            <div ref={containerRef} className="absolute inset-0 viz-canvas" />

            {/* HUD — Top bar */}
            <motion.div
                initial={{ y: -50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="absolute top-4 left-4 right-4 z-10 flex items-center justify-between"
            >
                <div className="glass rounded-xl px-4 py-2 flex items-center gap-4">
                    <button onClick={() => window.location.reload()} className="hover:text-neon-cyan">
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <span className="text-sm font-mono text-neon-cyan">Local Log</span>
                    <div className="w-px h-4 bg-border" />
                    <span className="text-sm text-muted-foreground">{formatDate(currentTime)}</span>
                </div>

                <div className="flex items-center gap-3">
                    {/* Stats Panel V1.1 */}
                    <div className="glass rounded-xl px-3 py-2 flex items-center gap-3 mr-2">
                        <div className="flex items-center gap-1.5 text-neon-green">
                            <span className="text-xs">+{totalAdded.toLocaleString()}</span>
                        </div>
                        <div className="w-px h-3 bg-border" />
                        <div className="flex items-center gap-1.5 text-neon-pink">
                            <span className="text-xs">-{totalDeleted.toLocaleString()}</span>
                        </div>
                    </div>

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

            {/* HUD — Bottom controls */}
            <motion.div
                initial={{ y: 50, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 z-10"
            >
                <div className="glass rounded-2xl px-6 py-3 flex items-center gap-4">
                    {/* Timeline progress */}
                    <div className="w-48 relative">
                        <input
                            type="range"
                            min={0}
                            max={commits.length - 1}
                            value={currentIndex}
                            onChange={(e) => engineRef.current?.seekTo(parseInt(e.target.value))}
                            className="w-full h-1 bg-muted rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:bg-neon-cyan [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:shadow-[0_0_8px_rgba(0,245,255,0.6)]"
                        />
                        <div className="text-[10px] text-muted-foreground mt-1 text-center font-mono">
                            {currentIndex} / {commits.length}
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
                        {playing ? <Pause className="w-4 h-4 text-background" /> : <Play className="w-4 h-4 text-background" />}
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
                        className={`p-1.5 rounded-lg transition-colors ${cameraMode === 'track' ? 'text-neon-cyan bg-neon-cyan/10' : 'text-muted-foreground hover:text-foreground'}`}
                        title={cameraMode === 'overview' ? 'Switch to tracking' : 'Switch to overview'}
                    >
                        <Camera className="w-4 h-4" />
                    </button>
                </div>
            </motion.div>
        </div>
    );
}
