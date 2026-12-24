import * as THREE from "three";
import type { ReachRing } from "@/lib/paint/reach";
import { clearGroup, thickLine } from "./path";
import { asMark, type RoomColors } from "./studio";

const TOO_CLOSE = new THREE.Color(0xe5202f);

/** The space the arm reaches (see lib/paint/reach) as a glass bell, and on the floor its edge and the space too close to the base. */
export function createReachZone(parent: THREE.Object3D) {
  const group = new THREE.Group();
  parent.add(group);
  const circle = (r: number, z: number, n = 128) =>
    Array.from({ length: n }, (_, i) => {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      return [r * Math.cos(a), r * Math.sin(a), z, r * Math.cos(b), r * Math.sin(b), z];
    }).flat();
  return {
    group,
    draw(rings: ReachRing[], { ink }: RoomColors) {
      clearGroup(group);
      if (rings.length < 2) return;
      // Bright only where one looks along the surface, like the edge of a glass
      const bell = new THREE.Mesh(
        new THREE.LatheGeometry(rings.map((r) => new THREE.Vector2(r.max, r.z)), 96),
        new THREE.ShaderMaterial({
          uniforms: { uInk: { value: ink } },
          vertexShader: `varying float vEdge;
            void main() {
              vec4 at = modelViewMatrix * vec4(position, 1.0);
              vEdge = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-at.xyz)));
              gl_Position = projectionMatrix * at;
            }`,
          fragmentShader: "varying float vEdge; uniform vec3 uInk;\nvoid main() { gl_FragColor = vec4(uInk, 0.018 + 0.2 * pow(vEdge, 4.0));\n#include <colorspace_fragment>\n}",
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        })
      );
      bell.rotation.x = Math.PI / 2; // the lathe turns around Y, the robot around Z
      bell.renderOrder = -1;
      group.add(bell);
      const far = Math.max(...rings.map((r) => r.max)), near = Math.min(...rings.map((r) => r.min));
      group.add(thickLine(circle(far, 0.002, 180), { color: ink, width: 2, opacity: 0.45, dash: 0.03 }));
      group.add(thickLine(circle(near, 0.002, 72), { color: TOO_CLOSE, width: 2, opacity: 0.8, dash: 0.02 }));
      asMark(group);
    },
    dispose: () => clearGroup(group),
  };
}
