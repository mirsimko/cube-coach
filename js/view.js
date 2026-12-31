// The 3D cube: drawing, turn animation, arrows and touch. It never decides what a
// turn means. It animates the entry from the move table, then repaints from the state.

import * as THREE from '../vendor/three.module.js';
import { MOVES, NORMAL, STICKERS, STICKER_COLOUR, applyMove, moveFor, solved } from './cube.js';

const PAINT = { y: 0xffd400, w: 0xffffff, g: 0x00a04a, b: 0x0a4fe0, o: 0xff7a00, r: 0xc8001e };
const PLASTIC = 0x17141f;
const HIDDEN = 0x8d86a3;
const POINTER = 0xf0147f;
const HOME = { yaw: 0.56, pitch: 0.52 };
const QUARTER = Math.PI / 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

function roundedSquare(size, radius) {
  const h = size / 2;
  const s = new THREE.Shape();
  s.moveTo(-h + radius, -h);
  s.lineTo(h - radius, -h); s.quadraticCurveTo(h, -h, h, -h + radius);
  s.lineTo(h, h - radius); s.quadraticCurveTo(h, h, h - radius, h);
  s.lineTo(-h + radius, h); s.quadraticCurveTo(-h, h, -h, h - radius);
  s.lineTo(-h, -h + radius); s.quadraticCurveTo(-h, -h, -h + radius, -h);
  return s;
}

function canvasTexture(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class CubeView {
  // onSwipe(move) returns true to keep the learner's turn, false to take it back.
  // onLook(move) asks the same when looking around has brought another side to the front.
  // onSwiped(move) follows when a kept turn has finished.
  constructor(canvas, { onSwipe, onLook, onSwiped }) {
    this.canvas = canvas;
    this.handlers = { onSwipe, onLook, onSwiped };
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(28, 1, 1, 60);
    this.look = { ...HOME };
    this.aim = { ...HOME };
    this.state = solved();
    this.marks = { show: null, focus: null };
    this.tween = null;
    this.drag = null;
    this.resters = new Map(); // other fingers and palms on the screen, in the games

    const sun = new THREE.DirectionalLight(0xffffff, 1.9);
    sun.position.set(2.5, 5, 4);
    this.camera.add(sun);
    this.scene.add(this.camera, new THREE.HemisphereLight(0xffffff, 0xf1ecff, 2.1));

    this.buildCube();
    this.arrow = new THREE.Group();
    this.scene.add(this.arrow);

    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(canvas.parentElement);
    this.resize();
    this.listen();
    canvas.addEventListener('webglcontextrestored', () => this.refresh());
    document.addEventListener('visibilitychange', () => this.refresh());
  }

  // ---- building ----

  buildCube() {
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.root.add(this.pivot);
    this.scene.add(this.root);

    const body = new THREE.ExtrudeGeometry(roundedSquare(0.86, 0.1), {
      depth: 0.86, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 5,
    }).translate(0, 0, -0.43);
    const plastic = new THREE.MeshStandardMaterial({ color: PLASTIC, roughness: 0.55 });
    const plate = new THREE.ExtrudeGeometry(roundedSquare(0.78, 0.15), {
      depth: 0.01, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 6,
    });
    const letterPlane = new THREE.PlaneGeometry(0.5, 0.5);
    this.letterTextures = Object.fromEntries(Object.keys(PAINT).map((c) => [c, canvasTexture(128, (g, n) => {
      g.font = `700 ${n * 0.8}px Rubik, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = 'yw'.includes(c) || c === 'o' ? '#21123d' : '#ffffff';
      g.fillText(c.toUpperCase(), n / 2, n * 0.54);
    })]));

    this.cubies = new Map();
    const at = (pos) => {
      const k = pos.join();
      if (!this.cubies.has(k)) {
        const group = new THREE.Group();
        group.position.set(...pos);
        group.userData.pos = pos;
        group.add(new THREE.Mesh(body, plastic));
        this.cubies.set(k, group);
        this.root.add(group);
      }
      return this.cubies.get(k);
    };

    this.stickers = STICKERS.map(({ pos, face }) => {
      const normal = new THREE.Vector3(...NORMAL[face]);
      const holder = new THREE.Group();
      holder.position.copy(normal).multiplyScalar(0.475);
      if (face === 'U') holder.rotation.x = -QUARTER;
      else if (face === 'D') holder.rotation.x = QUARTER;
      else holder.rotation.y = { F: 0, R: QUARTER, B: Math.PI, L: -QUARTER }[face];
      const mesh = new THREE.Mesh(plate, new THREE.MeshStandardMaterial({ roughness: 0.32 }));
      const letter = new THREE.Mesh(letterPlane, new THREE.MeshBasicMaterial({ transparent: true }));
      letter.position.z = 0.04;
      letter.visible = false;
      holder.add(mesh, letter);
      at(pos).add(holder);
      return { mesh, letter };
    });

    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false,
      map: canvasTexture(128, (g, n) => {
        const fade = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
        fade.addColorStop(0, 'rgba(33,18,61,.5)');
        fade.addColorStop(0.45, 'rgba(33,18,61,.28)');
        fade.addColorStop(1, 'rgba(33,18,61,0)');
        g.fillStyle = fade;
        g.fillRect(0, 0, n, n);
      }),
    }));
    this.shadow.rotation.x = -QUARTER;
    this.shadow.position.y = -1.95;
    this.scene.add(this.shadow);
  }

  // ---- what to show ----

  setState(state) {
    this.stop();
    this.state = state;
    this.paint();
  }

  // show: ids that keep their colour (null for all). focus: ids to light up while the rest dim.
  setMarks({ show = null, focus = null }) {
    this.marks = { show: show && new Set(show), focus: focus?.length ? new Set(focus) : null };
    this.paint();
  }

  setLetters(on) {
    this.letters = on;
    this.paint();
  }

  paint() {
    const { show, focus } = this.marks;
    const dim = new THREE.Color(PLASTIC);
    this.state.forEach((id, i) => {
      const { mesh, letter } = this.stickers[i];
      const colour = STICKER_COLOUR[id];
      const hidden = show && !show.has(id);
      mesh.material.color.set(hidden ? HIDDEN : PAINT[colour]);
      const isMiddle = STICKERS[id].pos.filter((v) => v).length === 1;
      if (focus && !focus.has(id) && !hidden) mesh.material.color.lerp(dim, isMiddle ? 0.25 : 0.55);
      if (hidden) mesh.material.color.lerp(dim, 0.25);
      letter.visible = Boolean(this.letters) && !hidden;
      letter.material.map = this.letterTextures[colour];
    });
    this.refresh();
  }

  // ---- turning ----

  // Animate one move, starting from an angle the learner may already have dragged to.
  // Resolves true when it finished, false when it was cut short.
  turn(move, ms, from = 0) {
    this.stop();
    const { axis, layers, quarters } = MOVES[move];
    this.grab(axis, layers);
    // A half turn follows the finger, whichever way it went.
    const to = quarters * QUARTER * (Math.abs(quarters) === 2 && from * quarters < 0 ? -1 : 1);
    return this.spin(axis, from, to, ms).then((finished) => {
      if (finished) {
        this.state = applyMove(this.state, move);
        this.letGo();
        this.paint();
      }
      return finished;
    });
  }

  grab(axis, layers) {
    this.letGo();
    for (const c of this.cubies.values()) if (layers.includes(c.userData.pos[axis])) this.pivot.add(c);
  }

  letGo() {
    for (const c of [...this.pivot.children]) this.root.add(c);
    this.pivot.rotation.set(0, 0, 0);
  }

  spin(axis, from, to, ms) {
    const name = 'xyz'[axis];
    this.pivot.rotation[name] = from;
    if (this.calm) ms = Math.min(ms, 120);
    return new Promise((resolve) => {
      this.tween = {
        start: performance.now(),
        ms: Math.max(ms, 1),
        update: (t) => { this.pivot.rotation[name] = from + (to - from) * easeInOut(t); },
        resolve,
      };
      this.refresh();
    });
  }

  // Cut short whatever is moving. The state stays as it was before that move.
  stop() {
    const { tween } = this;
    this.tween = null;
    this.drag = null;
    this.letGo();
    tween?.resolve(false);
  }

  get busy() { return Boolean(this.tween || (this.drag && this.drag.axis !== undefined)); }

  // ---- looking ----

  lookFrom(side) {
    this.resting = { yaw: side === 'left' ? -HOME.yaw : HOME.yaw, pitch: side === 'below' ? -0.62 : HOME.pitch };
    if (!this.drag) this.aim = { ...this.resting };
    if (this.arrowMove) this.point(this.arrowMove);
    this.refresh();
  }

  // Draw an arrow around the layer that turns next.
  point(move) {
    for (const m of this.arrow.children) { m.geometry.dispose(); m.material.dispose(); }
    this.arrow.clear();
    this.arrowMove = move;
    this.refresh();
    if (!move) return;
    const { axis, layers, quarters } = MOVES[move];
    const whole = layers.length === 3;
    const radius = whole ? 2.62 : 2.28;
    const dir = Math.sign(quarters);
    const b = (axis + 1) % 3;
    const c = (axis + 2) % 3;
    const eye = this.eye(this.resting ?? HOME).toArray();
    const middle = Math.atan2(eye[c], eye[b]);
    const span = Math.abs(quarters) === 2 ? 2.7 : 1.45;
    const spot = (angle) => {
      const v = [0, 0, 0];
      v[axis] = whole ? 0 : layers[0];
      v[b] = Math.cos(angle) * radius;
      v[c] = Math.sin(angle) * radius;
      return new THREE.Vector3(...v);
    };
    const start = middle - (dir * span) / 2;
    const points = Array.from({ length: 25 }, (_, i) => spot(start + dir * span * (i / 24)));
    const curve = new THREE.CatmullRomCurve3(points);
    const tip = points.at(-1);
    const heading = spot(start + dir * (span + 0.02)).sub(tip).normalize();
    // A flat arrowhead, turned towards the viewer as far as its direction allows.
    const facing = new THREE.Vector3(...eye).addScaledVector(heading, -heading.dot(new THREE.Vector3(...eye))).normalize();
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(heading, facing), heading, facing);
    const add = (thick, grow, colour, order) => {
      const material = () => new THREE.MeshBasicMaterial({ color: colour, depthTest: false, transparent: true, side: THREE.DoubleSide });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 40, thick, 10), material());
      const shape = new THREE.Shape([[-0.42 - grow, -0.12 - grow * 0.7], [0, 0.62 + grow * 1.5], [0.42 + grow, -0.12 - grow * 0.7]].map((v) => new THREE.Vector2(...v)));
      const head = new THREE.Mesh(new THREE.ShapeGeometry(shape), material());
      head.quaternion.setFromRotationMatrix(basis);
      head.position.copy(tip);
      for (const m of [tube, head]) { m.renderOrder = order; this.arrow.add(m); }
    };
    add(0.15, 0.13, 0xffffff, 10);
    add(0.09, 0, POINTER, 11);
    this.arrow.userData = { axis: 'xyz'[axis], dir };
  }

  eye({ yaw, pitch }) {
    return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  }

  resize() {
    const box = this.canvas.parentElement.getBoundingClientRect();
    if (!box.width || !box.height) return;
    this.renderer.setSize(box.width, box.height, false);
    this.camera.aspect = box.width / box.height;
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    const narrow = Math.min(half, Math.atan(Math.tan(half) * this.camera.aspect));
    this.distance = 2.72 / Math.sin(narrow);
    this.camera.updateProjectionMatrix();
    this.placeCamera();
    this.renderer.render(this.scene, this.camera); // no blank frame while rotating the device
    this.refresh();
  }

  placeCamera() {
    this.camera.position.copy(this.eye(this.look)).multiplyScalar(this.distance);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.shadow.visible = this.look.pitch > 0.02;
    this.shadow.material.opacity = clamp(this.look.pitch * 3, 0, 1);
  }

  // ---- drawing: only while something moves ----

  refresh() {
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.draw(now));
  }

  draw(now) {
    this.frame = 0;
    const dt = Math.min((now - (this.last ?? now)) / 1000, 0.05) || 0.016;
    this.last = now;
    let again = false;

    if (this.tween) {
      const { start, ms, update, resolve } = this.tween;
      const t = clamp((now - start) / ms, 0, 1);
      update(t);
      if (t === 1) { this.tween = null; resolve(true); } else again = true;
    }

    const ease = this.calm ? 1 : 1 - Math.exp(-dt * 9);
    for (const k of ['yaw', 'pitch']) {
      const gap = this.aim[k] - this.look[k];
      this.look[k] = Math.abs(gap) < 0.002 ? this.aim[k] : this.look[k] + gap * ease;
      if (this.look[k] !== this.aim[k]) again = true;
    }
    this.placeCamera();

    this.arrow.visible = Boolean(this.arrowMove) && !this.busy;
    if (this.arrow.visible && !this.calm) {
      const { axis, dir } = this.arrow.userData;
      this.arrow.rotation.set(0, 0, 0);
      this.arrow.rotation[axis] = dir * 0.16 * Math.sin(now / 320);
      again = true;
    }
    if (this.party?.(now)) again = true;

    this.renderer.render(this.scene, this.camera);
    if (again && !document.hidden) this.refresh();
    if (!again) this.last = undefined;
  }

  celebrate() {
    if (this.calm || this.party) return;
    const count = 90;
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), count);
    const colours = Object.values(PAINT);
    const bits = Array.from({ length: count }, (_, i) => {
      mesh.setColorAt(i, new THREE.Color(colours[i % 6]));
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 3;
      return { v: [Math.cos(angle) * speed, 4 + Math.random() * 4, Math.sin(angle) * speed], spin: 3 + Math.random() * 8 };
    });
    this.scene.add(mesh);
    const start = performance.now();
    const dummy = new THREE.Object3D();
    this.party = (now) => {
      const t = Math.max(0, (now - start) / 1000);
      if (t > 2.4) {
        this.scene.remove(mesh);
        mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose();
        this.party = null;
        return true;
      }
      bits.forEach(({ v, spin }, i) => {
        dummy.position.set(v[0] * t, v[1] * t - 4.6 * t * t, v[2] * t);
        dummy.rotation.set(spin * t, spin * t * 0.7, i);
        dummy.scale.setScalar(clamp((2.4 - t) * 2, 0, 1));
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      return true;
    };
    this.refresh();
  }

  // ---- touch ----

  listen() {
    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e, false));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    // Older iPads ignore touch-action for pinching.
    c.addEventListener('gesturestart', (e) => e.preventDefault());
  }

  // Where a screen point touches the cube, or null.
  hit(x, y) {
    const box = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2), this.camera);
    const edge = new THREE.Vector3(1.5, 1.5, 1.5);
    const point = ray.ray.intersectBox(new THREE.Box3(edge.clone().negate(), edge), new THREE.Vector3());
    if (!point) return null;
    const p = point.toArray();
    const axis = p.reduce((best, v, i) => (Math.abs(v) > Math.abs(p[best]) ? i : best), 0);
    const pos = p.map((v, i) => (i === axis ? Math.sign(v) : clamp(Math.round(v), -1, 1)));
    return { point, axis, side: Math.sign(p[axis]), pos };
  }

  toScreen(v) {
    const p = v.clone().project(this.camera);
    const box = this.canvas.getBoundingClientRect();
    return [((p.x + 1) / 2) * box.width, ((1 - p.y) / 2) * box.height];
  }

  // The two ways a layer can turn under this finger, with their direction on screen.
  choices(hit) {
    return [0, 1, 2].filter((a) => a !== hit.axis).map((a) => {
      const step = new THREE.Vector3().setComponent(a, 0.5);
      const from = this.toScreen(hit.point);
      const to = this.toScreen(hit.point.clone().add(step));
      const d = [(to[0] - from[0]) * 2, (to[1] - from[1]) * 2];
      const length = Math.hypot(...d);
      // Dragging along `a` on this side turns the layer around side × a.
      const axis = 3 - hit.axis - a;
      const sign = ((a - hit.axis + 3) % 3 === 1 ? 1 : -1) * hit.side;
      return { axis, sign, layer: hit.pos[axis], length, dir: [d[0] / length, d[1] / length] };
    });
  }

  down(e) {
    const hit = this.hit(e.clientX, e.clientY);
    const drag = { id: e.pointerId, x: e.clientX, y: e.clientY, hit, look: { ...this.look }, trail: [] };
    if (this.drag) {
      if (this.steady) this.resters.set(drag.id, drag);
      else this.up(e, true, true); // a second finger calls the turn off
      return;
    }
    if (this.tween) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this.drag = drag;
  }

  // Little hands rest on the screen, so the first finger to swipe the cube makes the turn.
  takeOver(e) {
    const next = this.resters.get(e.pointerId);
    if (!next?.hit || !this.drag || this.drag.axis !== undefined || Math.hypot(e.clientX - next.x, e.clientY - next.y) < 10) return;
    this.resters.delete(next.id);
    this.resters.set(this.drag.id, this.drag);
    this.drag = next;
    this.aim = { ...(this.resting ?? HOME) };
  }

  move(e) {
    this.takeOver(e);
    const d = this.drag;
    if (!d || d.id !== e.pointerId || d.finishing) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.hit) {
      this.aim = {
        yaw: d.look.yaw - clamp(dx / 130, -2.3, 2.3),
        pitch: clamp(d.look.pitch + dy / 130, -1.25, 1.25),
      };
      this.look = { ...this.aim };
      this.refresh();
      return;
    }
    if (d.axis === undefined) {
      const far = Math.hypot(dx, dy);
      if (far < 10) return;
      const ranked = this.choices(d.hit)
        .map((o) => ({ ...o, along: dx * o.dir[0] + dy * o.dir[1] }))
        .sort((p, q) => Math.abs(q.along) - Math.abs(p.along));
      // Not clear yet which way it is going? Wait for a longer drag.
      if (Math.abs(ranked[1].along) > Math.abs(ranked[0].along) * 0.8 && far < 28) return;
      Object.assign(d, ranked[0]);
      this.grab(d.axis, [d.layer]);
    }
    d.angle = clamp((d.sign * (dx * d.dir[0] + dy * d.dir[1]) * 1.15) / (d.length * 1.5), -Math.PI, Math.PI);
    d.trail.push([e.timeStamp, d.angle]);
    if (d.trail.length > 6) d.trail.shift();
    this.pivot.rotation['xyz'[d.axis]] = d.angle;
    this.refresh();
  }

  async up(e, cancelled, anyPointer = false) {
    this.resters.delete(e.pointerId);
    const d = this.drag;
    if (!d || d.finishing || (!anyPointer && d.id !== e.pointerId)) return;
    if (d.axis === undefined) {
      this.drag = null;
      if (!d.hit) this.settle(cancelled);
      // A finger that is still on the cube can go on to make the turn.
      const next = [...this.resters.values()].find((r) => r.hit);
      if (next) { this.resters.delete(next.id); this.drag = next; }
      return;
    }
    const [t0, a0] = d.trail[0];
    const speed = (d.angle - a0) / Math.max(1, e.timeStamp - t0); // radians per ms
    let quarters = Math.round(d.angle / QUARTER);
    if (!quarters && (Math.abs(d.angle) > 0.45 || Math.abs(speed) > 0.003) && Math.abs(d.angle) > 0.12) quarters = Math.sign(d.angle);
    const move = cancelled ? null : moveFor(d.axis, d.layer, quarters);
    const { angle, axis } = d;
    d.finishing = true;
    const keep = move && this.handlers.onSwipe(move);
    this.drag = null;
    if (keep) {
      if (await this.turn(move, 130, angle)) this.handlers.onSwiped(move);
    } else if (await this.spin(axis, angle, 0, 200)) {
      this.letGo();
      this.refresh();
    }
  }

  // After looking around: go back, or keep the new front side.
  settle(cancelled) {
    const rest = this.resting ?? HOME;
    const n = cancelled ? 0 : Math.round((this.look.yaw - rest.yaw) / QUARTER);
    if (n) {
      const move = moveFor(1, null, -n);
      if (this.handlers.onLook(move)) {
        // Turning the cube and the camera together looks like nothing happened.
        this.look.yaw -= n * QUARTER;
        this.state = applyMove(this.state, move);
        this.paint();
        this.handlers.onSwiped(move);
      }
    }
    this.aim = { ...(this.resting ?? HOME) };
    this.refresh();
  }
}
