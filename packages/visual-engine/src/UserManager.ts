/**
 * UserManager — Contributor avatars with action beams
 * Port of Gource's RUser / Pawn:
 * - Users appear at the centre of active dirs, move toward files they modify
 * - Animated action beams connect user → each modified file
 * - Fade out after inactivity timeout
 * - Name labels shown briefly on action
 */

import * as THREE from 'three';
import type { CommitFile } from '@repo-viz/core-types';
import type { FileNodeManager } from './FileNodeManager';

const USER_SIZE = 5;
const USER_SPEED = 3.0;
const INACTIVITY_TIME = 8.0;   // seconds before user fades
const FADE_DURATION = 2.0;   // seconds for full fade-out
const BEAM_DURATION = 1.5;   // seconds for action beam visibility
const NAME_SHOW_TIME = 3.0;   // seconds to show name label

interface ActionBeam {
    line: THREE.Line;
    age: number;
    maxAge: number;
}

interface UserNode {
    name: string;
    login: string | null;
    avatar_url: string | null;

    // Position
    px: number;
    py: number;
    targetX: number;
    targetY: number;

    // State
    elapsed: number;
    lastAction: number;
    fadeStart: number;
    colour: THREE.Color;
    active: boolean;

    // THREE objects
    mesh: THREE.Mesh;
    label: THREE.Sprite | null;
    nameShowUntil: number;

    // Action beams
    beams: ActionBeam[];
}

// Generate a consistent color for a username
function userColour(name: string): THREE.Color {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
        hash = name.charCodeAt(i) + ((hash << 5) - hash);
        hash |= 0;
    }
    const h = ((hash & 0xFFFF) % 360) / 360;
    return new THREE.Color().setHSL(h, 0.7, 0.6);
}

export class UserManager {
    private scene: THREE.Scene;
    private fileNodes: FileNodeManager | null = null;  // set after construction
    private users: Map<string, UserNode> = new Map();
    private group: THREE.Group;
    private beamGroup: THREE.Group;
    private labelGroup: THREE.Group;

    // Shared geometry
    private userGeometry: THREE.CircleGeometry;

    constructor(scene: THREE.Scene) {
        this.scene = scene;
        this.group = new THREE.Group();
        this.beamGroup = new THREE.Group();
        this.labelGroup = new THREE.Group();
        scene.add(this.group);
        scene.add(this.beamGroup);
        scene.add(this.labelGroup);

        this.userGeometry = new THREE.CircleGeometry(USER_SIZE, 24);
    }

    /** Must be called after FileNodeManager is created */
    setFileNodeManager(fileNodes: FileNodeManager): void {
        this.fileNodes = fileNodes;
    }

    addAction(
        author: { name: string; login: string | null; avatar_url: string | null },
        files: CommitFile[],
        instant: boolean = false,
    ): void {
        let user = this.users.get(author.name);

        if (!user) {
            user = this.createUser(author);
        }

        // Reactivate
        user.lastAction = user.elapsed;
        user.fadeStart = -1;
        user.active = true;
        user.nameShowUntil = user.elapsed + NAME_SHOW_TIME;

        // Calculate target position: weighted average of file positions
        let sumX = 0, sumY = 0, count = 0;
        for (const file of files) {
            if (!this.fileNodes) break;
            const pos = this.fileNodes.getFilePosition(file.path);
            if (pos) {
                sumX += pos.x;
                sumY += pos.y;
                count++;
            }
        }

        if (count > 0) {
            // Target is near the files but offset slightly so user doesn't overlap
            user.targetX = sumX / count;
            user.targetY = sumY / count + USER_SIZE * 2;
        }

        if (instant) {
            user.px = user.targetX;
            user.py = user.targetY;
            user.mesh.position.set(user.px, user.py, 1);
        }

        // Create action beams to each file
        if (!instant) {
            this.createActionBeams(user, files);
        }
    }

    private createUser(author: { name: string; login: string | null; avatar_url: string | null }): UserNode {
        const colour = userColour(author.name);

        const material = new THREE.MeshBasicMaterial({
            color: colour,
            transparent: true,
            opacity: 0.95,
            side: THREE.DoubleSide,
        });

        const mesh = new THREE.Mesh(this.userGeometry, material);
        mesh.position.set(0, 0, 1); // z=1 so users are in front of files
        this.group.add(mesh);

        // Name label
        const label = this.createLabel(author.name, colour);
        this.labelGroup.add(label);

        const user: UserNode = {
            name: author.name,
            login: author.login,
            avatar_url: author.avatar_url,
            px: 0, py: 0,
            targetX: 0, targetY: 0,
            elapsed: 0,
            lastAction: 0,
            fadeStart: -1,
            colour,
            active: true,
            mesh,
            label,
            nameShowUntil: NAME_SHOW_TIME,
            beams: [],
        };

        this.users.set(author.name, user);
        return user;
    }

    private createLabel(name: string, colour: THREE.Color): THREE.Sprite {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d')!;

        canvas.width = 256;
        canvas.height = 64;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = 'bold 28px Inter, system-ui, sans-serif';
        ctx.fillStyle = `rgb(${Math.floor(colour.r * 255)}, ${Math.floor(colour.g * 255)}, ${Math.floor(colour.b * 255)})`;
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetX = 1;
        ctx.shadowOffsetY = 1;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name.substring(0, 20), 128, 32);

        const texture = new THREE.CanvasTexture(canvas);
        texture.needsUpdate = true;
        const spriteMaterial = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            opacity: 0,
            depthWrite: false,
        });
        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.scale.set(30, 7.5, 1);
        return sprite;
    }

    private createActionBeams(user: UserNode, files: CommitFile[]): void {
        if (!this.fileNodes) return;

        for (const file of files) {
            const filePos = this.fileNodes.getFilePosition(file.path);
            if (!filePos) continue;

            const beamColour = file.status === 'A' ? 0x30d158 :
                file.status === 'D' ? 0xff2d55 :
                    file.status === 'M' ? 0x00f5ff : 0xbf5af2;

            const points = [
                new THREE.Vector3(user.px, user.py, 1),
                filePos.clone(),
            ];
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            const material = new THREE.LineBasicMaterial({
                color: beamColour,
                transparent: true,
                opacity: 0.8,
                linewidth: 1,
            });
            const line = new THREE.Line(geometry, material);
            this.beamGroup.add(line);

            user.beams.push({
                line,
                age: 0,
                maxAge: BEAM_DURATION,
            });
        }
    }

    update(dt: number): void {
        const toRemove: string[] = [];

        for (const [name, user] of this.users) {
            user.elapsed += dt;

            // ── Movement toward target ──
            const dx = user.targetX - user.px;
            const dy = user.targetY - user.py;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > 0.5) {
                const moveAmt = Math.min(dist, USER_SPEED * dt * 60);
                user.px += (dx / dist) * moveAmt;
                user.py += (dy / dist) * moveAmt;
            }
            user.mesh.position.set(user.px, user.py, 1);

            // Label position
            if (user.label) {
                user.label.position.set(user.px, user.py + USER_SIZE + 4, 1);
                const showLabel = user.elapsed < user.nameShowUntil;
                const labelAlpha = showLabel ? Math.min(1, (user.nameShowUntil - user.elapsed) / 0.5) : 0;
                (user.label.material as THREE.SpriteMaterial).opacity = labelAlpha;
            }

            // ── Inactivity fade ──
            if (user.fadeStart < 0 && (user.elapsed - user.lastAction) > INACTIVITY_TIME) {
                user.fadeStart = user.elapsed;
            }

            // Alpha
            let alpha = 1;
            if (user.fadeStart >= 0) {
                alpha = 1 - Math.min(1, (user.elapsed - user.fadeStart) / FADE_DURATION);
            }
            (user.mesh.material as THREE.MeshBasicMaterial).opacity = alpha * 0.95;

            // Full fade — remove user
            if (user.fadeStart >= 0 && alpha <= 0) {
                toRemove.push(name);
                continue;
            }

            // ── Update action beams ──
            const beamsToRemove: ActionBeam[] = [];
            for (const beam of user.beams) {
                beam.age += dt;
                if (beam.age >= beam.maxAge) {
                    beamsToRemove.push(beam);
                    continue;
                }

                // Update beam start to follow user position
                const positions = beam.line.geometry.attributes.position;
                if (positions) {
                    (positions as THREE.BufferAttribute).setXYZ(0, user.px, user.py, 1);
                    positions.needsUpdate = true;
                }

                // Fade beam
                const beamAlpha = 1 - (beam.age / beam.maxAge);
                (beam.line.material as THREE.LineBasicMaterial).opacity = beamAlpha * 0.8;
            }

            // Remove expired beams
            for (const beam of beamsToRemove) {
                this.beamGroup.remove(beam.line);
                beam.line.geometry.dispose();
                (beam.line.material as THREE.Material).dispose();
                const idx = user.beams.indexOf(beam);
                if (idx >= 0) user.beams.splice(idx, 1);
            }
        }

        // Remove fully faded users
        for (const name of toRemove) {
            const user = this.users.get(name);
            if (user) {
                this.group.remove(user.mesh);
                (user.mesh.material as THREE.Material).dispose();
                if (user.label) {
                    this.labelGroup.remove(user.label);
                    (user.label.material as THREE.SpriteMaterial).map?.dispose();
                    (user.label.material as THREE.Material).dispose();
                }
                for (const beam of user.beams) {
                    this.beamGroup.remove(beam.line);
                    beam.line.geometry.dispose();
                    (beam.line.material as THREE.Material).dispose();
                }
                this.users.delete(name);
            }
        }
    }

    getActiveCount(): number {
        let count = 0;
        for (const user of this.users.values()) {
            if (user.fadeStart < 0 || (user.elapsed - user.fadeStart) < FADE_DURATION) count++;
        }
        return count;
    }

    reset(): void {
        for (const user of this.users.values()) {
            this.group.remove(user.mesh);
            (user.mesh.material as THREE.Material).dispose();
            if (user.label) {
                this.labelGroup.remove(user.label);
                (user.label.material as THREE.SpriteMaterial).map?.dispose();
                (user.label.material as THREE.Material).dispose();
            }
            for (const beam of user.beams) {
                this.beamGroup.remove(beam.line);
                beam.line.geometry.dispose();
                (beam.line.material as THREE.Material).dispose();
            }
        }
        this.users.clear();
    }

    dispose(): void {
        this.reset();
        this.userGeometry.dispose();
        this.scene.remove(this.group);
        this.scene.remove(this.beamGroup);
        this.scene.remove(this.labelGroup);
    }
}
