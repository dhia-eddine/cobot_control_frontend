import * as THREE from "three";

/**
 * Procedural UR10e model built on the robot's official DH parameters, so the
 * rendered tool flange lands exactly where the real controller reports it.
 *
 * The model lives in the UR base frame (Z up, meters). Its root rotates that
 * frame into three.js's Y-up world, so trajectory points in base-frame meters
 * can be added under `baseFrame` without any conversion.
 */

// UR10e DH parameters (Universal Robots, "DH parameters for calculations of kinematics")
export const UR10E_DH = {
  d: [0.1807, 0, 0, 0.17415, 0.11985, 0.11655],
  a: [0, -0.6127, -0.57155, 0, 0, 0],
  alpha: [Math.PI / 2, 0, 0, Math.PI / 2, -Math.PI / 2, 0],
};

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
  dispose(): void;
}

export function createUR10eModel(): RobotModel {
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => {
    disposables.push(x);
    return x;
  };

  // Materials echo the URSim look: brushed aluminium tubes, dark joint housings, light-blue caps.
  const aluminium = track(
    new THREE.MeshStandardMaterial({ color: 0xd4d8dd, metalness: 0.75, roughness: 0.32 })
  );
  const housing = track(
    new THREE.MeshStandardMaterial({ color: 0x3b3f45, metalness: 0.35, roughness: 0.55 })
  );
  const cap = track(
    new THREE.MeshStandardMaterial({ color: 0x8fc1ea, metalness: 0.1, roughness: 0.45 })
  );
  const flangeMat = track(
    new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.9, roughness: 0.25 })
  );

  const up = new THREE.Vector3(0, 1, 0);

  /** Cylinder from a to b (local coords of `parent`), with optional blue cap at b. */
  function segment(
    parent: THREE.Object3D,
    a: [number, number, number],
    b: [number, number, number],
    radius: number,
    material: THREE.Material,
    capAt?: "a" | "b"
  ) {
    const va = new THREE.Vector3(...a);
    const vb = new THREE.Vector3(...b);
    const dir = vb.clone().sub(va);
    const length = dir.length();
    const geo = track(new THREE.CylinderGeometry(radius, radius, length, 40, 1));
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.copy(va).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    if (capAt) {
      const capGeo = track(new THREE.CylinderGeometry(radius * 1.03, radius * 1.03, 0.012, 40));
      const capMesh = new THREE.Mesh(capGeo, cap);
      const end = capAt === "b" ? vb : va;
      // Cap (12 mm thick) protrudes 3 mm past the housing so the two end faces never
      // coincide (coplanar faces z-fight and render as a flickering starburst).
      capMesh.position.copy(end).addScaledVector(dir.clone().normalize(), capAt === "b" ? -0.003 : 0.003);
      capMesh.quaternion.copy(mesh.quaternion);
      capMesh.castShadow = true;
      parent.add(capMesh);
    }
    return mesh;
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
  // Base (fixed)
  segment(baseFrame, [0, 0, 0], [0, 0, 0.012], 0.105, housing);
  segment(baseFrame, [0, 0, 0.012], [0, 0, 0.09], 0.09, housing, "b");

  // Link 1: shoulder column (rotates with joint 1)
  segment(joints[0], [0, 0, 0.09], [0, 0, d[0] + 0.02], 0.08, housing);

  // Link 2: shoulder housing, upper arm, elbow housing (rotates with joint 2, axis = local Z)
  const j2 = joints[1];
  segment(j2, [0, 0, -0.085], [0, 0, SHOULDER_OFFSET + 0.075], 0.08, housing, "a");
  segment(j2, [0, 0, SHOULDER_OFFSET], [a[1], 0, SHOULDER_OFFSET], 0.058, aluminium);
  segment(j2, [a[1], 0, ELBOW_PLANE - 0.06], [a[1], 0, SHOULDER_OFFSET + 0.07], 0.066, housing, "b");

  // Link 3: forearm and wrist-1 housing (rotates with joint 3)
  const j3 = joints[2];
  segment(j3, [0, 0, ELBOW_PLANE], [a[2], 0, ELBOW_PLANE], 0.046, aluminium);
  segment(j3, [a[2], 0, ELBOW_PLANE - 0.055], [a[2], 0, d[3] + 0.052], 0.05, housing, "a");

  // Link 4: wrist-2 housing, axis along joint-5 (local -Y of joint 4, at height d4)
  const j4 = joints[3];
  segment(j4, [0, 0.055, d[3]], [0, -(d[4] - 0.05), d[3]], 0.05, housing, "a");

  // Link 5: wrist-3 housing, axis along joint-6 (local +Y of joint 5, at height d5)
  const j5 = joints[4];
  segment(j5, [0, -0.05, d[4]], [0, d[5] - 0.014, d[4]], 0.047, housing, "a");

  // Link 6: tool flange
  const j6 = joints[5];
  segment(j6, [0, 0, d[5] - 0.014], [0, 0, d[5]], 0.032, flangeMat);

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
    dispose: () => disposables.forEach((x) => x.dispose()),
  };
}
