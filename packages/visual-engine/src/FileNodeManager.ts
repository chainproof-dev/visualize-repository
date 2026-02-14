/**
 * FileNodeManager — File visualization with Gource-accurate lifecycle
 * Port of Gource's RFile (file.cpp):
 * - Files positioned relative to parent directory (absolutePos = pos + dir.pos)
 * - Destination-based movement with speed-capped acceleration
 * - Touch/fade lifecycle: glow on change, fade after idle time
 * - Colour lerp from touchColour → fileColour over 1 second
 * - Deterministic color-by-extension hashing
 * - InstancedMesh for performance (batched draw calls)
 */

import * as THREE from 'three';
import type { DirTreeManager, DirNode, FileDest } from './DirTreeManager';

// ── Gource constants (from file.cpp) ────────────────────────────────────────
const FILE_DIAMETER = 8.0;
const FILE_SIZE = FILE_DIAMETER * 1.05;
const FILE_SPEED = 5.0;
const FILE_IDLE_TIME = 6.0;   // seconds before fade starts
const FADE_DURATION = 1.5;   // seconds for full fade-out
const TOUCH_COLOUR_TIME = 1.0;  // seconds for colour lerp

// ── Deterministic colour hash (port of Gource colourHash) ───────────────────
function colourHash(str: string): THREE.Color {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
        hash |= 0;
    }
    // Generate a vibrant colour from hash using HSL
    const h = ((hash & 0xFFFF) % 360) / 360;
    const s = 0.55 + ((hash >>> 16) & 0xFF) / 255 * 0.35; // 0.55-0.9
    const l = 0.45 + ((hash >>> 24) & 0xFF) / 255 * 0.2;  // 0.45-0.65
    return new THREE.Color().setHSL(h, s, l);
}

// Status → touch colour mapping
const TOUCH_COLOURS: Record<string, THREE.Color> = {
    A: new THREE.Color(0x30d158), // green — added
    M: new THREE.Color(0x00f5ff), // cyan — modified
    D: new THREE.Color(0xff2d55), // red — deleted
    R: new THREE.Color(0xbf5af2), // purple — renamed
};

interface FileNode {
    path: string;
    extension: string;
    dirPath: string;

    // Relative position (within parent dir's coordinate space)
    rx: number;
    ry: number;

    // Destination (from concentric ring calc)
    destX: number;
    destY: number;
    destDistance: number;

    // Colour state
    fileColour: THREE.Color;
    touchColour: THREE.Color;

    // Lifecycle
    elapsed: number;
    lastAction: number;
    fadeStart: number;     // -1 = not fading
    removing: boolean;
    expired: boolean;
    hidden: boolean;

    // THREE objects
    mesh: THREE.Mesh;
}

export class FileNodeManager {
    private scene: THREE.Scene;
    private dirTree: DirTreeManager;
    private files: Map<string, FileNode> = new Map();
    private group: THREE.Group;

    // Shared geometry for all files
    private fileGeometry: THREE.SphereGeometry;

    constructor(scene: THREE.Scene, dirTree: DirTreeManager) {
        this.scene = scene;
        this.dirTree = dirTree;
        this.group = new THREE.Group();
        scene.add(this.group);
        this.fileGeometry = new THREE.SphereGeometry(FILE_SIZE * 0.5, 10, 10);
    }

    addOrUpdateFile(
        path: string,
        status: string,
        author: { name: string },
        instant: boolean = false,
    ): void {
        let node = this.files.get(path);

        if (!node) {
            const ext = path.split('.').pop()?.toLowerCase() || '';
            const fileColour = colourHash(ext || path);

            const material = new THREE.MeshPhongMaterial({
                color: fileColour,
                emissive: TOUCH_COLOURS[status] || TOUCH_COLOURS.M,
                emissiveIntensity: 0.6,
                transparent: true,
                opacity: 0.9,
            });

            const mesh = new THREE.Mesh(this.fileGeometry, material);
            mesh.scale.setScalar(1);
            this.group.add(mesh);

            // Get directory path for this file
            const parts = path.split('/');
            parts.pop();
            const dirPath = (parts.length > 0 ? parts.join('/') : '') + '/';

            node = {
                path,
                extension: ext,
                dirPath,
                rx: 0,
                ry: 0,
                destX: 0,
                destY: 0,
                destDistance: FILE_DIAMETER,
                fileColour,
                touchColour: (TOUCH_COLOURS[status] || TOUCH_COLOURS.M).clone(),
                elapsed: 0,
                lastAction: 0,
                fadeStart: -1,
                removing: false,
                expired: false,
                hidden: false,
                mesh,
            };

            this.files.set(path, node);
        }

        // ── Touch — port of file.cpp touch() ──
        this.touchFile(node, status);
    }

    private touchFile(node: FileNode, status: string): void {
        node.fadeStart = -1;
        node.removing = false;
        node.lastAction = node.elapsed;
        node.touchColour.copy(TOUCH_COLOURS[status] || TOUCH_COLOURS.M);
        node.hidden = false;
        node.expired = false;
    }

    removeFile(path: string): void {
        const node = this.files.get(path);
        if (node) {
            node.removing = true;
            node.fadeStart = node.elapsed;
        }
    }

    /**
     * Main update loop — port of file.cpp logic()
     */
    update(dt: number): void {
        // Get file destinations from the dir tree
        const destCache = new Map<string, Map<string, FileDest>>();

        const toRemove: string[] = [];

        for (const [path, node] of this.files) {
            node.elapsed += dt;

            // ── Get parent dir ──
            const dirNode = this.dirTree.getNodeForFile(path);
            if (!dirNode) {
                toRemove.push(path);
                continue;
            }

            // ── Calculate destinations (cached per dir) ──
            let dests = destCache.get(node.dirPath);
            if (!dests) {
                dests = this.dirTree.getFileDestinations(dirNode);
                destCache.set(node.dirPath, dests);
            }
            const dest = dests.get(path);
            if (dest) {
                node.destX = dest.dir.x;
                node.destY = dest.dir.y;
                node.destDistance = dest.distance;
            }

            // ── Movement — port of file.cpp logic() ──
            const destPosX = node.destX * node.destDistance;
            const destPosY = node.destY * node.destDistance;

            let accelX = destPosX - node.rx;
            let accelY = destPosY - node.ry;

            let ax = accelX * FILE_SPEED * dt;
            let ay = accelY * FILE_SPEED * dt;

            // Speed cap: don't overshoot
            const accelLen2 = ax * ax + ay * ay;
            const targetLen2 = accelX * accelX + accelY * accelY;
            if (accelLen2 > targetLen2) {
                ax = accelX;
                ay = accelY;
            }

            node.rx += ax;
            node.ry += ay;

            // ── Absolute position = dir position + relative position ──
            const absX = dirNode.px + node.rx;
            const absY = dirNode.py + node.ry;
            node.mesh.position.set(absX, absY, 0);

            // ── Idle fade (port of file.cpp) ──
            if (node.fadeStart < 0 && !node.removing) {
                const idleTime = node.elapsed - node.lastAction;
                if (idleTime > FILE_IDLE_TIME) {
                    node.fadeStart = node.elapsed;
                }
            }

            // ── Alpha & colour ──
            const mat = node.mesh.material as THREE.MeshPhongMaterial;

            // Colour lerp: touchColour → fileColour over TOUCH_COLOUR_TIME
            const lc = Math.min(1, node.elapsed - node.lastAction);
            const r = node.touchColour.r * (1 - lc) + node.fileColour.r * lc;
            const g = node.touchColour.g * (1 - lc) + node.fileColour.g * lc;
            const b = node.touchColour.b * (1 - lc) + node.fileColour.b * lc;
            mat.color.setRGB(r, g, b);

            // Emissive glow on touch
            const emissiveStrength = Math.max(0, 1 - lc) * 0.7;
            mat.emissive.copy(node.touchColour);
            mat.emissiveIntensity = emissiveStrength;

            // Alpha
            let alpha = 1;
            if (node.fadeStart >= 0) {
                alpha = 1 - Math.min(1, (node.elapsed - node.fadeStart) / FADE_DURATION);
            }
            mat.opacity = Math.max(0, alpha * 0.9);

            // ── Expiry (fully faded) ──
            if (node.fadeStart >= 0 && !node.expired && (node.elapsed - node.fadeStart) >= FADE_DURATION) {
                node.expired = true;
                toRemove.push(path);
            }
        }

        // ── Remove expired files ──
        for (const path of toRemove) {
            const node = this.files.get(path);
            if (node) {
                this.group.remove(node.mesh);
                (node.mesh.material as THREE.Material).dispose();
                this.files.delete(path);
            }
        }
    }

    getActiveCenter(): THREE.Vector3 {
        const center = new THREE.Vector3();
        let count = 0;
        for (const node of this.files.values()) {
            if (node.fadeStart < 0 || (node.elapsed - node.fadeStart) < FADE_DURATION * 0.5) {
                center.x += node.mesh.position.x;
                center.y += node.mesh.position.y;
                count++;
            }
        }
        if (count > 0) { center.x /= count; center.y /= count; }
        return center;
    }

    getActiveCount(): number {
        let count = 0;
        for (const node of this.files.values()) {
            if (!node.expired) count++;
        }
        return count;
    }

    /** Get position of a file for user→file beam drawing */
    getFilePosition(path: string): THREE.Vector3 | null {
        const node = this.files.get(path);
        return node ? node.mesh.position.clone() : null;
    }

    reset(): void {
        for (const node of this.files.values()) {
            this.group.remove(node.mesh);
            (node.mesh.material as THREE.Material).dispose();
        }
        this.files.clear();
    }

    dispose(): void {
        this.reset();
        this.fileGeometry.dispose();
        this.scene.remove(this.group);
    }
}
