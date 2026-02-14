/**
 * VisualizationEngine — Main orchestrator
 * Port of Gource's main loop (gource.cpp):
 * - Time-based commit playback using daysPerSecond
 * - Physics dt capped at 1/60s
 * - Proper manager wiring: DirTree → FileNodes → Users → Camera
 * - Bounds-based camera auto-framing
 */

import * as THREE from 'three';
import type { ProcessedCommit } from '@repo-viz/core-types';
import { DirTreeManager } from './DirTreeManager';
import { FileNodeManager } from './FileNodeManager';
import { UserManager } from './UserManager';
import { CameraController } from './CameraController';

export interface EngineConfig {
    container: HTMLElement;
    onTimeUpdate?: (time: string, index: number, total: number) => void;
    onStatsUpdate?: (activeFiles: number, activeUsers: number) => void;
}

export interface PlaybackState {
    playing: boolean;
    speed: number;
    currentIndex: number;
    totalCommits: number;
    currentTime: string;
}

// ── Constants (from Gource's gource.cpp) ─────────────────────────────────────
const MAX_TICK_RATE = 1.0 / 60.0;  // cap physics at 60fps
const DAYS_PER_SECOND_DEFAULT = 0.2;

export class VisualizationEngine {
    private scene: THREE.Scene;
    private renderer: THREE.WebGLRenderer;
    private camera: THREE.PerspectiveCamera;
    private cameraController: CameraController;
    private dirTree: DirTreeManager;
    private fileNodes: FileNodeManager;
    private users: UserManager;

    private commits: ProcessedCommit[] = [];
    private currentIndex: number = 0;
    private playing: boolean = false;
    private daysPerSecond: number = DAYS_PER_SECOND_DEFAULT;
    private timeScale: number = 1.0;
    private clock: THREE.Clock;
    private animationFrameId: number = 0;
    private runtime: number = 0;

    // Time-based playback
    private currentSimTime: number = 0;  // Current simulation time (epoch seconds)
    private commitTimestamps: number[] = [];

    private config: EngineConfig;
    private disposed: boolean = false;

    // Background elements
    private starField: THREE.Points | null = null;

    constructor(config: EngineConfig) {
        this.config = config;
        this.clock = new THREE.Clock();

        // ── Scene ──
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x060a14);
        this.scene.fog = new THREE.FogExp2(0x060a14, 0.00015);

        // ── Camera ──
        const aspect = config.container.clientWidth / config.container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(60, aspect, 0.1, 10000);
        this.camera.position.set(0, 0, 300);

        // ── Renderer ──
        this.renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false,
            powerPreference: 'high-performance',
        });
        this.renderer.setSize(config.container.clientWidth, config.container.clientHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        config.container.appendChild(this.renderer.domElement);

        // ── Lighting ──
        const ambient = new THREE.AmbientLight(0x1a1a2e, 0.6);
        this.scene.add(ambient);

        const dirLight = new THREE.DirectionalLight(0xffffff, 0.3);
        dirLight.position.set(0, 0, 200);
        this.scene.add(dirLight);

        // ── Star field background ──
        this.createStarField();

        // ── Managers (order matters: DirTree first, then FileNodes needs DirTree, Users needs FileNodes) ──
        this.dirTree = new DirTreeManager(this.scene);
        this.fileNodes = new FileNodeManager(this.scene, this.dirTree);
        this.users = new UserManager(this.scene);
        this.users.setFileNodeManager(this.fileNodes);
        this.cameraController = new CameraController(this.camera, this.renderer.domElement);

        // ── Resize ──
        window.addEventListener('resize', this.handleResize);
    }

    private createStarField(): void {
        const starCount = 500;
        const positions = new Float32Array(starCount * 3);
        const colors = new Float32Array(starCount * 3);

        for (let i = 0; i < starCount; i++) {
            positions[i * 3] = (Math.random() - 0.5) * 4000;
            positions[i * 3 + 1] = (Math.random() - 0.5) * 4000;
            positions[i * 3 + 2] = -50 - Math.random() * 200;

            const brightness = 0.3 + Math.random() * 0.7;
            colors[i * 3] = brightness * 0.8;
            colors[i * 3 + 1] = brightness * 0.85;
            colors[i * 3 + 2] = brightness;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const material = new THREE.PointsMaterial({
            size: 1.5,
            vertexColors: true,
            transparent: true,
            opacity: 0.6,
            sizeAttenuation: true,
        });

        this.starField = new THREE.Points(geometry, material);
        this.scene.add(this.starField);
    }

    loadCommits(commits: ProcessedCommit[]): void {
        this.commits = commits;
        this.currentIndex = 0;
        this.runtime = 0;

        // Pre-compute timestamps in epoch seconds for time-based playback
        this.commitTimestamps = commits.map(c => new Date(c.timestamp).getTime() / 1000);

        // Set initial sim time to first commit
        if (this.commitTimestamps.length > 0) {
            this.currentSimTime = this.commitTimestamps[0];
        }
    }

    appendCommits(commits: ProcessedCommit[]): void {
        this.commits.push(...commits);
        const newTimestamps = commits.map(c => new Date(c.timestamp).getTime() / 1000);
        this.commitTimestamps.push(...newTimestamps);
    }

    play(): void {
        this.playing = true;
        if (!this.animationFrameId) {
            this.clock.start();
            this.animate();
        }
    }

    pause(): void {
        this.playing = false;
    }

    setSpeed(speed: number): void {
        this.daysPerSecond = Math.max(0.01, Math.min(30, speed));
    }

    seekTo(index: number): void {
        // Rebuild scene up to index
        this.dirTree.reset();
        this.fileNodes.reset();
        this.users.reset();

        const targetIndex = Math.min(index, this.commits.length - 1);
        for (let i = 0; i <= targetIndex; i++) {
            this.processCommit(this.commits[i], true);
        }
        this.currentIndex = targetIndex;
        if (this.commitTimestamps[targetIndex]) {
            this.currentSimTime = this.commitTimestamps[targetIndex];
        }
    }

    getState(): PlaybackState {
        return {
            playing: this.playing,
            speed: this.daysPerSecond,
            currentIndex: this.currentIndex,
            totalCommits: this.commits.length,
            currentTime: this.commits[this.currentIndex]?.timestamp || '',
        };
    }

    setCameraMode(mode: 'overview' | 'track'): void {
        this.cameraController.setMode(mode);
    }

    private processCommit(commit: ProcessedCommit, instant: boolean = false): void {
        for (const file of commit.files) {
            if (file.status === 'D') {
                this.fileNodes.removeFile(file.path);
                this.dirTree.removeFile(file.path);
            } else {
                this.dirTree.ensurePath(file.path);
                this.fileNodes.addOrUpdateFile(file.path, file.status, commit.author, instant);
            }
        }
        this.users.addAction(commit.author, commit.files, instant);
    }

    // ── Main Loop — port of Gource update() ──────────────────────────────────

    private animate = (): void => {
        if (this.disposed) return;
        this.animationFrameId = requestAnimationFrame(this.animate);

        const rawDt = this.clock.getDelta();
        const dt = Math.min(rawDt, MAX_TICK_RATE); // Cap physics dt

        // Apply time scale
        const scaledDt = dt * this.timeScale;
        if (this.playing) this.runtime += scaledDt;

        // ── Time-based commit playback ──
        if (this.playing && this.currentIndex < this.commits.length) {
            // Advance simulation clock by daysPerSecond * dt (in seconds)
            const secondsPerDay = 86400;
            this.currentSimTime += this.daysPerSecond * secondsPerDay * scaledDt;

            // Process all commits up to current sim time
            while (
                this.currentIndex < this.commits.length &&
                this.commitTimestamps[this.currentIndex] <= this.currentSimTime
            ) {
                this.processCommit(this.commits[this.currentIndex]);
                this.currentIndex++;

                this.config.onTimeUpdate?.(
                    this.commits[this.currentIndex - 1]?.timestamp || '',
                    this.currentIndex,
                    this.commits.length,
                );
            }

            // Auto-advance if no commits for a while (skip idle gaps)
            if (
                this.currentIndex < this.commits.length &&
                this.commitTimestamps[this.currentIndex] - this.currentSimTime > secondsPerDay * 2
            ) {
                // Jump closer to the next commit
                this.currentSimTime = this.commitTimestamps[this.currentIndex] - secondsPerDay * 0.5;
            }
        }

        // ── Update systems (order matters!) ──
        this.dirTree.update(scaledDt);
        this.fileNodes.update(scaledDt);
        this.users.update(scaledDt);

        // Camera with scene bounds
        const bounds = this.dirTree.getBounds();
        this.cameraController.update(scaledDt, bounds, this.fileNodes.getActiveCenter());

        // Stats callback
        this.config.onStatsUpdate?.(
            this.fileNodes.getActiveCount(),
            this.users.getActiveCount(),
        );

        // ── Render ──
        this.renderer.render(this.scene, this.camera);
    };

    private handleResize = (): void => {
        if (this.disposed || !this.config.container) return;
        const w = this.config.container.clientWidth;
        const h = this.config.container.clientHeight;
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    };

    dispose(): void {
        this.disposed = true;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
        }
        window.removeEventListener('resize', this.handleResize);

        this.dirTree.dispose();
        this.fileNodes.dispose();
        this.users.dispose();
        this.cameraController.dispose();

        if (this.starField) {
            this.scene.remove(this.starField);
            this.starField.geometry.dispose();
            (this.starField.material as THREE.Material).dispose();
        }

        this.renderer.dispose();
        if (this.config.container.contains(this.renderer.domElement)) {
            this.config.container.removeChild(this.renderer.domElement);
        }
    }
}
