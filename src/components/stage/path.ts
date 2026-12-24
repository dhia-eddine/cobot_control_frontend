import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import type { Waypoint } from "@/lib/trajectory/patterns";
import { asMark, type RoomColors } from "./studio";

const BAD = new THREE.Color(0xe5202f);
const PICKED = new THREE.Color(0x2f6bff);
const DRAFT = new THREE.Color(0xf59e0b);

export function clearGroup(group: THREE.Object3D) {
  const trash = new Set<{ dispose(): void }>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) trash.add(m.geometry);
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => trash.add(x));
  });
  trash.forEach((t) => t.dispose());
  group.clear();
}

export interface LineStyle {
  color: THREE.Color;
  /** Pixels. */
  width: number;
  opacity?: number;
  /** Metres. */
  dash?: number;
}
/** Lines that are as thick as they should be: the browser draws plain ones one pixel wide. `pairs`: x y z of both ends of every piece. */
export function thickLine(pairs: number[], { color, width, opacity = 1, dash }: LineStyle) {
  const geometry = new LineSegmentsGeometry();
  geometry.setPositions(pairs);
  const material = new LineMaterial({ color, linewidth: width, transparent: true, opacity, depthWrite: false, toneMapped: false, dashed: !!dash });
  const line = new LineSegments2(geometry, material);
  if (dash) {
    material.dashSize = dash;
    material.gapSize = dash * 0.8;
    line.computeLineDistances();
  }
  return line;
}
export const pairsOf = (points: { x: number; y: number; z: number }[], z?: number) =>
  points.slice(1).flatMap((b, i) => {
    const a = points[i];
    return [a.x, a.y, z ?? a.z, b.x, b.y, z ?? b.z];
  });

export interface PathLook {
  /** Points that fail the checks. */
  invalid?: Set<number>;
  selected?: number | null;
  /** Point the arm is moving to, from 1; everything before it is done. */
  progress?: number | null;
}

/** The path of the tool, in the frame of the robot's base (metres, Z up): a line, its curtain down to the table, and its points. */
export function createPath(parent: THREE.Object3D) {
  const group = new THREE.Group();
  parent.add(group);
  let done: LineSegments2 | null = null;
  let head: THREE.Mesh | null = null;
  let points: Waypoint[] = [];

  const setProgress = (point: number | null | undefined) => {
    if (!done) return;
    const n = point ? Math.max(0, point - 1) : 0;
    done.visible = n > 0;
    done.geometry.instanceCount = n;
    if (!head) return;
    const at = point ? points[Math.min(point, points.length) - 1] : null;
    head.visible = !!at;
    if (at) head.position.set(at.x, at.y, at.z);
  };

  return {
    group,
    setProgress,
    draw(next: Waypoint[], { line, ink }: RoomColors, { invalid, selected, progress }: PathLook = {}) {
      clearGroup(group);
      done = head = null;
      points = next;
      if (!next.length) return;
      const running = progress != null;

      if (next.length > 1) {
        // Curtain: tells the height of every part of the path at a glance
        const n = next.length;
        const position = new Float32Array(n * 6), fade = new Float32Array(n * 2), index: number[] = [];
        next.forEach((p, i) => {
          position.set([p.x, p.y, p.z, p.x, p.y, 0.002], i * 6);
          fade.set([1, 0], i * 2);
          if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
        });
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
        geometry.setAttribute("fade", new THREE.BufferAttribute(fade, 1));
        geometry.setIndex(index);
        const curtain = new THREE.Mesh(
          geometry,
          new THREE.ShaderMaterial({
            uniforms: { uColor: { value: line }, uPower: { value: Math.min(0.26, 3.4 / n + 0.04) } },
            vertexShader: "attribute float fade; varying float vFade; void main() { vFade = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
            fragmentShader: "varying float vFade; uniform vec3 uColor; uniform float uPower;\nvoid main() { gl_FragColor = vec4(uColor, vFade * vFade * uPower);\n#include <colorspace_fragment>\n}",
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          })
        );
        curtain.renderOrder = 1;
        group.add(curtain);
        group.add(thickLine(pairsOf(next, 0.0024), { color: ink, width: 1.5, opacity: 0.22 }));
        const whole = thickLine(pairsOf(next), { color: line, width: running ? 2 : 3.5, opacity: running ? 0.5 : 1 });
        whole.renderOrder = 2;
        group.add(whole);
        done = thickLine(pairsOf(next), { color: line, width: 5 });
        done.renderOrder = 3;
        group.add(done);
      }

      const solid = (color: THREE.Color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1, toneMapped: false });
      const add = (geometry: THREE.BufferGeometry, material: THREE.Material, p: { x: number; y: number; z: number }) => {
        const m = new THREE.Mesh(geometry, material);
        m.position.set(p.x, p.y, p.z);
        group.add(m);
        return m;
      };
      // Every point, as long as there are not too many to tell apart
      if (next.length <= 60) {
        const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0052, 14, 10), solid(line), next.length);
        next.forEach((p, i) => dots.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)));
        group.add(dots);
      }
      // Start: a ball. End: a cube. Told apart without colour
      add(new THREE.SphereGeometry(0.0125, 24, 16), solid(ink), next[0]);
      if (next.length > 1) {
        const end = next[next.length - 1];
        const same = Math.hypot(end.x - next[0].x, end.y - next[0].y, end.z - next[0].z) < 0.004;
        if (!same) add(new THREE.BoxGeometry(0.02, 0.02, 0.02), solid(ink), end);
      }
      invalid?.forEach((i) => next[i] && add(new THREE.SphereGeometry(0.017, 20, 14), solid(BAD, 0.75), next[i]));
      if (selected != null && next[selected]) marker(group, next[selected], PICKED);
      head = add(new THREE.SphereGeometry(0.011, 24, 16), solid(line), next[0]);
      const halo = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 16), solid(line, 0.28));
      head.add(halo);
      setProgress(progress);
      asMark(group);
    },
    dispose: () => clearGroup(group),
  };
}

/** A point that is being worked on: a ball, and a line down to the table that shows how high it is. */
function marker(group: THREE.Group, p: { x: number; y: number; z: number }, color: THREE.Color) {
  const basic = (opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  for (const [r, o] of [[0.013, 1], [0.028, 0.24]] as const) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), basic(o));
    ball.position.set(p.x, p.y, p.z);
    ball.renderOrder = 4;
    group.add(ball);
  }
  group.add(thickLine([p.x, p.y, p.z, p.x, p.y, 0.002], { color, width: 1.5, dash: 0.01 }));
  const foot = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.022, 40), basic(0.9));
  foot.position.set(p.x, p.y, 0.0026);
  group.add(foot);
}

/** The next point, before it is added. */
export function createDraft(parent: THREE.Object3D) {
  const group = new THREE.Group();
  parent.add(group);
  return {
    draw(at: { x: number; y: number; z: number } | null | undefined, last: { x: number; y: number; z: number } | null, invalid: boolean) {
      clearGroup(group);
      if (!at) return;
      const color = invalid ? BAD : DRAFT;
      marker(group, at, color);
      if (last) group.add(thickLine(pairsOf([last, at]), { color, width: 2, dash: 0.012 }));
      asMark(group);
    },
    dispose: () => clearGroup(group),
  };
}

const TRAIL = 700; // samples
const TRAIL_STEP = 0.003; // m

/** Where the tool really went, fading out into the room. */
export function createTrail(parent: THREE.Object3D) {
  const geometry = new THREE.BufferGeometry();
  const at = new Float32Array(TRAIL * 6), age = new Float32Array(TRAIL * 2);
  geometry.setAttribute("position", new THREE.BufferAttribute(at, 3));
  geometry.setAttribute("age", new THREE.BufferAttribute(age, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { uInk: { value: new THREE.Color() }, uCount: { value: 0 } },
    vertexShader: "attribute float age; varying float vAge; void main() { vAge = age; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying float vAge; uniform vec3 uInk; uniform float uCount;\nvoid main() { gl_FragColor = vec4(uInk, 0.75 * smoothstep(uCount - 700.0, uCount, vAge));\n#include <colorspace_fragment>\n}",
    transparent: true,
    depthWrite: false,
  });
  const line = new THREE.LineSegments(geometry, material);
  line.frustumCulled = false;
  asMark(line);
  parent.add(line);
  const last = new THREE.Vector3();
  let count = 0;
  return {
    line,
    setInk: (c: THREE.Color) => void material.uniforms.uInk.value.copy(c),
    reset() {
      count = 0;
      geometry.setDrawRange(0, 0);
    },
    add(p: THREE.Vector3): boolean {
      if (count && p.distanceTo(last) < TRAIL_STEP) return false;
      if (count) {
        const slot = (count - 1) % TRAIL;
        at.set([last.x, last.y, last.z, p.x, p.y, p.z], slot * 6);
        age.set([count - 1, count], slot * 2);
        geometry.attributes.position.needsUpdate = geometry.attributes.age.needsUpdate = true;
        geometry.setDrawRange(0, Math.min(count, TRAIL) * 2);
      }
      last.copy(p);
      material.uniforms.uCount.value = count;
      count++;
      return true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      line.removeFromParent();
    },
  };
}
