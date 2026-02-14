/**
 * SplineEdge — Smooth bezier edges between directory nodes
 * Port of Gource's SplineEdge: cubic bezier with animated midpoint control point.
 */

import * as THREE from 'three';

export class SplineEdge {
    private curve: THREE.QuadraticBezierCurve3;
    private geometry: THREE.BufferGeometry;
    private material: THREE.LineBasicMaterial;
    private line: THREE.Line;
    private segments: number = 20;

    constructor(scene: THREE.Object3D) {
        this.curve = new THREE.QuadraticBezierCurve3(
            new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()
        );
        this.geometry = new THREE.BufferGeometry();
        this.material = new THREE.LineBasicMaterial({
            color: 0x3a3f5c,
            transparent: true,
            opacity: 0.6,
            linewidth: 1,
        });
        this.line = new THREE.Line(this.geometry, this.material);
        scene.add(this.line);
    }

    update(
        parentPos: THREE.Vector3,
        childPos: THREE.Vector3,
        midpoint: THREE.Vector3,
        colour: THREE.Color,
        alpha: number
    ): void {
        this.curve.v0.copy(parentPos);
        this.curve.v1.copy(midpoint);
        this.curve.v2.copy(childPos);

        const points = this.curve.getPoints(this.segments);
        this.geometry.dispose();
        this.geometry = new THREE.BufferGeometry().setFromPoints(points);
        this.line.geometry = this.geometry;

        this.material.color.copy(colour);
        this.material.opacity = Math.max(0.15, alpha * 0.6);
    }

    dispose(scene: THREE.Object3D): void {
        scene.remove(this.line);
        this.geometry.dispose();
        this.material.dispose();
    }
}
