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
}

/**
 * 3D Trajectory Viewer using Three.js
 * - Infinite ground grid (square web) as background
 * - Spheres at each point (red=start, teal=others)
 * - Path as a line
 * - 3D axes and orbit/zoom
 * - Cleans up properly on unmount
 * - Responsive, fits circular or rectangular container
 */
const Trajectory3DViewer: React.FC<Trajectory3DViewerProps> = ({
  points,
  className,
  style,
}) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const objectsRef = useRef<THREE.Object3D[]>([]);
  const groundRef = useRef<THREE.GridHelper | null>(null);

  // --- Helper: Add an infinite grid ground (squares) ---
  function addInfiniteGround(scene: THREE.Scene) {
    // Clean up any previous grid
    if (groundRef.current) {
      scene.remove(groundRef.current);
      (groundRef.current.geometry as THREE.BufferGeometry).dispose();
      // material is shared, no need to dispose
      groundRef.current = null;
    }
    // Large grid, faded, looks infinite under camera
    const size = 2000; // big enough for most scenes
    const divisions = 200;
    const grid = new THREE.GridHelper(size, divisions, 0xe4e4e7, 0xe4e4e7);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.33;
    // Lower the grid a bit so it doesn't overlap the axes
    grid.position.y = -40;
    scene.add(grid);
    groundRef.current = grid;
  }

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Scene and Renderer
    const width = mount.clientWidth;
    const height = mount.clientHeight;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf7fafc); // light gray-blue
    sceneRef.current = scene;

    // Camera with auto-fit
    const camera = new THREE.PerspectiveCamera(60, width / height, 1, 5000);
    cameraRef.current = camera;

    // Renderer with antialiasing
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setClearColor(0x000000, 0); // transparent bg
    renderer.setSize(width, height);
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);

    // Orbit Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.1;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // Axes Helper

    // Lighting
    const light = new THREE.AmbientLight(0xffffff, 0.8);
    scene.add(light);

    // Add infinite ground grid
    addInfiniteGround(scene);

    // Responsive resize
    function handleResize() {
      if (!mount) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", handleResize);

    // Cleanup
    return () => {
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      renderer.dispose();
      // Clean up grid
      if (groundRef.current) {
        scene.remove(groundRef.current);
        (groundRef.current.geometry as THREE.BufferGeometry).dispose();
        groundRef.current = null;
      }
      scene.clear();
      mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line
  }, []);

  // Draw or update trajectory objects when points change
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

    if (!points || points.length === 0) {
      return;
    }
    const groundY = -40;
    const minY = Math.min(...points.map((p) => p.y));
    const yOffset = minY < groundY + 2.5 ? groundY + 2.5 - minY : 0;

    // Draw Points (spheres)
    points.forEach((point, idx) => {
      const color = idx === 0 ? 0xf87171 : 0x14b8a6; // red or teal
      const geometry = new THREE.SphereGeometry(2.5, 16, 16);
      const material = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.08,
        metalness: 0.1,
        roughness: 0.6,
      });
      const sphere = new THREE.Mesh(geometry, material);
      sphere.position.set(point.x, point.y + yOffset, point.z);
      scene.add(sphere);
      objectsRef.current.push(sphere);
    });

    // Draw lines
    /* if (points.length > 1) {
      const path = new THREE.BufferGeometry().setFromPoints(
        points.map((p) => new THREE.Vector3(p.x, p.y, p.z))
      );
      const material = new THREE.LineBasicMaterial({
        color: 0x7c3aed, // purple
        linewidth: 3,
      });
      const line = new THREE.Line(path, material);
      scene.add(line);
      objectsRef.current.push(line);
    }*/

    // Fit camera to trajectory
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (camera && points.length > 0) {
      // Find bounding box
      const box = new THREE.Box3();
      points.forEach((p) =>
        box.expandByPoint(new THREE.Vector3(p.x, p.y + yOffset, p.z))
      );
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z);
      camera.position.set(
        center.x + maxDim * 1.7,
        center.y + maxDim * 1.2,
        center.z + maxDim * 1.7
      );
      camera.lookAt(center);
      controls?.target.copy(center);
      controls?.update();
    }
    // eslint-disable-next-line
  }, [JSON.stringify(points)]);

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
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        width: "100%",
        height: "100%",
        minHeight: 300,
        background: "#f7fafc",
        ...style,
      }}
      className={className}
    >
      <div
        ref={mountRef}
        style={{
          width: "100%",
          aspectRatio: "1/1",
          overflow: "hidden",
          background: "#f7fafc",
        }}
      />
    </div>
  );
};

export default Trajectory3DViewer;
