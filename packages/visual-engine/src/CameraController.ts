/**
 * CameraController — Bounds-based auto-framing camera
 * Port of Gource's ZoomCamera:
 * - Overview mode: auto-frames all visible nodes with padding
 * - Track mode: follows active centre with smooth interpolation
 * - Scroll wheel zoom, mouse drag pan
 * - Smooth lerp with proper speed constants
 */

import * as THREE from 'three';

export class CameraController {
    private camera: THREE.PerspectiveCamera;
    private domElement: HTMLElement;

    private mode: 'overview' | 'track' = 'overview';

    // Camera state
    private targetPos: THREE.Vector3 = new THREE.Vector3(0, 0, 300);
    private targetLookAt: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    private currentLookAt: THREE.Vector3 = new THREE.Vector3(0, 0, 0);
    private zoomLevel: number = 300;

    // Interaction
    private isDragging: boolean = false;
    private dragStart: THREE.Vector2 = new THREE.Vector2();
    private panOffset: THREE.Vector2 = new THREE.Vector2();
    private manualZoom: boolean = false;

    // Constraints
    private readonly MIN_ZOOM = 30;
    private readonly MAX_ZOOM = 2000;
    private readonly PADDING = 1.3;  // Extra space around bounds
    private readonly LERP_POSITION = 0.06;
    private readonly LERP_LOOKAT = 0.04;

    constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
        this.camera = camera;
        this.domElement = domElement;

        domElement.addEventListener('mousedown', this.onMouseDown);
        domElement.addEventListener('mousemove', this.onMouseMove);
        domElement.addEventListener('mouseup', this.onMouseUp);
        domElement.addEventListener('mouseleave', this.onMouseUp);
        domElement.addEventListener('wheel', this.onWheel, { passive: false });
        domElement.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    setMode(mode: 'overview' | 'track'): void {
        this.mode = mode;
        if (mode === 'overview') {
            this.panOffset.set(0, 0);
            this.manualZoom = false;
        }
    }

    /**
     * Update camera position based on scene bounds and active centre.
     */
    update(
        dt: number,
        sceneBounds: { minX: number; maxX: number; minY: number; maxY: number },
        activeCenter?: THREE.Vector3,
    ): void {
        if (this.mode === 'overview') {
            this.updateOverview(dt, sceneBounds);
        } else if (this.mode === 'track' && activeCenter) {
            this.updateTrack(dt, activeCenter);
        }

        // Smooth camera movement
        this.camera.position.lerp(this.targetPos, this.LERP_POSITION);
        this.currentLookAt.lerp(this.targetLookAt, this.LERP_LOOKAT);
        this.camera.lookAt(this.currentLookAt);
    }

    /**
     * Overview mode — auto-frame all visible nodes
     * Calculates the required Z distance to fit the scene bounds in the frustum
     */
    private updateOverview(dt: number, bounds: { minX: number; maxX: number; minY: number; maxY: number }): void {
        const cx = (bounds.minX + bounds.maxX) / 2 + this.panOffset.x;
        const cy = (bounds.minY + bounds.maxY) / 2 + this.panOffset.y;

        this.targetLookAt.set(cx, cy, 0);

        if (!this.manualZoom) {
            // Calculate Z distance to fit bounds
            const sceneWidth = (bounds.maxX - bounds.minX) * this.PADDING;
            const sceneHeight = (bounds.maxY - bounds.minY) * this.PADDING;

            const fov = this.camera.fov * (Math.PI / 180);
            const aspect = this.camera.aspect;

            // Distance needed to fit height
            const distForHeight = sceneHeight / (2 * Math.tan(fov / 2));
            // Distance needed to fit width
            const distForWidth = sceneWidth / (2 * Math.tan(fov / 2) * aspect);

            const autoZoom = Math.max(this.MIN_ZOOM, Math.min(this.MAX_ZOOM, Math.max(distForHeight, distForWidth)));
            this.zoomLevel += (autoZoom - this.zoomLevel) * 0.02; // Slow zoom transition
        }

        this.targetPos.set(cx, cy, Math.max(this.MIN_ZOOM, this.zoomLevel));
    }

    /**
     * Track mode — follow active centre
     */
    private updateTrack(dt: number, activeCenter: THREE.Vector3): void {
        const tx = activeCenter.x + this.panOffset.x;
        const ty = activeCenter.y + this.panOffset.y;

        this.targetLookAt.set(tx, ty, 0);
        this.targetPos.set(tx, ty, this.zoomLevel);
    }

    // ── Mouse Interaction ──

    private onMouseDown = (e: MouseEvent): void => {
        if (e.button === 0) { // Left click = drag pan
            this.isDragging = true;
            this.dragStart.set(e.clientX, e.clientY);
        }
    };

    private onMouseMove = (e: MouseEvent): void => {
        if (!this.isDragging) return;
        const dx = e.clientX - this.dragStart.x;
        const dy = e.clientY - this.dragStart.y;

        const scale = this.zoomLevel / 500;
        this.panOffset.x -= dx * scale;
        this.panOffset.y += dy * scale;

        this.dragStart.set(e.clientX, e.clientY);
    };

    private onMouseUp = (): void => {
        this.isDragging = false;
    };

    private onWheel = (e: WheelEvent): void => {
        e.preventDefault();
        this.manualZoom = true;

        // Multiplicative zoom like Gource (1.1x per step)
        const delta = e.deltaY > 0 ? 1.1 : 1 / 1.1;
        this.zoomLevel = Math.max(this.MIN_ZOOM, Math.min(this.MAX_ZOOM, this.zoomLevel * delta));
    };

    dispose(): void {
        this.domElement.removeEventListener('mousedown', this.onMouseDown);
        this.domElement.removeEventListener('mousemove', this.onMouseMove);
        this.domElement.removeEventListener('mouseup', this.onMouseUp);
        this.domElement.removeEventListener('mouseleave', this.onMouseUp);
        this.domElement.removeEventListener('wheel', this.onWheel);
    }
}
