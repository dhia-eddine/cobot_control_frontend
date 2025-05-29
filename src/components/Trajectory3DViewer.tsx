"use client";
import React, { useRef, useEffect } from "react";
import * as THREE from "three";
import { OrbitControls } from "three-stdlib";

interface TrajectoryPoint {
  x: number;
  y: number;
  z: number;
  roll: number;
  pitch: number;
  yaw: number;
}

interface Trajectory3DViewerProps {
  points: TrajectoryPoint[];
  className?: string;
  style?: React.CSSProperties;
  pointSize?: number; // New prop for customizing point size
}

const Trajectory3DViewer: React.FC<Trajectory3DViewerProps> = ({
  points,
  className,
  style,
  pointSize = 3, // Default size is now 6 (was 2.5)
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const objectsRef = useRef<THREE.Object3D[]>([]);
  const gridRef = useRef<THREE.GridHelper | null>(null);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf7fafc);
    sceneRef.current = scene;

    // Camera
    const width = mount.clientWidth;
    const height = mount.clientHeight;
    const camera = new THREE.PerspectiveCamera(60, width / height, 1, 5000);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setSize(width, height);
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);

    // Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Grid
    const grid = new THREE.GridHelper(2000, 200, 0xe4e4e7, 0xe4e4e7);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.33;
    grid.position.y = -40;
    scene.add(grid);
    gridRef.current = grid;

    // Lighting
    const light = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(light);

    // Resize handler
    const handleResize = () => {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      if (gridRef.current) {
        scene.remove(gridRef.current);
        (gridRef.current.geometry as THREE.BufferGeometry).dispose();
      }
      scene.clear();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  // Draw or update trajectory objects when points or pointSize change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    // Remove old objects
    objectsRef.current.forEach((obj) => {
      if (obj instanceof THREE.Mesh) {
        (obj.geometry as THREE.BufferGeometry).dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
      scene.remove(obj);
    });
    objectsRef.current = [];

    if (!points || points.length === 0) return;

    const groundY = -40;
    const scale = 50;

    // Find minY after scaling
    const minY = Math.min(...points.map((p) => p.y * scale));
    // Offset so the lowest point is at least pointSize above the ground (floor)
    const yOffset = minY < groundY + pointSize ? groundY + pointSize - minY : 0;

    // Draw Points (spheres)
    points.forEach((point, idx) => {
      const color = idx === 0 ? 0xf87171 : 0x14b8a6; // red=start, teal=others
      const geometry = new THREE.SphereGeometry(pointSize, 16, 16);
      const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.08,
        metalness: 0.1,
        roughness: 0.6,
      });
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.set(
        point.x * scale,
        point.y * scale + yOffset,
        point.z * scale
      );
      scene.add(sphere);
      objectsRef.current.push(sphere);
    });

    // Fit camera to trajectory
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (camera) {
      const box = new THREE.Box3();
      points.forEach((p) =>
        box.expandByPoint(
          new THREE.Vector3(p.x * scale, p.y * scale + yOffset, p.z * scale)
        )
      );
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z, 1);
      camera.position.set(
        center.x + maxDim * 1.7,
        center.y + maxDim * 1.2,
        center.z + maxDim * 1.7
      );
      camera.lookAt(center);
      controls?.target.copy(center);
      controls?.update();
    }
  }, [JSON.stringify(points), pointSize]);

  // Animation Loop
  useEffect(() => {
    let frameId: number;
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!renderer || !scene || !camera || !controls) return;

    const animate = () => {
      controls.update();
      renderer.render(scene, camera);
      frameId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={className}
      style={{
        width: "100%",
        height: "100%",
        minHeight: 300,
        ...style,
      }}
    />
  );
};

export default Trajectory3DViewer;
