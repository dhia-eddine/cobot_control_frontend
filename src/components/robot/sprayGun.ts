import * as THREE from "three";
import { GUN_LENGTH } from "@/lib/paint/plan";
import { asMark } from "@/components/stage/studio";
import { filletProfile } from "./ur10eModel";

export interface SprayGun {
  /** Add under the tool flange (Z points out of the flange). */
  root: THREE.Group;
  setGlue(color: string, standoff: number, fanDeg: number): void;
  /** 1 = full reservoir. */
  setLevel(level: number): void;
  setVisible(visible: boolean): void;
  /** Returns whether anything about it still changes. */
  update(dt: number, spraying: boolean): boolean;
  dispose(): void;
}

const DROPS = 900;
const MIST = 70;

/** Automatic spray gun with glue reservoir, hoses and an animated spray cone. */
export function createSprayGun(): SprayGun {
  const trash: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const std = (p: THREE.MeshStandardMaterialParameters) => track(new THREE.MeshStandardMaterial(p));

  const steel = std({ color: 0xc9cdd2, metalness: 1, roughness: 0.24 });
  const anodised = std({ color: 0x23282f, metalness: 0.6, roughness: 0.38 });
  const brass = std({ color: 0xd8a949, metalness: 1, roughness: 0.26 });
  const rubber = std({ color: 0x17191c, metalness: 0, roughness: 0.75 });
  const airHose = std({ color: 0x3b82c4, metalness: 0, roughness: 0.45 });
  const glass = track(
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.06, transparent: true, opacity: 0.22, depthWrite: false, clearcoat: 1 })
  );
  const glue = std({ color: 0xf59e0b, roughness: 0.2 });
  const lamp = std({ color: 0x0f3d2e, emissive: 0x22c55e, emissiveIntensity: 0, roughness: 0.4 });

  const root = new THREE.Group();
  root.name = "sprayGun";
  const body = new THREE.Group();
  root.add(body);

  /** Solid of revolution along Z. */
  const turned = (profile: [number, number][], mat: THREE.Material, x = 0, y = 0, fillet = 0.002, parent: THREE.Object3D = body) => {
    const mesh = new THREE.Mesh(track(new THREE.LatheGeometry(filletProfile(profile, fillet), 48)), mat);
    mesh.rotation.x = Math.PI / 2; // lathe axis Y -> Z
    mesh.position.set(x, y, 0);
    mesh.castShadow = mat !== glass;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const disc = (r: number, z0: number, z1: number, mat: THREE.Material, x = 0, y = 0) =>
    turned([[0, z0], [r, z0], [r, z1], [0, z1]], mat, x, y, 0.0015);

  // Adapter plate bolted to the ISO flange
  disc(0.036, 0.0005, 0.011, anodised);
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * (Math.PI / 2);
    disc(0.0045, 0.009, 0.0145, steel, 0.025 * Math.cos(a), 0.025 * Math.sin(a));
  }
  // Gun: air cylinder, fluid block, head, air cap, nozzle
  turned([[0, 0.01], [0.017, 0.01], [0.017, 0.022], [0.023, 0.026], [0.023, 0.074], [0, 0.074]], steel);
  disc(0.0245, 0.04, 0.046, lamp);
  turned([[0, 0.073], [0.02, 0.073], [0.02, 0.112], [0.015, 0.128], [0, 0.128]], anodised);
  turned([[0, 0.126], [0.0175, 0.126], [0.0175, 0.145], [0.011, 0.156], [0, 0.156]], brass, 0, 0, 0.0025);
  for (let i = 0; i < 12; i++) {
    // Knurling on the air cap ring
    const a = (i / 12) * Math.PI * 2;
    disc(0.0022, 0.129, 0.142, brass, 0.0172 * Math.cos(a), 0.0172 * Math.sin(a));
  }
  turned([[0, 0.154], [0.0055, 0.154], [0.0035, GUN_LENGTH], [0, GUN_LENGTH]], steel, 0, 0, 0.0008);

  // Glue reservoir on the side
  const RX = 0.062, R = 0.025, Z0 = 0.018, Z1 = 0.108;
  disc(R + 0.003, Z0 - 0.008, Z0 + 0.002, anodised, RX);
  disc(R + 0.003, Z1 - 0.002, Z1 + 0.008, anodised, RX);
  const vessel = turned([[0, Z0], [R, Z0], [R, Z1], [0, Z1]], glass, RX);
  vessel.renderOrder = 2;
  const fluid = new THREE.Mesh(track(new THREE.CylinderGeometry(R - 0.002, R - 0.002, 1, 40)), glue);
  fluid.rotation.x = Math.PI / 2;
  body.add(fluid);

  const tube = (pts: [number, number, number][], r: number, mat: THREE.Material) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const mesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, 48, r, 12)), mat);
    mesh.castShadow = true;
    body.add(mesh);
  };
  tube([[RX, 0, Z1 + 0.006], [RX - 0.004, 0, Z1 + 0.02], [0.036, 0, 0.122], [0.014, 0, 0.1]], 0.0045, rubber);
  tube([[0.036, 0, 0.055], [0.022, 0, 0.055]], 0.006, anodised); // reservoir bracket
  tube([[-0.02, 0.004, 0.06], [-0.05, 0.006, 0.062], [-0.078, 0.008, 0.03], [-0.076, 0.006, -0.02], [-0.046, 0.002, -0.036]], 0.0042, airHose);
  tube([[-0.018, -0.008, 0.09], [-0.056, -0.012, 0.09], [-0.09, -0.014, 0.04], [-0.086, -0.01, -0.022], [-0.046, -0.004, -0.044]], 0.0034, rubber);

  // --- Spray: soft cone, flying droplets and mist rolling off the surface ---
  const uniforms = {
    uTime: { value: 0 },
    uOn: { value: 0 },
    uColor: { value: new THREE.Color(0xf59e0b) },
    uLength: { value: 0.12 },
    uTan: { value: 0.2 },
    uPx: { value: 900 },
  };
  const effect = (vertexShader: string, fragmentShader: string) =>
    track(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  const spray = new THREE.Group();
  spray.position.z = GUN_LENGTH;
  root.add(spray);

  const coneGeo = track(new THREE.CylinderGeometry(1, 0.03, 1, 64, 1, true));
  coneGeo.translate(0, 0.5, 0).rotateX(Math.PI / 2); // nozzle at the origin, opening towards +Z
  const cone = new THREE.Mesh(
    coneGeo,
    effect(
      `uniform float uLength, uTan; varying float vZ; varying float vA; varying float vEdge;
       void main() {
         vZ = position.z; vA = atan(position.y, position.x);
         vec3 p = vec3(position.xy * uTan * uLength, position.z * uLength);
         vec4 mv = modelViewMatrix * vec4(p, 1.0);
         vec3 n = normalize(normalMatrix * normalize(vec3(position.xy, -uTan)));
         vEdge = abs(dot(n, normalize(-mv.xyz)));
         gl_Position = projectionMatrix * mv;
       }`,
      `uniform vec3 uColor; uniform float uOn, uTime; varying float vZ; varying float vA; varying float vEdge;
       void main() {
         float streaks = 0.75 + 0.25 * sin(vA * 23.0 + sin(vA * 7.0) * 3.0) * sin(vZ * 18.0 - uTime * 60.0);
         float a = uOn * mix(0.42, 0.05, pow(vZ, 0.6)) * smoothstep(0.0, 0.7, vEdge) * streaks;
         gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.25), a);
         #include <colorspace_fragment>
       }`
    )
  );
  cone.renderOrder = 3;
  spray.add(cone);

  const points = (count: number, vertexShader: string, fragmentShader: string) => {
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("seed", new THREE.BufferAttribute(Float32Array.from({ length: count * 4 }, () => Math.random()), 4));
    const p = new THREE.Points(geo, effect(vertexShader, fragmentShader));
    p.frustumCulled = false;
    p.renderOrder = 4;
    spray.add(p);
  };
  points(
    DROPS,
    `attribute vec4 seed; uniform float uTime, uLength, uTan, uPx, uOn; varying float vAlpha;
     void main() {
       float life = fract(seed.x + uTime * (3.2 + seed.w * 1.8));
       float r = sqrt(seed.y) * 0.92 * uTan * life * uLength, a = seed.z * 6.2832;
       vec4 mv = modelViewMatrix * vec4(cos(a) * r, sin(a) * r, life * uLength, 1.0);
       vAlpha = uOn * smoothstep(0.0, 0.08, life) * (1.0 - 0.55 * life);
       gl_PointSize = uPx * (0.0009 + 0.0014 * seed.w) / -mv.z;
       gl_Position = projectionMatrix * mv;
     }`,
    `uniform vec3 uColor; varying float vAlpha;
     void main() {
       float d = length(gl_PointCoord - 0.5);
       gl_FragColor = vec4(uColor, vAlpha * smoothstep(0.5, 0.15, d));
       #include <colorspace_fragment>
     }`
  );
  points(
    MIST,
    `attribute vec4 seed; uniform float uTime, uLength, uTan, uPx, uOn; varying float vAlpha;
     void main() {
       float life = fract(seed.x + uTime * (0.7 + 0.5 * seed.w));
       float r = uTan * uLength * (0.35 + 1.1 * life) * (0.6 + 0.4 * seed.y), a = seed.z * 6.2832;
       vec4 mv = modelViewMatrix * vec4(cos(a) * r, sin(a) * r, uLength * (0.97 - 0.2 * life * seed.w), 1.0);
       vAlpha = uOn * 0.13 * smoothstep(0.0, 0.2, life) * (1.0 - life);
       gl_PointSize = uPx * (0.016 + 0.03 * life) / -mv.z;
       gl_Position = projectionMatrix * mv;
     }`,
    `uniform vec3 uColor; varying float vAlpha;
     void main() {
       float d = length(gl_PointCoord - 0.5);
       gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.45), vAlpha * smoothstep(0.5, 0.0, d));
       #include <colorspace_fragment>
     }`
  );
  spray.children.forEach((c) => {
    (c as THREE.Mesh).onBeforeRender = (renderer, _s, camera) => {
      // Point sizes in metres -> pixels
      uniforms.uPx.value = renderer.domElement.height * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5] * 0.5;
    };
  });

  asMark(spray); // mist throws no shadow

  let level = 1, shownLevel = 1;
  let shown = 0, wanted = 0;
  const place = () => {
    const h = Math.max(0.001, (Z1 - Z0 - 0.004) * shownLevel);
    fluid.scale.y = h;
    fluid.position.set(RX, 0, Z1 - 0.002 - h / 2); // the gun points down, so glue settles at the nozzle side
  };
  place();
  root.visible = false;

  return {
    root,
    setGlue(color, standoff, fanDeg) {
      glue.color.set(color).multiplyScalar(0.78);
      uniforms.uColor.value.set(color);
      uniforms.uLength.value = standoff;
      uniforms.uTan.value = Math.tan((fanDeg * Math.PI) / 360);
    },
    setLevel: (l) => (level = Math.max(0, Math.min(1, l))),
    setVisible: (v) => (wanted = v ? 1 : 0),
    update(dt, spraying) {
      // Mounting animation: the gun slides up onto the flange
      shown += (wanted - shown) * (1 - Math.exp(-5 * dt));
      if (Math.abs(wanted - shown) < 0.002) shown = wanted;
      root.visible = shown > 0.01;
      body.position.z = (1 - shown) * 0.16;
      body.scale.setScalar(0.7 + 0.3 * shown);
      uniforms.uTime.value = (uniforms.uTime.value + dt) % 1000;
      uniforms.uOn.value += ((spraying && shown > 0.95 ? 1 : 0) - uniforms.uOn.value) * (1 - Math.exp(-22 * dt));
      spray.visible = uniforms.uOn.value > 0.01;
      lamp.emissiveIntensity = 0.15 + 2.2 * uniforms.uOn.value;
      shownLevel += (level - shownLevel) * (1 - Math.exp(-4 * dt));
      place();
      return spray.visible || shown !== wanted || Math.abs(level - shownLevel) > 0.002;
    },
    dispose: () => trash.forEach((x) => x.dispose()),
  };
}
