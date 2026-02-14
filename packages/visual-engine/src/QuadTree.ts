/**
 * QuadTree — Spatial index for efficient force calculations
 * Port of Gource's QuadTree: subdivides 2D space for O(n log n) nearest-neighbor queries.
 * Used by DirTreeManager.applyForces() to avoid O(n²) pairwise comparisons.
 */

export interface Bounds2D {
    x: number;      // left
    y: number;      // top
    width: number;
    height: number;
}

export interface QuadItem {
    quadBounds: Bounds2D;
}

const MAX_DEPTH = 6;
const MAX_ITEMS_PER_NODE = 4;

export class QuadTree<T extends QuadItem> {
    private bounds: Bounds2D;
    private depth: number;
    private items: T[] = [];
    private children: QuadTree<T>[] | null = null;

    constructor(bounds: Bounds2D, depth: number = 0) {
        this.bounds = bounds;
        this.depth = depth;
    }

    clear(): void {
        this.items = [];
        if (this.children) {
            for (const child of this.children) {
                child.clear();
            }
            this.children = null;
        }
    }

    insert(item: T): void {
        if (!this.intersects(item.quadBounds)) return;

        if (this.children) {
            for (const child of this.children) {
                child.insert(item);
            }
            return;
        }

        this.items.push(item);

        if (this.items.length > MAX_ITEMS_PER_NODE && this.depth < MAX_DEPTH) {
            this.subdivide();
            const oldItems = this.items;
            this.items = [];
            for (const i of oldItems) {
                for (const child of this.children!) {
                    child.insert(i);
                }
            }
        }
    }

    /**
     * Visit all items whose bounds intersect the given query bounds.
     * This is the key operation — replaces O(n²) with O(n log n).
     */
    visitItemsInBounds(queryBounds: Bounds2D, visitor: (item: T) => void): void {
        if (!this.intersects(queryBounds)) return;

        for (const item of this.items) {
            visitor(item);
        }

        if (this.children) {
            for (const child of this.children) {
                child.visitItemsInBounds(queryBounds, visitor);
            }
        }
    }

    private subdivide(): void {
        const { x, y, width, height } = this.bounds;
        const hw = width / 2;
        const hh = height / 2;
        const d = this.depth + 1;

        this.children = [
            new QuadTree<T>({ x, y, width: hw, height: hh }, d),
            new QuadTree<T>({ x: x + hw, y, width: hw, height: hh }, d),
            new QuadTree<T>({ x, y: y + hh, width: hw, height: hh }, d),
            new QuadTree<T>({ x: x + hw, y: y + hh, width: hw, height: hh }, d),
        ];
    }

    private intersects(b: Bounds2D): boolean {
        return !(
            b.x > this.bounds.x + this.bounds.width ||
            b.x + b.width < this.bounds.x ||
            b.y > this.bounds.y + this.bounds.height ||
            b.y + b.height < this.bounds.y
        );
    }
}

/**
 * Build AABB bounds for a point with a radius.
 */
export function boundsFromCircle(cx: number, cy: number, radius: number): Bounds2D {
    return {
        x: cx - radius,
        y: cy - radius,
        width: radius * 2,
        height: radius * 2,
    };
}
