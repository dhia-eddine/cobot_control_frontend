"use client";
import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";
import { createUR10eModel, DEFAULT_JOINTS, RobotModel } from "./robot/ur10eModel";
import type { RobotPose } from "@/hooks/useCobotSocket";

interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory3DViewerProps {
  /** Waypoints in the UR base frame (meters), as stored in the backend. */
  points: TrajectoryPoint[];
  /** Live joint stream from the robot bridge; when absent or stale the robot shows its idle pose. */
  livePoseRef?: React.RefObject<RobotPose | null>;
  className?: string;
  style?: React.CSSProperties;
  /** Kept for backwards compatibility; waypoint size is now in real units. */
  pointSize?: number;
}

/** Dev-only debug handle: window.__COBOT_TWIN */
type TwinWindow = Window & { __COBOT_TWIN?: { model: RobotModel; camera: THREE.PerspectiveCamera } };

const LIVE_TIMEOUT_MS = 1500; // pose older than this => "offline"
const TRAIL_MAX = 800; // TCP trail samples
const TRAIL_MIN_STEP = 0.002; // m between trail samples
const SMOOTHING = 14; // higher = snappier joint following

const Trajectory3DViewer: React.FC<Trajectory3DViewerProps> = ({
  points,
  livePoseRef,
  className,
  style,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<RobotModel | null>(null);
  const pathGroupRef = useRef<THREE.Group | null>(null);
  const trailRef = useRef<{ line: THREE.Line; positions: Float32Array; count: number } | null>(null);
  const [live, setLive] = useState(false);

  // --- Scene setup (once) ---
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf4f6f9);
    scene.fog = new THREE.Fog(0xf4f6f9, 6, 14);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
    camera.position.set(1.65, 0.95, 1.0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(-0.1, 0.42, 0.28);
    controls.minDistance = 0.4;
    controls.maxDistance = 6;
    controls.maxPolarAngle = Math.PI / 2 - 0.02; // stay above the floor
    controls.update();

    // Lighting: soft sky fill + one shadow-casting key light
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2cc, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(1.8, 3.2, 2.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.6;
    key.shadow.camera.right = 1.6;
    key.shadow.camera.top = 1.6;
    key.shadow.camera.bottom = -1.6;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02; // prevents shadow acne on flat caps
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xdbe8ff, 0.6);
    rim.position.set(-2, 1.5, -2);
    scene.add(rim);

    // Floor: shadow catcher + 10 cm grid (1 m major lines)
    const floorGeo = new THREE.PlaneGeometry(12, 12);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.18 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    const gridMinor = new THREE.GridHelper(6, 60, 0xdfe3e8, 0xe7eaee);
    gridMinor.position.y = 0.0005;
    const gridMajor = new THREE.GridHelper(6, 6, 0xc5ccd4, 0xc5ccd4);
    gridMajor.position.y = 0.001;
    scene.add(gridMinor, gridMajor);

    // Robot
    const model = createUR10eModel();
    scene.add(model.root);
    modelRef.current = model;

    // Trajectory + TCP trail live in the robot base frame (meters, Z up)
    const pathGroup = new THREE.Group();
    model.baseFrame.add(pathGroup);
    pathGroupRef.current = pathGroup;

    const trailPositions = new Float32Array(TRAIL_MAX * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({ color: 0xf97316 });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine); // world space
    trailRef.current = { line: trailLine, positions: trailPositions, count: 0 };

    // Size to container (works for tabs / flex layouts, not only window resize)
    const resize = () => {
      const w = mount.clientWidth || 1;
      const h = mount.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    if (process.env.NODE_ENV !== "production") {
      (window as TwinWindow).__COBOT_TWIN = { model, camera };
    }

    // Render loop: ease joints toward the latest live sample
    const current = [...DEFAULT_JOINTS];
    const clock = new THREE.Clock();
    const tcpWorld = new THREE.Vector3();
    const lastTrail = new THREE.Vector3(Infinity, Infinity, Infinity);
    let wasLive = false;
    let frameId = 0;

    const animate = () => {
      frameId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.1);

      const pose = livePoseRef?.current;
      const isLive = !!pose && Date.now() - (pose.receivedAt ?? 0) < LIVE_TIMEOUT_MS && pose.q?.length === 6;
      if (isLive !== wasLive) {
        wasLive = isLive;
        setLive(isLive);
      }
      const target = isLive ? pose!.q : current;
      const k = 1 - Math.exp(-SMOOTHING * dt);
      for (let i = 0; i < 6; i++) current[i] += (target[i] - current[i]) * k;
      model.setJoints(current);

      // Trail of where the tool actually went (only while live)
      if (isLive && trailRef.current) {
        model.tool.getWorldPosition(tcpWorld);
        if (tcpWorld.distanceTo(lastTrail) > TRAIL_MIN_STEP) {
          const t = trailRef.current;
          if (t.count >= TRAIL_MAX) {
            t.positions.copyWithin(0, 3); // drop oldest
            t.count = TRAIL_MAX - 1;
          }
          t.positions.set([tcpWorld.x, tcpWorld.y, tcpWorld.z], t.count * 3);
          t.count++;
          t.line.geometry.setDrawRange(0, t.count);
          (t.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          lastTrail.copy(tcpWorld);
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      controls.dispose();
      model.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      [gridMinor, gridMajor].forEach((g) => {
        g.geometry.dispose();
        (g.material as THREE.Material).dispose();
      });
      disposeGroup(pathGroup);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
      modelRef.current = null;
      pathGroupRef.current = null;
      trailRef.current = null;
      const w = window as TwinWindow;
      if (w.__COBOT_TWIN?.model === model) delete w.__COBOT_TWIN;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Trajectory: waypoints + path, redrawn when the selected task changes ---
  const pointsKey = JSON.stringify(points ?? []);
  useEffect(() => {
    const group = pathGroupRef.current;
    if (!group) return;
    disposeGroup(group);

    // New task: clear the old tool trail
    if (trailRef.current) {
      trailRef.current.count = 0;
      trailRef.current.line.geometry.setDrawRange(0, 0);
    }
    if (!points?.length) return;

    const vecs = points.map((p) => new THREE.Vector3(p.x, p.y, p.z));

    const pathGeo = new THREE.BufferGeometry().setFromPoints(vecs);
    const path = new THREE.Line(
      pathGeo,
      new THREE.LineDashedMaterial({ color: 0x0d9488, dashSize: 0.012, gapSize: 0.008 })
    );
    path.computeLineDistances();
    group.add(path);

    const sphereGeo = new THREE.SphereGeometry(0.008, 20, 14);
    vecs.forEach((v, i) => {
      const isStart = i === 0;
      const isEnd = i === vecs.length - 1 && vecs.length > 1;
      const color = isStart ? 0xef4444 : isEnd ? 0x22c55e : 0x14b8a6;
      const m = new THREE.Mesh(
        sphereGeo,
        new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.15 })
      );
      m.position.copy(v);
      if (isStart || isEnd) m.scale.setScalar(1.4);
      group.add(m);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointsKey]);

  return (
    <div className={className} style={{ position: "relative", width: "100%", height: "100%", minHeight: 300, ...style }}>
      <div ref={mountRef} style={{ position: "absolute", inset: 0 }} />
      <div
        style={{
          position: "absolute",
          top: 10,
          left: 10,
          display: "flex",
          alignItems: "center",
          gap: 6,
          padding: "3px 10px",
          borderRadius: 999,
          fontSize: 12,
          fontWeight: 600,
          background: "rgba(255,255,255,0.85)",
          border: "1px solid #e5e7eb",
          color: live ? "#047857" : "#6b7280",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            background: live ? "#10b981" : "#9ca3af",
          }}
        />
        {live ? "Live · UR10e" : "Offline · idle pose"}
      </div>
      <div
        style={{
          position: "absolute",
          bottom: 8,
          right: 10,
          fontSize: 11,
          color: "#6b7280",
          pointerEvents: "none",
          display: "flex",
          gap: 10,
        }}
      >
        <span><b style={{ color: "#ef4444" }}>●</b> start</span>
        <span><b style={{ color: "#22c55e" }}>●</b> end</span>
        <span><b style={{ color: "#f97316" }}>━</b> tool path</span>
      </div>
    </div>
  );
};

function disposeGroup(group: THREE.Group) {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  group.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) geos.add(m.geometry);
    if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => mats.add(x));
  });
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  group.clear();
}

export default Trajectory3DViewer;
