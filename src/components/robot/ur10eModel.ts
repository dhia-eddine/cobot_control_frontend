import * as THREE from "three";
import { UR10E_DH } from "@/lib/paint/ik";

/**
 * Procedural UR10e model built on the robot's official DH parameters, so the
 * rendered tool flange lands exactly where the real controller reports it.
 *
 * The model lives in the UR base frame (Z up, meters). Its root rotates that
 * frame into three.js's Y-up world, so trajectory points in base-frame meters
 * can be added under `baseFrame` without any conversion.
 */

// Visual layout (not part of kinematics): where the arm tubes sit along the joint axes.
const SHOULDER_OFFSET = 0.176; // upper-arm plane
const ELBOW_PLANE = 0.04; // forearm plane

/** Pose the controller idles in; used until live data arrives. */
export const DEFAULT_JOINTS = [-1.6, -1.73, -2.2, -0.81, 1.6, -0.03];

export interface RobotModel {
  /** Add to the scene. Y-up world, base at the origin. */
  root: THREE.Group;
  /** UR base frame (Z up, meters): parent trajectory geometry here. */
  baseFrame: THREE.Group;
  /** Tool flange frame; its world position is the TCP. */
  tool: THREE.Object3D;
  setJoints(q: number[]): void;
  /** Hides the arm and its foot; what was added to the base frame stays. */
  setVisible(visible: boolean): void;
  dispose(): void;
}

type Vec3 = [number, number, number];

/** Rounds the inner corners of a lathe profile; the ends (on the axis) are kept. */
export function filletProfile(profile: [number, number][], radius: number): THREE.Vector2[] {
  const P = profile.map(([r, t]) => new THREE.Vector2(r, t));
  const out = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const toPrev = P[i - 1].clone().sub(P[i]);
    const toNext = P[i + 1].clone().sub(P[i]);
    const cut = Math.min(radius, toPrev.length() * 0.45, toNext.length() * 0.45);
    const start = P[i].clone().addScaledVector(toPrev.normalize(), cut);
    const end = P[i].clone().addScaledVector(toNext.normalize(), cut);
    // Support points just outside the curve keep the shading of long straight walls flat
    out.push(start.clone().addScaledVector(toPrev, cut * 0.1));
    for (let k = 0; k <= 6; k++) {
      const u = k / 6;
      out.push(
        start.clone().multiplyScalar((1 - u) ** 2).addScaledVector(P[i], 2 * u * (1 - u)).addScaledVector(end, u * u)
      );
    }
    out.push(end.clone().addScaledVector(toNext, cut * 0.1));
  }
  out.push(P[P.length - 1]);
  return out;
}

export function createUR10eModel(): RobotModel {
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // Satin aluminium castings and tubes, dark rubber seals, light-blue joint caps.
  // Metals need something to reflect: the viewer provides scene.environment.
  const material = (color: number, metalness: number, roughness: number) =>
    track(new THREE.MeshStandardMaterial({ color, metalness, roughness }));
  const aluminium = material(0xd9dde2, 0.85, 0.34);
  const housing = material(0xb4bac1, 0.55, 0.42);
  const cap = material(0x4a8ac0, 0.1, 0.42);
  const seal = material(0x1d2024, 0.05, 0.7);
  const steel = material(0xc4c8cc, 1, 0.22);

  const up = new THREE.Vector3(0, 1, 0);

  /** [radius, distance along the axis] */
  type Profile = [number, number][];

  /**
   * Solid of revolution running from `a` towards `b` (local coords of `parent`).
   * Inner profile corners are rounded with `fillet` so edges catch the light.
   */
  function turned(parent: THREE.Object3D, a: Vec3, b: Vec3, profile: Profile, mat: THREE.Material, fillet = 0.004) {
    const origin = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(origin).normalize();
    const mesh = new THREE.Mesh(track(new THREE.LatheGeometry(filletProfile(profile, fillet), 64)), mat);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(up, dir);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  /** Plain disc/cylinder with rounded edges between a and b. */
  function barrel(parent: THREE.Object3D, a: Vec3, b: Vec3, r: number, mat: THREE.Material, fillet = 0.004) {
    const L = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));
    return turned(parent, a, b, [[0, 0], [r, 0], [r, L], [0, L]], mat, fillet);
  }

  /** Joint casting from the mating face `a` to the outer end `b`: body, seal groove and domed blue cap. */
  function jointHousing(parent: THREE.Object3D, a: Vec3, b: Vec3, r: number) {
    const L = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));
    const body = L - 0.022;
    turned(parent, a, b, [[0, 0], [r * 0.95, 0], [r, 0.008], [r, body], [0, body]], housing, 0.005);
    turned(parent, a, b, [[0, body - 0.004], [r * 0.955, body - 0.004], [r * 0.955, body + 0.007], [0, body + 0.007]], seal, 0.001);
    turned(parent, a, b, [[0, body + 0.003], [r * 0.99, body + 0.003], [r * 0.99, L - 0.007], [r * 0.8, L - 0.001], [0, L]], cap, 0.006);
  }

  /** Arm tube with a cast collar and dark seam at each end. */
  function armTube(parent: THREE.Object3D, a: Vec3, b: Vec3, r: [number, number], collar: [number, number], reach: [number, number]) {
    const L = new THREE.Vector3(...a).distanceTo(new THREE.Vector3(...b));
    const [c0, c1] = [reach[0], L - reach[1]];
    turned(parent, a, b, [[0, 0], [collar[0], 0], [collar[0], c0 - 0.018], [r[0] + 0.003, c0], [0, c0]], housing);
    turned(parent, a, b, [[0, c0 - 0.002], [r[0] + 0.001, c0 - 0.002], [r[0] + 0.001, c0 + 0.004], [0, c0 + 0.004]], seal, 0.0005);
    turned(parent, a, b, [[0, c0], [r[0], c0], [r[1], c1], [0, c1]], aluminium, 0.001);
    turned(parent, a, b, [[0, c1 - 0.004], [r[1] + 0.001, c1 - 0.004], [r[1] + 0.001, c1 + 0.002], [0, c1 + 0.002]], seal, 0.0005);
    turned(parent, a, b, [[0, c1], [r[1] + 0.003, c1], [collar[1], c1 + 0.018], [collar[1], L], [0, L]], housing);
  }

  /** Ring of `n` small cylinders (bolts/holes) around local Z. */
  function boltCircle(parent: THREE.Object3D, n: number, ringRadius: number, z0: number, z1: number, r: number, mat: THREE.Material) {
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * Math.PI * 2;
      const [x, y] = [ringRadius * Math.cos(t), ringRadius * Math.sin(t)];
      barrel(parent, [x, y, z0], [x, y, z1], r, mat, 0.0008);
    }
  }

  const root = new THREE.Group();
  root.name = "UR10e";
  const baseFrame = new THREE.Group();
  baseFrame.rotation.x = -Math.PI / 2; // UR Z-up -> three.js Y-up
  root.add(baseFrame);

  const { d, a, alpha } = UR10E_DH;

  // Standard DH chain: joint_i rotates about its local Z; then Tz(d) Tx(a) Rx(alpha).
  const joints: THREE.Group[] = [];
  const frames: THREE.Group[] = [];
  let parent: THREE.Object3D = baseFrame;
  for (let i = 0; i < 6; i++) {
    const joint = new THREE.Group();
    joint.name = `joint${i + 1}`;
    parent.add(joint);
    const frame = new THREE.Group();
    frame.name = `frame${i + 1}`;
    frame.position.set(a[i], 0, d[i]);
    frame.rotation.x = alpha[i];
    joint.add(frame);
    joints.push(joint);
    frames.push(frame);
    parent = frame;
  }

  // --- Geometry, each piece attached to the link that carries it ---
  // Mating faces of neighbouring links are a few mm apart, bridged by a dark seal,
  // so every joint shows a seam and no two faces are coplanar (which would flicker).

  // Base (fixed): bolted foot and column
  const foot = new THREE.Group();
  baseFrame.add(foot);
  turned(foot, [0, 0, 0], [0, 0, 1], [[0, 0], [0.105, 0], [0.105, 0.014], [0.083, 0.016], [0.079, 0.086], [0, 0.086]], housing);
  boltCircle(foot, 4, 0.0935, 0.01, 0.02, 0.006, steel);
  barrel(foot, [0, 0, 0.08], [0, 0, 0.096], 0.076, seal, 0.001);

  // Link 1: shoulder casting (turns with joint 1). frames[0] shares joint 2's axis but not its rotation.
  barrel(joints[0], [0, 0, 0.09], [0, 0, d[0]], 0.078, housing);
  jointHousing(frames[0], [0, 0, 0.086], [0, 0, -0.092], 0.082);
  barrel(frames[0], [0, 0, 0.08], [0, 0, 0.098], 0.076, seal, 0.001);

  // Link 2: shoulder joint, upper arm, elbow joint (turns with joint 2, axis = local Z)
  const j2 = joints[1];
  jointHousing(j2, [0, 0, 0.09], [0, 0, SHOULDER_OFFSET + 0.086], 0.082);
  armTube(j2, [0, 0, SHOULDER_OFFSET], [a[1], 0, SHOULDER_OFFSET], [0.06, 0.054], [0.07, 0.058], [0.125, 0.105]);
  jointHousing(j2, [a[1], 0, 0.112], [a[1], 0, SHOULDER_OFFSET + 0.072], 0.067);
  barrel(j2, [a[1], 0, 0.1], [a[1], 0, 0.118], 0.062, seal, 0.001);

  // Link 3: elbow, forearm, wrist-1 joint (turns with joint 3)
  const j3 = joints[2];
  jointHousing(j3, [0, 0, 0.108], [0, 0, ELBOW_PLANE - 0.072], 0.067);
  armTube(j3, [0, 0, ELBOW_PLANE], [a[2], 0, ELBOW_PLANE], [0.049, 0.041], [0.058, 0.045], [0.105, 0.08]);
  jointHousing(j3, [a[2], 0, 0.108], [a[2], 0, ELBOW_PLANE - 0.06], 0.051);
  barrel(j3, [a[2], 0, 0.1], [a[2], 0, 0.118], 0.046, seal, 0.001);

  // Link 4: wrist 1 -> wrist 2, barrel along joint 5 (local -Y of joint 4, at height d4)
  const j4 = joints[3];
  barrel(j4, [0, 0, 0.112], [0, 0, d[3]], 0.048, housing);
  jointHousing(j4, [0, -0.056, d[3]], [0, 0.066, d[3]], 0.051);
  barrel(j4, [0, -0.05, d[3]], [0, -0.066, d[3]], 0.046, seal, 0.001);

  // Link 5: wrist 2 -> wrist 3, barrel along joint 6 (local +Y of joint 5, at height d5)
  const j5 = joints[4];
  barrel(j5, [0, 0, 0.06], [0, 0, d[4]], 0.048, housing);
  jointHousing(j5, [0, 0.056, d[4]], [0, -0.066, d[4]], 0.051);
  barrel(j5, [0, 0.05, d[4]], [0, 0.066, d[4]], 0.046, seal, 0.001);

  // Link 6: wrist-3 body and tool flange; its face ends exactly at the TCP (d6)
  const j6 = joints[5];
  const face = d[5];
  turned(j6, [0, 0, 0.06], [0, 0, 1], [[0, 0], [0.049, 0], [0.049, face - 0.082], [0.04, face - 0.073], [0, face - 0.073]], housing, 0.003);
  barrel(j6, [0, 0, face - 0.016], [0, 0, face - 0.001], 0.0315, steel, 0.0015);
  boltCircle(j6, 4, 0.025, face - 0.006, face - 0.0005, 0.0035, seal); // M6 holes on the 50 mm ISO 9409 circle
  barrel(j6, [0, 0, face - 0.006], [0, 0, face], 0.0125, seal, 0.0005);
  barrel(j6, [0.04, 0, face - 0.03], [0.058, 0, face - 0.03], 0.007, seal, 0.001); // tool connector

  const tool = frames[5]; // flange frame = TCP (no tool offset configured)

  function setJoints(q: number[]) {
    for (let i = 0; i < 6; i++) joints[i].rotation.z = q[i] ?? 0;
  }
  setJoints(DEFAULT_JOINTS);

  return {
    root,
    baseFrame,
    tool,
    setJoints,
    setVisible: (visible) => void (foot.visible = joints[0].visible = visible),
    dispose: () => disposables.forEach((x) => x.dispose()),
  };
}
