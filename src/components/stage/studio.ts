import * as THREE from "three";

/** The colours of the room the robot stands in, read from the page (see "rooms" in globals.css). */
export interface RoomColors {
  room: THREE.Color;
  ink: THREE.Color;
  /** For the path of the tool. */
  line: THREE.Color;
  night: boolean;
}

const hsl = (value: string) => {
  const [h, s, l] = value.trim().split(/\s+/);
  return new THREE.Color().setStyle(`hsl(${parseFloat(h)}, ${s}, ${l})`);
};

export function readRoom(el: Element): RoomColors {
  const style = getComputedStyle(el);
  const get = (name: string) => hsl(style.getPropertyValue(name) || "0 0% 50%");
  return { room: get("--room"), ink: get("--room-ink"), line: get("--room-path"), night: document.documentElement.classList.contains("dark") };
}

/** Objects on this layer throw no shadow on the floor: lines, marks and other things that are not really there. */
export const MARKS_LAYER = 1;
export const asMark = <T extends THREE.Object3D>(o: T): T => {
  o.traverse((c) => c.layers.set(MARKS_LAYER));
  return o;
};

/**
 * What the metal of the arm reflects: lamps of a photo studio, and walls in the colour of the room. So an arm in a red
 * room is red at its edges.
 */
export function createEnvironment(renderer: THREE.WebGLRenderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  let target: THREE.WebGLRenderTarget | null = null;
  return {
    update({ room: wallColor, night }: RoomColors): THREE.Texture {
      // Half the colour is enough: the arm stays an arm of aluminium, and does not turn to gold in an amber room
      const { l } = wallColor.getHSL({ h: 0, s: 0, l: 0 });
      const room = wallColor.clone().lerp(new THREE.Color(l, l, l), 0.55);
      const scene = new THREE.Scene();
      const trash: { dispose(): void }[] = [];
      const wall = (w: number, h: number, at: [number, number, number], color: THREE.Color, power: number) => {
        const geometry = new THREE.PlaneGeometry(w, h);
        const material = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(power), side: THREE.DoubleSide });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(...at);
        mesh.lookAt(0, 0.6, 0);
        scene.add(mesh);
        trash.push(geometry, material);
      };
      const white = new THREE.Color(1, 1, 1);
      const shell = new THREE.SphereGeometry(12, 32, 16);
      const paint = new THREE.MeshBasicMaterial({ color: room.clone().multiplyScalar(night ? 0.9 : 0.85), side: THREE.BackSide });
      scene.add(new THREE.Mesh(shell, paint));
      trash.push(shell, paint);
      // One large lamp overhead, a strip on either side for the long lines on the tubes, and dark flags that give them an edge
      const dim = night ? 0.85 : 1;
      wall(5, 3.4, [1, 5.5, 1.5], white, 7 * dim);
      wall(0.9, 6, [-5, 2, 2.2], white, 6 * dim);
      wall(0.55, 6, [5, 2, 3.2], white, 7 * dim);
      wall(5, 1.2, [0, 2.4, -6], white, 2.6 * dim);
      const dark = new THREE.Color(0.012, 0.016, 0.018);
      wall(1.6, 6, [-3.4, 1.4, 4.4], dark, 1);
      wall(1.3, 6, [5.4, 1.4, 0.6], dark, 1);
      wall(8, 8, [0, -2.4, 0], room.clone().lerp(dark, night ? 0.75 : 0.45), 1);
      const next = pmrem.fromScene(scene, 0.02);
      trash.forEach((t) => t.dispose());
      target?.dispose();
      target = next;
      return next.texture;
    },
    dispose() {
      target?.dispose();
      pmrem.dispose();
    },
  };
}

const CONTACT = 3.4; // m, side of the floor that is looked at
const CONTACT_HEIGHT = 0.42; // m, things above this leave no contact shadow

/** The soft dark patch where something stands on the floor or comes close to it: seen from below, then blurred. */
export function createContactShadow(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const SIZE = 512;
  const make = () => {
    const t = new THREE.WebGLRenderTarget(SIZE, SIZE);
    t.texture.generateMipmaps = false;
    return t;
  };
  const [a, b] = [make(), make()];
  const geometry = new THREE.PlaneGeometry(CONTACT, CONTACT);
  const material = new THREE.MeshBasicMaterial({ map: a.texture, transparent: true, opacity: 0.62, depthWrite: false, toneMapped: false });
  const plane = new THREE.Mesh(geometry, material);
  plane.rotation.x = -Math.PI / 2;
  plane.scale.y = -1; // the camera below sees it mirrored
  plane.position.y = 0.0006;
  plane.layers.set(MARKS_LAYER);
  plane.renderOrder = -3;
  material.side = THREE.DoubleSide;
  scene.add(plane);

  const camera = new THREE.OrthographicCamera(-CONTACT / 2, CONTACT / 2, CONTACT / 2, -CONTACT / 2, 0, CONTACT_HEIGHT);
  camera.rotation.x = Math.PI / 2; // looks up
  camera.updateMatrixWorld();

  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.blending = THREE.NoBlending;
  depth.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      "gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );",
      "float near = 1.0 - fragCoordZ; gl_FragColor = vec4( vec3( 0.0 ), near * near );"
    );
  };
  const blurMaterial = new THREE.ShaderMaterial({
    uniforms: { map: { value: null as THREE.Texture | null }, step: { value: new THREE.Vector2() } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: `varying vec2 vUv; uniform sampler2D map; uniform vec2 step;
      void main() {
        float sum = 0.0, weight = 0.0;
        for (int i = -7; i <= 7; i++) {
          float w = exp(-float(i * i) / 24.0);
          sum += texture2D(map, vUv + step * float(i)).a * w; weight += w;
        }
        gl_FragColor = vec4(0.0, 0.0, 0.0, sum / weight);
      }`,
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const quadScene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial);
  quad.frustumCulled = false;
  quadScene.add(quad);
  const flat = new THREE.Camera();
  const blur = (px: number) => {
    for (const [from, to, x, y] of [[a, b, px, 0], [b, a, 0, px]] as const) {
      blurMaterial.uniforms.map.value = from.texture;
      blurMaterial.uniforms.step.value.set(x / SIZE, y / SIZE);
      renderer.setRenderTarget(to);
      renderer.render(quadScene, flat);
    }
  };

  return {
    setStrength: (v: number) => void (material.opacity = v),
    render() {
      const shadows = renderer.shadowMap.enabled;
      const environment = scene.environment;
      renderer.shadowMap.enabled = false;
      scene.environment = null;
      scene.overrideMaterial = depth;
      renderer.setRenderTarget(a);
      renderer.clear();
      renderer.render(scene, camera); // layer 0 only: no marks
      scene.overrideMaterial = null;
      blur(3.2);
      blur(1.3);
      renderer.setRenderTarget(null);
      renderer.shadowMap.enabled = shadows;
      scene.environment = environment;
    },
    dispose() {
      a.dispose();
      b.dispose();
      geometry.dispose();
      material.dispose();
      depth.dispose();
      blurMaterial.dispose();
      quad.geometry.dispose();
    },
  };
}

/** Painted on the floor around the base: how far the job is, one mark for every tenth. */
export function createFloorRing() {
  const geometry = new THREE.RingGeometry(0.3, 0.352, 180, 1);
  const uniforms = { uInk: { value: new THREE.Color() }, uDone: { value: 0 }, uShow: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vAt; uniform vec3 uInk; uniform float uDone, uShow;
      void main() {
        float turn = fract(atan(vAt.x, vAt.y) / 6.2831853 + 1.0); // from the far side, clockwise
        float r = length(vAt);
        float gap = 1.0 - smoothstep(0.0022, 0.0042, abs(fract(turn * 10.0 + 0.5) - 0.5) * 0.628 * r);
        float done = 1.0 - smoothstep(uDone - 0.0006, uDone + 0.0006, turn);
        float band = mix(0.0, 1.0, smoothstep(0.332, 0.334, r)); // a thin track, and the full width where it is done
        float a = max(done, band * 0.3) * (1.0 - gap);
        gl_FragColor = vec4(uInk, a * uShow);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = asMark(new THREE.Mesh(geometry, material));
  mesh.position.z = 0.0022; // base frame, Z up
  mesh.renderOrder = -2;
  let target: number | null = null;
  return {
    mesh,
    /** 0 to 1, or null when there is nothing to show. */
    set: (done: number | null) => void (target = done),
    setInk: (c: THREE.Color) => void uniforms.uInk.value.copy(c),
    update(dt: number): boolean {
      const ease = 1 - Math.exp(-6 * dt);
      const show = target === null ? 0 : 1, done = target ?? uniforms.uDone.value;
      const moved = Math.abs(show - uniforms.uShow.value) > 0.002 || Math.abs(done - uniforms.uDone.value) > 0.0004;
      uniforms.uShow.value += (show - uniforms.uShow.value) * ease;
      uniforms.uDone.value += (done - uniforms.uDone.value) * (done < uniforms.uDone.value ? 1 : ease);
      mesh.visible = uniforms.uShow.value > 0.004;
      return moved;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** For the editor: a grid of 100 mm on the table, with the directions in which X and Y of the robot count. */
export function createFloorGrid() {
  const geometry = new THREE.PlaneGeometry(4, 4);
  const uInk = { value: new THREE.Color() };
  const material = new THREE.ShaderMaterial({
    uniforms: { uInk },
    transparent: true,
    depthWrite: false,
    vertexShader: "varying vec2 vAt; void main() { vAt = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 vAt; uniform vec3 uInk;
      float grid(float size, float width) {
        vec2 g = vAt / size, w = fwidth(g) * width;
        vec2 d = abs(fract(g - 0.5) - 0.5);
        vec2 l = 1.0 - smoothstep(w * 0.5, w * 1.5, d);
        return max(l.x, l.y);
      }
      void main() {
        vec2 w = fwidth(vAt);
        float axis = max(1.0 - smoothstep(w.x, w.x * 2.4, abs(vAt.x)), 1.0 - smoothstep(w.y, w.y * 2.4, abs(vAt.y)));
        float a = max(max(grid(0.1, 0.9) * 0.13, grid(0.5, 1.2) * 0.26), axis * 0.5);
        gl_FragColor = vec4(uInk, a * (1.0 - smoothstep(0.9, 1.7, length(vAt))));
        #include <colorspace_fragment>
      }`,
  });
  const group = new THREE.Group();
  const plane = new THREE.Mesh(geometry, material);
  plane.position.z = 0.0012;
  plane.renderOrder = -2;
  group.add(plane);
  const labels: { sprite: THREE.Sprite; text: string }[] = [];
  for (const [text, x, y] of [["X", 1.25, 0], ["−X", -1.25, 0], ["Y", 0, 1.25], ["−Y", 0, -1.25]] as const) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    sprite.position.set(x, y, 0.03);
    sprite.scale.setScalar(0.1);
    group.add(sprite);
    labels.push({ sprite, text });
  }
  asMark(group);
  return {
    group,
    setInk(c: THREE.Color) {
      uInk.value.copy(c);
      for (const { sprite, text } of labels) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 96;
        const g = canvas.getContext("2d")!;
        g.font = `700 52px ${getComputedStyle(document.body).fontFamily}`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillStyle = `#${c.getHexString()}`;
        g.fillText(text, 48, 50);
        sprite.material.map?.dispose();
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        sprite.material.map = map;
        sprite.material.needsUpdate = true;
      }
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      for (const { sprite } of labels) {
        sprite.material.map?.dispose();
        sprite.material.dispose();
      }
    },
  };
}
