import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { createUR10eModel, type RobotModel } from "@/components/robot/ur10eModel";
import { createContactShadow, createEnvironment, createFloorRing, MARKS_LAYER, readRoom, type RoomColors } from "./studio";

/** Space along the edges of the stage that is covered by the page (px): the picture is centred in what is left. */
export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}
export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const MOST_PIXELS = 3.2e6;
const FOV = 30; // a long lens: straight tubes stay straight

/**
 * The room with the robot in it: camera, light, floor and the loop that draws. It draws only when something changed, so
 * a page that is left open all day does not keep the computer busy.
 */
export function createEngine(mount: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping; // keeps the colours of glue and metal as they are
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const canvas = renderer.domElement;
  Object.assign(canvas.style, { display: "block", width: "100%", height: "100%", touchAction: "none" });
  mount.appendChild(canvas);

  const scene = new THREE.Scene(); // no background: the page behind it is the wall
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 40);
  camera.layers.enable(MARKS_LAYER);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.minDistance = 0.5;
  controls.maxDistance = 9;
  controls.maxPolarAngle = Math.PI / 2 - 0.03; // stay above the floor

  const environment = createEnvironment(renderer);
  const key = new THREE.DirectionalLight(0xffffff, 1.9);
  key.position.set(-1.6, 3.4, 2.4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -1.9, right: 1.9, top: 1.9, bottom: -1.9, near: 1, far: 8 });
  key.shadow.radius = 7;
  key.shadow.blurSamples = 14;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.012;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.9);
  rim.position.set(2.2, 1.8, -2.4);
  scene.add(rim);

  const floorGeometry = new THREE.PlaneGeometry(14, 14);
  const floorMaterial = new THREE.ShadowMaterial({ opacity: 0.2 });
  const floor = new THREE.Mesh(floorGeometry, floorMaterial);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.layers.set(MARKS_LAYER);
  floor.renderOrder = -4;
  scene.add(floor);
  const contact = createContactShadow(renderer, scene);

  const model: RobotModel = createUR10eModel();
  scene.add(model.root);
  const ring = createFloorRing();
  model.baseFrame.add(ring.mesh);

  // --- Drawing ---
  let dirty = true;
  const invalidate = () => void (dirty = true);
  controls.addEventListener("change", invalidate);
  /** Called every frame; returns true when it changed the picture. */
  const frames = new Set<(dt: number) => boolean | void>();

  // --- Size, and the part of the picture that is free ---
  let insets = NO_INSETS;
  let size = { w: 1, h: 1 };
  const applyOffset = () => {
    const { w, h } = size;
    camera.aspect = w / h;
    // The middle of the free space becomes the middle of the picture
    camera.setViewOffset(w, h, (insets.right - insets.left) / 2, (insets.bottom - insets.top) / 2, w, h);
    camera.updateProjectionMatrix();
    invalidate();
  };

  // --- Camera moves ---
  interface Shot {
    box: THREE.Box3;
    /** From the thing towards the camera. */
    from: THREE.Vector3;
  }
  let shot: Shot | null = null;
  let untouched = true; // until somebody turns the view, it follows the size of the window
  let glide: { t: number; s: number; p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3 } | null = null;
  const place = ({ box, from }: Shot) => {
    const dir = from.clone().normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    if (right.lengthSq() < 0.5) right.set(1, 0, 0);
    const up = dir.clone().cross(right);
    const center = box.getCenter(new THREE.Vector3());
    const tan = Math.tan((FOV * Math.PI) / 360);
    const free = { w: Math.max(80, size.w - insets.left - insets.right), h: Math.max(80, size.h - insets.top - insets.bottom) };
    const [tx, ty] = [(tan * free.w) / size.h, (tan * free.h) / size.h];
    const corners = Array.from({ length: 8 }, (_, i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center));
    // Near corners take more room than far ones, so the middle is found in the picture and not in the room
    let distance = 1;
    const shift = new THREE.Vector2();
    for (let pass = 0; pass < 4; pass++) {
      distance = Math.max(...corners.map((c) => c.dot(dir) + Math.max(Math.abs(c.dot(right) - shift.x) / tx, Math.abs(c.dot(up) - shift.y) / ty)));
      const at = corners.map((c) => [(c.dot(right) - shift.x) / (distance - c.dot(dir)), (c.dot(up) - shift.y) / (distance - c.dot(dir))]);
      const middle = (k: 0 | 1) => (Math.max(...at.map((p) => p[k])) + Math.min(...at.map((p) => p[k]))) / 2;
      shift.x += middle(0) * distance;
      shift.y += middle(1) * distance;
    }
    const target = center.addScaledVector(right, shift.x).addScaledVector(up, shift.y);
    return { target, position: target.clone().addScaledVector(dir, distance * 1.06) };
  };
  const reframe = (seconds: number) => {
    if (!shot) return;
    const { target, position } = place(shot);
    if (seconds <= 0) {
      glide = null;
      camera.position.copy(position);
      controls.target.copy(target);
      controls.update();
      return invalidate();
    }
    glide = { t: 0, s: seconds, p0: camera.position.clone(), p1: position, t0: controls.target.clone(), t1: target };
  };
  controls.addEventListener("start", () => {
    glide = null;
    untouched = false;
  });
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const resize = () => {
    size = { w: mount.clientWidth || 1, h: mount.clientHeight || 1 };
    // As sharp as the screen, but never more pixels than an ordinary laptop draws fluently
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(MOST_PIXELS / (size.w * size.h))));
    renderer.setSize(size.w, size.h, false);
    applyOffset();
    if (untouched) reframe(0);
    render(); // at once, or the canvas is empty for a moment
  };

  function render() {
    contact.render();
    renderer.render(scene, camera);
  }

  let id = 0;
  const clock = new THREE.Clock();
  const loop = () => {
    id = requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.1);
    let changed = false;
    for (const f of frames) if (f(dt)) changed = true;
    if (ring.update(dt)) changed = true;
    if (glide) {
      glide.t = Math.min(1, glide.t + dt / glide.s);
      const e = 1 - (1 - glide.t) ** 4;
      camera.position.lerpVectors(glide.p0, glide.p1, e);
      controls.target.lerpVectors(glide.t0, glide.t1, e);
      if (glide.t >= 1) glide = null;
      changed = true;
    }
    controls.update();
    if (!changed && !dirty) return;
    dirty = false;
    render();
  };

  // The graphics card was reset: three.js brings back its own things, but not the reflections
  let onRestored: () => void = () => undefined;
  canvas.addEventListener("webglcontextrestored", () => onRestored());

  const observer = new ResizeObserver(resize);
  observer.observe(mount);
  resize();
  id = requestAnimationFrame(loop);

  const paintRoom = (): RoomColors => {
    const colors = readRoom(mount);
    scene.environment = environment.update(colors);
    scene.environmentIntensity = colors.night ? 1.05 : 0.95;
    key.intensity = colors.night ? 1.7 : 1.9;
    rim.intensity = colors.night ? 1.9 : 0.9;
    floorMaterial.opacity = colors.night ? 0.34 : 0.2;
    contact.setStrength(colors.night ? 0.85 : 0.62);
    ring.setInk(colors.ink);
    invalidate();
    return colors;
  };
  onRestored = paintRoom;

  return {
    scene,
    camera,
    canvas,
    controls,
    renderer,
    model,
    ring,
    frames,
    invalidate,
    get size() {
      return size;
    },
    /** Shows a box from a side. The camera travels there, unless it is the first shot. */
    show(box: THREE.Box3, from: THREE.Vector3, seconds = 1.1) {
      const first = !shot;
      shot = { box: box.clone(), from: from.clone() };
      untouched = true;
      reframe(first || calm.matches ? 0 : seconds);
    },
    /** Whether a point is in the free part of the picture, or the view is somebody's own choice. */
    sees(point: THREE.Vector3): boolean {
      if (!untouched || glide || !shot) return true;
      const v = point.clone().project(camera);
      const [x, y] = [((v.x + 1) / 2) * size.w, ((1 - v.y) / 2) * size.h];
      return x > insets.left - 8 && x < size.w - insets.right + 8 && y > insets.top - 8 && y < size.h - insets.bottom + 8;
    },
    setInsets(next: Insets) {
      if ((Object.keys(next) as (keyof Insets)[]).every((k) => next[k] === insets[k])) return;
      insets = next;
      applyOffset();
      if (untouched) reframe(0);
    },
    /** Takes over the colours of the page around the stage. */
    paintRoom,
    dispose() {
      cancelAnimationFrame(id);
      observer.disconnect();
      controls.dispose();
      environment.dispose();
      contact.dispose();
      ring.dispose();
      model.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      key.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // browsers allow only a few at a time
      canvas.remove();
    },
  };
}
export type Engine = ReturnType<typeof createEngine>;
