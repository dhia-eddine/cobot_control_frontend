import * as THREE from "three";
import { PaintField } from "@/lib/paint/deposit";
import { DIM, fixtureHalf, FACES, GEAR_TEETH, gearRadius, type PartKind } from "@/lib/paint/parts";
import { filletProfile } from "./ur10eModel";

const hole = (shape: THREE.Shape, x: number, y: number, r: number) =>
  shape.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));

function roundRect(w: number, h: number, r: number, x = 0, y = 0): THREE.Shape {
  const s = new THREE.Shape();
  const l = x - w / 2, b = y - h / 2;
  s.moveTo(l + r, b).lineTo(l + w - r, b).absarc(l + w - r, b + r, r, -Math.PI / 2, 0, false);
  s.lineTo(l + w, b + h - r).absarc(l + w - r, b + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(l + r, b + h).absarc(l + r, b + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(l, b + r).absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

function ring(outer: number, inner: number): THREE.Shape {
  const s = new THREE.Shape().absarc(0, 0, outer, 0, Math.PI * 2, false);
  hole(s, 0, 0, inner);
  return s;
}

/** Extruded from z0 to z1 with a small chamfer that catches the light. */
function extrude(shape: THREE.Shape, z0: number, z1: number, bevel = 0.004): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: z1 - z0 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: 40,
  });
  return g.translate(0, 0, z0 + bevel);
}

/** Geometry in part units (fractions of the size); matches partHeight() in lib/paint/parts. */
function buildGeometries(kind: PartKind): THREE.BufferGeometry[] {
  switch (kind) {
    case "plate": {
      const p = DIM.plate;
      const s = roundRect(1, p.w, p.corner);
      for (const i of [-1, 1]) for (const j of [-1, 1]) hole(s, i * (0.5 - p.holeInset), j * (p.w / 2 - p.holeInset), p.hole);
      return [extrude(s, 0, p.t)];
    }
    case "gear": {
      const g = DIM.gear;
      const rim = new THREE.Shape();
      const n = GEAR_TEETH * 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, r = gearRadius(a);
        if (i) rim.lineTo(r * Math.cos(a), r * Math.sin(a));
        else rim.moveTo(r * Math.cos(a), r * Math.sin(a));
      }
      rim.closePath();
      hole(rim, 0, 0, g.rim);
      return [extrude(rim, 0, g.t), extrude(ring(g.rim + 0.01, g.hub - 0.01), 0.02, g.web), extrude(ring(g.hub, g.bore), 0, g.t)];
    }
    case "flange": {
      const f = DIM.flange;
      const s = ring(0.5, f.bore + 0.01);
      for (let i = 0; i < f.bolts; i++) {
        const a = (i / f.bolts) * Math.PI * 2;
        hole(s, f.boltR * Math.cos(a), f.boltR * Math.sin(a), f.hole);
      }
      return [extrude(s, 0, f.t), extrude(ring(f.hub, f.bore), 0, f.hubT, 0.006)];
    }
    case "bracket": {
      const b = DIM.bracket;
      const s = roundRect(1, b.w, 0.012);
      for (const x of [-0.27, 0.27]) s.holes.push(new THREE.Path(roundRect(b.slotL, b.slotW, b.slotW / 2 - 1e-4, x, -0.03).getPoints(12).reverse()));
      return [extrude(s, 0, b.t), extrude(roundRect(1, b.wallT, 0.012, 0, b.w / 2 - b.wallT / 2), 0, b.wallH)];
    }
    case "pipe": {
      const { r } = DIM.pipe;
      const wall = r * 0.82;
      const profile = filletProfile([[wall, -0.5], [r, -0.5], [r, 0.5], [wall, 0.5]], 0.006);
      const outer = new THREE.LatheGeometry(profile, 96).rotateZ(-Math.PI / 2).translate(0, 0, r);
      const inner = new THREE.LatheGeometry([new THREE.Vector2(wall, 0.5), new THREE.Vector2(wall, -0.5)], 96).rotateZ(-Math.PI / 2).translate(0, 0, r);
      return [outer, inner];
    }
    case "housing": {
      const h = DIM.housing;
      const out = [extrude(roundRect(1, h.w, h.corner), 0, h.t, 0.014), extrude(ring(h.boss, h.bore), h.t - 0.02, h.bossT, 0.006)];
      for (const i of [-1, 1]) for (const j of [-1, 1]) {
        const bolt = new THREE.CylinderGeometry(h.bolt, h.bolt, h.boltT - h.t + 0.01, 6).rotateX(Math.PI / 2);
        out.push(bolt.translate(i * (0.5 - h.inset), j * (h.w / 2 - h.inset), (h.boltT + h.t - 0.01) / 2));
      }
      return out;
    }
  }
}

export interface PartMesh {
  root: THREE.Group;
  /** Meshes that can be drawn on. */
  surface: THREE.Mesh[];
  setGlueColor(color: string): void;
  /** Call after the field changed. */
  refresh(): void;
  dispose(): void;
}

/** The part on its fixture. Wet glue is shaded from the paint field, so it appears exactly where it was sprayed. */
export function createPartMesh(kind: PartKind, field: PaintField): PartMesh {
  const S = field.part.size / 1000;
  const trash: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => (trash.push(x), x);
  const root = new THREE.Group();

  const N = PaintField.N;
  const map = track(new THREE.DataTexture(field.bytes, N, N * FACES.length, THREE.RGFormat, THREE.UnsignedByteType));
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  const uniforms = {
    uFilm: { value: map }, uGlue: { value: new THREE.Color() },
    uGrid: { value: new THREE.Vector3(field.extent, field.sideFrom, S) }, // size and start of the grids, part size
    uOut: { value: field.outward.map((n) => new THREE.Vector2(...n)) }, // outward normal per face
  };

  const paintable = (params: THREE.MeshStandardMaterialParameters) => {
    const mat = track(new THREE.MeshStandardMaterial(params));
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vPartPos; varying vec3 vPartNormal;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPartPos = position; vPartNormal = normal;");
      sh.fragmentShader = sh.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vPartPos; varying vec3 vPartNormal; uniform sampler2D uFilm; uniform vec3 uGlue; uniform vec3 uGrid; uniform vec2 uOut[5];"
        )
        .replace(
          "#include <metalnessmap_fragment>",
          `#include <metalnessmap_fragment>
          // Film thickness relative to the target, taken from the face this bit of surface belongs to
          vec2 at = vPartPos.xy / uGrid.x + 0.5;
          float film = texture2D(uFilm, vec2(at.x, at.y / 5.0)).r * smoothstep(-0.02, 0.3, vPartNormal.z);
          for (int f = 1; f < 5; f++) {
            float facing = dot(vPartNormal.xy, uOut[f]);
            if (facing < 0.1) continue;
            float along = f < 3 ? vPartPos.x : vPartPos.y;
            vec2 side = texture2D(uFilm, vec2(along / uGrid.x + 0.5, (float(f) + (vPartPos.z - uGrid.y) / uGrid.x) / 5.0)).rg;
            float behind = (side.g - 0.5) - dot(vPartPos.xy, uOut[f]) / uGrid.z; // hidden by material in front of it
            film = max(film, side.r * smoothstep(0.1, 0.45, facing) * (1.0 - smoothstep(0.02, 0.04, behind)));
          }
          film *= 1.992;
          float glue = smoothstep(0.02, 0.5, film);
          vec3 wet = uGlue * (1.04 - 0.22 * smoothstep(1.0, 1.95, film));
          diffuseColor.rgb = mix(diffuseColor.rgb, wet, glue);
          roughnessFactor = mix(roughnessFactor, 0.16, glue);
          metalnessFactor = mix(metalnessFactor, 0.0, glue);`
        );
    };
    return mat;
  };

  const metal = paintable({ color: 0xaab0b7, metalness: 0.9, roughness: 0.38 });
  const surface = buildGeometries(kind).map((g) => {
    const mesh = new THREE.Mesh(track(g.scale(S, S, S)), metal);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
    return mesh;
  });

  // Fixture: masking mat on a steel table with a pedestal down to the floor
  const [w, h] = fixtureHalf(field.part).map((x) => 2 * x);
  const add = (g: THREE.BufferGeometry, mat: THREE.Material) => {
    const mesh = new THREE.Mesh(track(g), mat);
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  };
  const steel = track(new THREE.MeshStandardMaterial({ color: 0x868d96, metalness: 0.7, roughness: 0.42 }));
  const dark = track(new THREE.MeshStandardMaterial({ color: 0x2a2f36, metalness: 0.4, roughness: 0.5 }));
  add(extrude(roundRect(w - 0.012, h - 0.012, 0.012), -0.003, -0.0002, 0.0008), paintable({ color: 0x4a5159, metalness: 0, roughness: 0.92 }));
  add(extrude(roundRect(w, h, 0.016), -0.015, -0.003, 0.002), steel);
  const floor = -field.part.z;
  const leg = -0.015 - floor;
  if (field.part.mount === "upright") {
    // Back plate standing on its lower edge: "down" is -Y in the part frame
    const y = -h / 2, len = field.part.z;
    add(new THREE.CylinderGeometry(0.02, 0.032, len, 40).translate(0, y - len / 2, -0.009), dark);
    add(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 48).translate(0, y - len + 0.006, -0.009), dark);
    add(new THREE.BoxGeometry(0.09, 0.022, 0.04).translate(0, y - 0.004, -0.012), dark);
  } else if (leg > 0.01) {
    add(new THREE.CylinderGeometry(0.032, 0.038, leg, 40).rotateX(Math.PI / 2).translate(0, 0, floor + leg / 2), dark);
    add(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 48).rotateX(Math.PI / 2).translate(0, 0, floor + 0.006), dark);
  }

  return {
    root,
    surface,
    // A little darker than its swatch: the lamps of the room make up for it
    setGlueColor: (c) => void uniforms.uGlue.value.set(c).multiplyScalar(0.72),
    refresh: () => void (map.needsUpdate = true),
    dispose: () => trash.forEach((x) => x.dispose()),
  };
}
