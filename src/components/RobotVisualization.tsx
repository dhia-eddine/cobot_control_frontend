// RobotVisualization.tsx
"use client";
import React, { useRef, useEffect, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
interface RobotJoint {
  baseRotation: number;
  shoulder: number;
  elbow: number;
  wrist1: number;
  wrist2: number;
  wrist3: number;
}

interface RobotVisualizationProps {
  jointPositions: RobotJoint;
}

const RobotVisualization: React.FC<RobotVisualizationProps> = ({
  jointPositions,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const robotRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  // Initialize Three.js scene
  useEffect(() => {
    if (!containerRef.current) return;

    // Create scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf0f0f0);
    sceneRef.current = scene;

    // Create camera
    const camera = new THREE.PerspectiveCamera(
      75,
      containerRef.current.clientWidth / containerRef.current.clientHeight,
      0.1,
      1000
    );
    camera.position.set(2, 2, 2);
    cameraRef.current = camera;

    // Create renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(
      containerRef.current.clientWidth,
      containerRef.current.clientHeight
    );
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Add controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controlsRef.current = controls;

    // Add grid and axes
    const gridHelper = new THREE.GridHelper(10, 10);
    scene.add(gridHelper);

    const axesHelper = new THREE.AxesHelper(5);
    scene.add(axesHelper);

    // Add lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(5, 10, 7.5);
    scene.add(directionalLight);

    // Create robot model
    createRobotModel();

    // Animation loop
    const animate = () => {
      requestAnimationFrame(animate);
      if (controlsRef.current) {
        controlsRef.current.update();
      }
      if (rendererRef.current && sceneRef.current && cameraRef.current) {
        rendererRef.current.render(sceneRef.current, cameraRef.current);
      }
    };
    animate();

    // Clean up
    return () => {
      if (rendererRef.current && containerRef.current) {
        containerRef.current.removeChild(rendererRef.current.domElement);
      }
      rendererRef.current?.dispose();
    };
  }, []);

  // Create robot model function
  const createRobotModel = () => {
    if (!sceneRef.current) return;

    const robot = new THREE.Group();
    sceneRef.current.add(robot);
    robotRef.current = robot;

    // Base
    const baseGeometry = new THREE.CylinderGeometry(0.5, 0.5, 0.2, 32);
    const baseMaterial = new THREE.MeshPhongMaterial({ color: 0x888888 });
    const base = new THREE.Mesh(baseGeometry, baseMaterial);
    robot.add(base);

    // Arm segments
    const arm1 = createArmSegment(0x4285f4, 0.15, 1.2);
    arm1.position.y = 0.6;
    arm1.name = "shoulder";
    base.add(arm1);

    const arm2 = createArmSegment(0x4285f4, 0.12, 1);
    arm2.position.y = 1;
    arm2.name = "elbow";
    arm1.add(arm2);

    const arm3 = createArmSegment(0x4285f4, 0.1, 0.8);
    arm3.position.y = 0.9;
    arm3.name = "wrist1";
    arm2.add(arm3);

    const arm4 = createArmSegment(0xa0a0a0, 0.08, 0.3);
    arm4.position.y = 0.4;
    arm4.name = "wrist2";
    arm3.add(arm4);

    const endEffector = createEndEffector();
    endEffector.position.y = 0.2;
    endEffector.name = "wrist3";
    arm4.add(endEffector);

    // Initial position
    updateRobotPosition({
      baseRotation: 0,
      shoulder: 0,
      elbow: 0,
      wrist1: 0,
      wrist2: 0,
      wrist3: 0,
    });
  };

  // Helper function to create arm segments
  const createArmSegment = (color: number, radius: number, length: number) => {
    const group = new THREE.Group();

    // Joint sphere
    const jointGeometry = new THREE.SphereGeometry(radius * 1.2, 32, 32);
    const jointMaterial = new THREE.MeshPhongMaterial({ color: color });
    const joint = new THREE.Mesh(jointGeometry, jointMaterial);
    group.add(joint);

    // Arm cylinder
    const armGeometry = new THREE.CylinderGeometry(radius, radius, length, 32);
    const armMaterial = new THREE.MeshPhongMaterial({ color: 0xcccccc });
    const arm = new THREE.Mesh(armGeometry, armMaterial);
    arm.position.y = length / 2;
    group.add(arm);

    return group;
  };

  // Create end effector
  const createEndEffector = () => {
    const group = new THREE.Group();

    // Main body
    const bodyGeometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
    const bodyMaterial = new THREE.MeshPhongMaterial({ color: 0x333333 });
    const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
    group.add(body);

    return group;
  };

  // Update robot position based on joint values
  const updateRobotPosition = (joints: RobotJoint) => {
    if (!robotRef.current) return;

    const base = robotRef.current;
    base.rotation.y = THREE.MathUtils.degToRad(joints.baseRotation);

    const shoulder = base.getObjectByName("shoulder");
    if (shoulder) {
      shoulder.rotation.z = THREE.MathUtils.degToRad(joints.shoulder);
    }

    const elbow = shoulder?.getObjectByName("elbow");
    if (elbow) {
      elbow.rotation.z = THREE.MathUtils.degToRad(joints.elbow);
    }

    const wrist1 = elbow?.getObjectByName("wrist1");
    if (wrist1) {
      wrist1.rotation.z = THREE.MathUtils.degToRad(joints.wrist1);
    }

    const wrist2 = wrist1?.getObjectByName("wrist2");
    if (wrist2) {
      wrist2.rotation.x = THREE.MathUtils.degToRad(joints.wrist2);
    }

    const wrist3 = wrist2?.getObjectByName("wrist3");
    if (wrist3) {
      wrist3.rotation.y = THREE.MathUtils.degToRad(joints.wrist3);
    }
  };

  // Update robot when joint positions change
  useEffect(() => {
    updateRobotPosition(jointPositions);
  }, [jointPositions]);

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (containerRef.current && rendererRef.current && cameraRef.current) {
        const width = containerRef.current.clientWidth;
        const height = containerRef.current.clientHeight;

        rendererRef.current.setSize(width, height);
        cameraRef.current.aspect = width / height;
        cameraRef.current.updateProjectionMatrix();
      }
    };

    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return <div ref={containerRef} className="w-full h-full" />;
};

export default RobotVisualization;
