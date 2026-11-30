'use strict';

const sceneStatus = document.getElementById('scene-status');

import('./three.module.js')
  .then(buildRide)
  .catch((error) => {
    console.error(error);
    sceneStatus.hidden = false;
    sceneStatus.textContent = '场景加载失败。请连接网络，并使用支持 WebGL 的浏览器打开。';
  });

function buildRide(THREE) {
  const stage = document.getElementById('stage');
  const playButton = document.getElementById('play');
  const lightButton = document.getElementById('light');
  const shotButtons = [...document.querySelectorAll('[data-shot]')];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { PI, sin, cos, sqrt, hypot, max } = Math;
  const { clamp, damp, lerp } = THREE.MathUtils;
  const tau = PI * 2;
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const color = (hex) => new THREE.Color(hex);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xdfe1cd, 0.018);

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.prepend(renderer.domElement);

  const camera = new THREE.PerspectiveCamera(34, 1, 0.07, 285);
  const hemi = new THREE.HemisphereLight(0xfff1df, 0x99a68e, 2.05);
  const key = new THREE.DirectionalLight(0xffe3b0, 2.45);
  const rimLight = new THREE.DirectionalLight(0xc1ede6, 1.22);
  key.position.set(-3.8, 7.6, 5.5);
  rimLight.position.set(3, 4, -6);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -4.4, right: 4.4, top: 4.7, bottom: -4.2, near: 0.5, far: 20 });
  key.shadow.normalBias = 0.027;
  key.shadow.bias = -0.00016;
  scene.add(hemi, key, rimLight);

  let seed = 192733;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function group(parent, x = 0, y = 0, z = 0) {
    const item = new THREE.Group();
    item.position.set(x, y, z);
    parent.add(item);
    return item;
  }

  function material(hex, roughness = 0.72, metalness = 0) {
    return new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });
  }

  function mesh(parent, geometry, mat, x = 0, y = 0, z = 0, shadow = false) {
    const item = new THREE.Mesh(geometry, mat);
    item.position.set(x, y, z);
    item.castShadow = shadow;
    parent.add(item);
    return item;
  }

  const ball = new THREE.SphereGeometry(1, 28, 18);
  const peg = new THREE.CylinderGeometry(1, 1, 1, 12);
  const axisX = v(1, 0, 0);
  const axisY = v(0, 1, 0);
  const direction = v(0, 0, 0);

  function oval(parent, mat, x, y, z, sx, sy, sz, shadow = false) {
    const item = mesh(parent, ball, mat, x, y, z, shadow);
    item.scale.set(sx, sy, sz);
    return item;
  }

  function align(item, a, b, r1, r2 = r1) {
    direction.subVectors(b, a);
    const length = direction.length();
    item.position.copy(a).lerp(b, 0.5);
    item.quaternion.setFromUnitVectors(axisY, direction.multiplyScalar(1 / max(0.00001, length)));
    item.scale.set(r1, length, r2);
    return item;
  }

  function rod(parent, mat, a, b, r, shadow = false) {
    return align(mesh(parent, peg, mat, 0, 0, 0, shadow), a, b, r);
  }

  function tube(parent, mat, points, r, shadow = false, segments = 26) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => v(...p)));
    return mesh(parent, new THREE.TubeGeometry(curve, segments, r, 8, false), mat, 0, 0, 0, shadow);
  }

  function ring(parent, mat, r, thickness, x, y, z, shadow = false) {
    return mesh(parent, new THREE.TorusGeometry(r, thickness, 10, 64), mat, x, y, z, shadow);
  }

  function paint(width, height, draw) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext('2d'));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function sculpt(steps, sides, sample) {
    const positions = [];
    const indices = [];
    for (let row = 0; row <= steps; row++) {
      for (let side = 0; side < sides; side++) {
        positions.push(...sample(row / steps, side * tau / sides));
        if (row === steps) continue;
        const a = row * sides + side;
        const b = row * sides + (side + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  function section(rows, t) {
    const n = rows.length - 1;
    const i = Math.min(n - 1, Math.floor(t * n));
    const u = t * n - i;
    const [a, b, c, d] = [rows[max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(n, i + 2)]];
    return b.map((_, j) => {
      const p = (c[j] - a[j]) * 0.5;
      const q = (d[j] - b[j]) * 0.5;
      return b[j] + u * (p + u * (3 * (c[j] - b[j]) - 2 * p - q + u * (2 * (b[j] - c[j]) + p + q)));
    });
  }

  function loft(rows, steps = 38, sides = 32) {
    return sculpt(steps, sides, (t, angle) => {
      const [x, y, width, height] = section(rows, t);
      return [x, y + cos(angle) * max(0.003, height), sin(angle) * max(0.003, width)];
    });
  }

  const featherShape = loft([
    [0, 0, 0.09, 0.1], [0.19, 0.08, 0.76, 0.74], [0.42, 0.11, 1, 1],
    [0.69, 0.015, 0.72, 0.84], [0.91, -0.085, 0.33, 0.40], [1, -0.13, 0.025, 0.018],
  ], 22, 20);

  function feather(parent, mat, a, b, width, thickness) {
    const item = mesh(parent, featherShape, mat, ...a);
    direction.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    item.scale.set(direction.length(), width, thickness);
    item.quaternion.setFromUnitVectors(axisX, direction.normalize());
    return item;
  }

  const rig = group(scene);
  const enamel = material(0x1d5550, 0.31, 0.24);
  const accent = material(0xe6be70, 0.44, 0.25);
  const silver = material(0xc4c4b4, 0.29, 0.56);
  const brass = material(0xd39141, 0.34, 0.49);
  const rubber = material(0x252c29, 0.94);
  const sidewall = material(0xe1c597, 0.88);
  const leather = material(0x7d432c, 0.83);
  const saddleTop = material(0xa7603b, 0.78);
  const taillight = material(0xaf3427, 0.34);
  const headlight = new THREE.MeshStandardMaterial({ color: 0xffda88, emissive: 0xffb953, emissiveIntensity: 0.29, roughness: 0.28 });
  const wheelY = 0.682;
  const rear = v(-1.18, wheelY, 0);
  const front = v(1.19, wheelY, 0);
  const crankCenter = v(-0.23, 0.718, 0);
  const seat = v(-0.53, 1.49, 0);
  const headTube = v(0.75, 1.62, 0);
  const forkCrown = v(0.89, 1.30, 0);

  function makeWheel(hub) {
    const wheel = group(rig, hub.x, hub.y);
    ring(wheel, rubber, 0.624, 0.061, 0, 0, 0, true);
    for (const side of [-1, 1]) {
      ring(wheel, sidewall, 0.615, 0.026, 0, 0, side * 0.050);
      ring(wheel, silver, 0.575, 0.022, 0, 0, side * 0.036);
    }
    rod(wheel, silver, v(0, 0, -0.146), v(0, 0, 0.146), 0.048);
    const transform = new THREE.Object3D();
    const spokes = new THREE.InstancedMesh(peg, silver, 28);
    for (let i = 0; i < spokes.count; i++) {
      const a = i * tau / spokes.count;
      const s = i % 2 === 0 ? 1 : -1;
      align(transform, v(cos(a + s * 0.7) * 0.047, sin(a + s * 0.7) * 0.047, s * 0.096),
        v(cos(a) * 0.569, sin(a) * 0.569, s * 0.019), 0.006);
      transform.updateMatrix();
      spokes.setMatrixAt(i, transform.matrix);
    }
    wheel.add(spokes);
    oval(wheel, brass, 0, 0, 0.149, 0.055, 0.055, 0.022);
    rod(wheel, brass, v(0.312, 0.477, 0.047), v(0.278, 0.423, 0.047), 0.011);
    return wheel;
  }

  const wheels = [makeWheel(rear), makeWheel(front)];
  tube(rig, enamel, [[-0.51, 1.47, 0], [-0.18, 1.20, 0], [0.23, 1.26, 0], [0.77, 1.559, 0]], 0.045, true);
  tube(rig, enamel, [[-0.23, 0.718, 0], [0.12, 0.909, 0], [0.51, 1.13, 0], [0.89, 1.30, 0]], 0.050, true);
  rod(rig, enamel, crankCenter, seat, 0.054, true);
  rod(rig, enamel, forkCrown, headTube, 0.071, true);
  rod(rig, silver, seat, v(-0.596, 1.665, 0), 0.030);
  rod(rig, accent, v(0.778, 1.548, 0), v(0.795, 1.514, 0), 0.074);
  rod(rig, accent, v(0.851, 1.392, 0), v(0.867, 1.355, 0), 0.074);
  for (const s of [-1, 1]) {
    rod(rig, enamel, v(rear.x, rear.y, s * 0.111), v(-0.27, 0.735, s * 0.054), 0.029, true);
    rod(rig, enamel, v(rear.x, rear.y, s * 0.111), v(-0.52, 1.43, s * 0.026), 0.026);
    tube(rig, enamel, [[0.89, 1.35, s * 0.045], [0.97, 1.22, s * 0.14], [1.03, 0.92, s * 0.134],
      [front.x, front.y, s * 0.133]], 0.037, true);

    const handle = [[0.70, 1.90, 0], [0.79, 2.011, s * 0.15], [0.86, 2.015, s * 0.27], [0.73, 2.007, s * 0.376]];
    tube(rig, silver, handle, 0.024);
    rod(rig, leather, v(0.88, 2.015, s * 0.25), v(0.715, 2.007, s * 0.386), 0.043);
    oval(rig, brass, 0.708, 2.006, s * 0.393, 0.027, 0.046, 0.033);
  }
  tube(rig, silver, [[0.75, 1.62, 0], [0.69, 1.79, 0], [0.70, 1.90, 0]], 0.032);
  tube(rig, rubber, [[0.835, 2.00, 0.31], [1.07, 1.88, 0.20], [0.96, 1.62, 0.11], [0.91, 1.34, 0.12]], 0.009);
  oval(rig, leather, -0.611, 1.67, 0, 0.256, 0.059, 0.142, true);
  oval(rig, saddleTop, -0.666, 1.698, 0, 0.183, 0.040, 0.153);
  oval(rig, saddleTop, -0.442, 1.681, 0, 0.129, 0.036, 0.081);
  oval(rig, brass, 1.045, 1.545, 0.012, 0.111, 0.090, 0.088);
  oval(rig, headlight, 1.137, 1.548, 0.012, 0.030, 0.065, 0.069);
  oval(rig, taillight, -1.68, 1.23, 0, 0.036, 0.060, 0.054);

  function fender(hub, start, end) {
    const geometry = sculpt(32, 18, (t, angle) => {
      const a = lerp(start, end, t);
      const r = 0.711 + cos(angle) * 0.014;
      return [hub.x + cos(a) * r, hub.y + sin(a) * r, sin(angle) * 0.083];
    });
    const cover = enamel.clone();
    cover.side = THREE.DoubleSide;
    mesh(rig, geometry, cover);
    for (const s of [-1, 1]) {
      const edge = [];
      for (let i = 0; i <= 14; i++) {
        const a = lerp(start, end, i / 14);
        edge.push([hub.x + 0.712 * cos(a), hub.y + 0.712 * sin(a), s * 0.082]);
      }
      tube(rig, accent, edge, 0.006);
    }
  }
  fender(rear, 0.82, 2.55);
  fender(front, 0.44, 2.18);

  const crankZ = 0.203;
  const cog = group(rig, crankCenter.x, crankCenter.y, 0.125);
  rod(cog, brass, v(0, 0, -0.012), v(0, 0, 0.012), 0.143);
  ring(cog, silver, 0.151, 0.014, 0, 0, 0.004);
  for (let i = 0; i < 5; i++) {
    const a = i * tau / 5;
    oval(cog, rubber, 0.093 * cos(a), 0.093 * sin(a), 0.013, 0.024, 0.024, 0.009);
  }
  ring(rig, silver, 0.086, 0.014, rear.x, wheelY, 0.125);
  rod(rig, rubber, v(rear.x, wheelY + 0.087, 0.125), v(crankCenter.x, crankCenter.y + 0.153, 0.125), 0.010);
  rod(rig, rubber, v(rear.x, wheelY - 0.087, 0.125), v(crankCenter.x, crankCenter.y - 0.153, 0.125), 0.010);

  const rack = material(0x4d6056, 0.54, 0.32);
  for (const s of [-1, 1]) {
    rod(rig, rack, v(-1.65, 1.42, s * 0.19), v(-0.63, 1.42, s * 0.19), 0.019);
    rod(rig, rack, v(-1.52, 1.42, s * 0.17), v(rear.x, wheelY, s * 0.14), 0.017);
  }


  const basketOuter = material(0xba7946, 0.95);
  const weaves = [material(0xd3965a, 0.92), material(0xbd7840, 0.93)];
  const basketX = -1.352;
  const basket = mesh(rig, new THREE.CylinderGeometry(0.235, 0.19, 0.30, 24, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x9a592f, side: THREE.DoubleSide, roughness: 1 }), basketX, 1.589, 0, true);
  basket.scale.x = 1.32;
  oval(rig, basketOuter, basketX, 1.446, 0, 0.254, 0.022, 0.194);
  for (let i = 0; i < 12; i++) {
    const band = ring(rig, weaves[i % 2], lerp(0.191, 0.235, i / 11), i === 11 ? 0.019 : 0.011,
      basketX, 1.451 + i * 0.0264, 0);
    band.rotation.x = PI / 2;
    band.scale.x = 1.325;
  }
  for (let i = 0; i < 22; i++) {
    const a = i * tau / 22;
    rod(rig, weaves[i % 2], v(basketX + 0.254 * cos(a), 1.445, 0.194 * sin(a)),
      v(basketX + 0.31 * cos(a + 0.031), 1.735, 0.235 * sin(a + 0.031)), 0.009);
  }
  const blanket = group(rig, -1.43, 1.762, 0.019);
  const canvasCloth = material(0xf0d898, 1);
  const clothStripe = material(0xab663f, 1);
  rod(blanket, canvasCloth, v(0, 0, -0.167), v(0, 0, 0.159), 0.104);
  for (const z of [-0.146, 0.123, 0.148]) ring(blanket, clothStripe, 0.104, 0.01, 0, 0, z);
  rod(rig, enamel, v(-1.18, 1.63, -0.08), v(-1.16, 1.865, -0.09), 0.057);
  oval(rig, brass, -1.159, 1.862, -0.09, 0.047, 0.025, 0.046);

  const bird = group(rig);
  const ivory = material(0xffedd4, 0.82);
  const cream = material(0xfff4df, 0.89);
  const buff = material(0xe5d4b9, 0.89);
  const featherInk = material(0x363d41, 0.87);
  const darkFeather = material(0x4c5353, 0.87);
  const beakGold = material(0xf7ae51, 0.56);
  const billLine = material(0xa94e35, 0.8);
  const pouch = material(0xec9879, 0.79);
  const skin = material(0xeaaa64, 0.80);
  const toeMat = material(0xd78753, 0.79);
  const scarfMat = material(0xb32b24, 0.95);

  const bodySections = [
    [-1.074, 1.956, 0.012, 0.025], [-0.92, 1.944, 0.249, 0.237], [-0.68, 1.962, 0.369, 0.370],
    [-0.361, 2.036, 0.365, 0.395], [-0.085, 2.124, 0.285, 0.348], [0.125, 2.213, 0.152, 0.232],
    [0.199, 2.245, 0.013, 0.018],
  ];
  mesh(bird, loft(bodySections), ivory, 0, 0, 0, true);

  const neckSections = [
    [-0.347, 1.99, 0.251, 0.295], [-0.117, 2.189, 0.245, 0.267], [0.036, 2.383, 0.208, 0.222],
    [0.075, 2.55, 0.177, 0.190], [0.058, 2.727, 0.156, 0.161], [0.121, 2.90, 0.171, 0.172],
    [0.277, 3.034, 0.203, 0.187], [0.428, 3.071, 0.153, 0.177],
  ];
  const neckShape = sculpt(47, 38, (t, angle) => {
    const [x, y, rz, ry] = section(neckSections, t);
    const left = section(neckSections, max(0, t - 0.002));
    const right = section(neckSections, Math.min(1, t + 0.002));
    const dx = right[0] - left[0];
    const dy = right[1] - left[1];
    const r = cos(angle) * ry / hypot(dx, dy);
    return [x - dy * r, y + dx * r, sin(angle) * rz];
  });
  mesh(bird, neckShape, ivory, 0, 0, 0, true);

  for (let i = -2; i <= 2; i++) {
    feather(bird, i % 2 === 0 ? featherInk : darkFeather,
      [-0.77, 1.994, i * 0.064], [-1.35 + Math.abs(i) * 0.043, 2.13 + Math.abs(i) * 0.026, i * 0.095], 0.072, 0.047);
  }
  for (const s of [-1, 1]) {
    feather(bird, buff, [-0.20, 2.15, s * 0.28], [-0.988, 1.936, s * 0.32], 0.207, 0.092);
    for (let i = 0; i < 6; i++) {
      feather(bird, i % 2 ? featherInk : darkFeather,
        [-0.39 + i * 0.036, 1.98 + i * 0.049, s * (0.331 + i * 0.004)],
        [-1.055 + i * 0.033, 1.89 + i * 0.035, s * (0.313 + i * 0.012)], 0.056, 0.042);
    }
    for (let i = 0; i < 5; i++) {
      feather(bird, i % 2 === 0 ? cream : ivory,
        [-0.27 + i * 0.038, 2.155 + i * 0.035, s * 0.332],
        [-0.86 + i * 0.064, 1.983 + i * 0.036, s * (0.366 + i * 0.009)], 0.063, 0.059);
    }
    feather(bird, ivory, [-0.366, 2.151, s * 0.31], [0.282, 2.01, s * 0.404], 0.170, 0.116).castShadow = true;
    feather(bird, cream, [0.066, 2.055, s * 0.396], [0.78, 2.027, s * 0.335], 0.120, 0.097).castShadow = true;
    for (let i = 0; i < 3; i++) {
      feather(bird, i === 1 ? ivory : cream, [0.405, 2.040 + i * 0.018, s * (0.366 + i * 0.018)],
        [0.809 - i * 0.019, 1.962 + i * 0.015, s * (0.321 + i * 0.024)], 0.033, 0.032);
    }
  }

  const head = group(bird, 0.384, 3.056, 0);
  oval(head, ivory, 0, 0.018, 0, 0.341, 0.273, 0.247, true);
  oval(head, cream, 0.057, 0.087, 0, 0.268, 0.212, 0.222);
  for (let i = -1; i <= 1; i++) {
    feather(head, i === 0 ? cream : ivory, [-0.085, 0.231, i * 0.061],
      [-0.409 + Math.abs(i) * 0.045, 0.30 + (1 - Math.abs(i)) * 0.09, i * 0.112], 0.050, 0.037);
  }
  mesh(head, loft([
    [0.115, -0.017, 0.170, 0.11], [0.275, -0.047, 0.171, 0.091], [0.50, -0.077, 0.151, 0.068],
    [0.77, -0.118, 0.115, 0.046], [1.02, -0.153, 0.071, 0.035], [1.169, -0.186, 0.037, 0.023],
    [1.219, -0.22, 0.014, 0.036], [1.237, -0.247, 0.003, 0.009],
  ]), beakGold, 0, 0, 0, true);
  mesh(head, loft([
    [0.106, -0.093, 0.151, 0.077], [0.274, -0.158, 0.173, 0.121], [0.506, -0.193, 0.148, 0.109],
    [0.76, -0.205, 0.109, 0.081], [0.998, -0.216, 0.061, 0.045],
    [1.174, -0.228, 0.023, 0.018], [1.233, -0.249, 0.003, 0.005],
  ]), pouch, 0, 0, 0, true);
  const eyeRim = material(0xd09757, 0.76);
  const black = material(0x141e22, 0.20);
  const star = new THREE.MeshBasicMaterial({ color: 0xfff5dd });
  const eyeGroups = [];
  for (const s of [-1, 1]) {
    tube(head, billLine, [[0.221, -0.099, s * 0.174], [0.396, -0.126, s * 0.170], [0.538, -0.139, s * 0.150],
      [0.767, -0.161, s * 0.109], [0.992, -0.189, s * 0.066], [1.175, -0.219, s * 0.026],
      [1.225, -0.246, s * 0.013]], 0.007, false, 39);
    oval(head, billLine, 0.303, 0.004, s * 0.140, 0.031, 0.012, 0.010).rotation.z = -0.22;
    oval(head, cream, 0.072, -0.058, s * 0.207, 0.144, 0.095, 0.048);
    const eye = group(head, 0.17, 0.076, s * 0.198);
    eye.rotation.y = s * 0.27;
    oval(eye, eyeRim, 0, 0, 0, 0.070, 0.074, 0.026);
    oval(eye, black, 0.006, 0.002, s * 0.020, 0.055, 0.060, 0.025);
    oval(eye, star, 0.016, 0.024, s * 0.041, 0.017, 0.017, 0.006);
    oval(eye, star, -0.015, -0.017, s * 0.040, 0.0065, 0.0065, 0.004);
    eyeGroups.push(eye);
  }

  const scarfCollar = ring(bird, scarfMat, 0.184, 0.044, 0.064, 2.549, 0, true);
  scarfCollar.rotation.x = PI / 2 - 0.15;
  scarfCollar.scale.x = 1.04;
  const scarfFold = ring(bird, material(0x92382b, 0.97), 0.183, 0.020, 0.053, 2.501, 0.006);
  scarfFold.rotation.x = PI / 2 - 0.15;
  oval(bird, scarfMat, -0.112, 2.561, 0.195, 0.102, 0.067, 0.077, true).rotation.z = -0.37;

  const ribbons = [];
  for (const [length, width, height, shade] of [[1.18, 0.138, 0.126, 0xc5412f], [0.88, 0.104, -0.08, 0x9f2f23]]) {
    const count = 28;
    const geometry = new THREE.BufferGeometry();
    const attr = new THREE.Float32BufferAttribute(new Float32Array((count + 1) * 6), 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    const colors = [];
    const idx = [];
    for (let k = 0; k <= count; k++) {
      const stripe = k === 24 || k === 25;
      const tint = color(stripe ? 0xe7955f : shade).multiplyScalar(lerp(0.70, 1.12, k / count));
      colors.push(tint.r, tint.g, tint.b, tint.r, tint.g, tint.b);
      if (k < count) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
    }
    geometry.setAttribute('position', attr);
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(idx);
    const ribbon = mesh(bird, geometry, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, vertexColors: true, roughness: 0.95 }));
    ribbon.frustumCulled = false;
    ribbons.push({ count, length, width, height, attr, geometry });
  }

  const legs = [-1, 1].map((s) => {
    const thigh = mesh(rig, ball, ivory, 0, 0, 0, true);
    const shin = mesh(rig, peg, skin, 0, 0, 0, true);
    const knee = oval(rig, skin, 0, 0, 0, 0.057, 0.057, 0.058);
    const crank = mesh(rig, peg, silver);
    const pedal = group(rig);
    const tread = mesh(pedal, new THREE.BoxGeometry(0.18, 0.042, 0.149), rubber, 0, 0, 0, true);
    tread.rotation.y = s * 0.03;
    mesh(pedal, new THREE.BoxGeometry(0.113, 0.019, 0.008), brass, -0.008, -0.004, s * 0.077);
    const foot = group(pedal, 0.031, 0.040);
    oval(foot, skin, 0, 0, 0, 0.125, 0.049, 0.075);
    oval(foot, skin, -0.077, 0.028, 0, 0.053, 0.064, 0.052);
    for (let i = -1; i <= 1; i++) {
      oval(foot, toeMat, 0.069 - Math.abs(i) * 0.021, -0.008, i * 0.047, 0.088, 0.025, 0.028).rotation.y = -i * 0.21;
    }
    return { s, thigh, shin, knee, crank, pedal, hip: v(0, 0, 0), joint: v(0, 0, 0), foot: v(0, 0, 0), axle: v(0, 0, crankZ * s) };
  });

  const contactTexture = paint(128, 128, (ctx) => {
    const gradient = ctx.createRadialGradient(64, 64, 4, 64, 64, 63);
    gradient.addColorStop(0, 'rgba(46, 35, 24, 0.66)');
    gradient.addColorStop(0.45, 'rgba(46, 35, 24, 0.37)');
    gradient.addColorStop(1, 'rgba(46, 35, 24, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 128, 128);
  });
  const contact = mesh(scene, new THREE.PlaneGeometry(4.62, 1.20),
    new THREE.MeshBasicMaterial({ map: contactTexture, transparent: true, depthWrite: false, opacity: 0.71 }), 0.03, -0.008, 0);
  contact.rotation.x = -PI / 2;

  function animateRider(distance, time) {
    const wheelAngle = -distance / wheelY;
    const phase = wheelAngle / 1.83;
    wheels[0].rotation.z = wheels[1].rotation.z = wheelAngle;
    cog.rotation.z = phase;
    bird.position.y = 0.017 * cos(2 * phase) + 0.007 * sin(time * 2.8);
    head.rotation.z = 0.028 * sin(2 * phase + 0.7) + 0.014 * sin(time * 1.9);
    head.rotation.y = 0.053 * sin(time * 1.2);
    const blink = Math.exp(-Math.pow((((time + 1.6) % 4.6) - 2.7) * 29, 2));
    for (const eye of eyeGroups) eye.scale.y = 1 - 0.93 * blink;
    for (const { s, thigh, shin, knee, crank, pedal, hip, joint, foot, axle } of legs) {
      const a = phase + (s < 0 ? PI : 0);
      const pedalX = crankCenter.x + cos(a) * 0.221;
      const pedalY = crankCenter.y + sin(a) * 0.221;
      pedal.position.set(pedalX, pedalY, crankZ * s);
      align(crank, axle.set(crankCenter.x, crankCenter.y, s * 0.132), pedal.position, 0.022, 0.019);
      hip.set(-0.539, 1.856 + bird.position.y, s * 0.240);
      foot.set(pedalX - 0.04, pedalY + 0.078, s * 0.211);
      const dx = foot.x - hip.x;
      const dy = foot.y - hip.y;
      const d = hypot(dx, dy);
      const first = 0.69;
      const second = 0.65;
      const base = (first * first - second * second + d * d) / (2 * d);
      const lift = sqrt(max(0, first * first - base * base));
      joint.set(hip.x + (base * dx - lift * dy) / d, hip.y + (base * dy + lift * dx) / d, s * 0.268);
      align(thigh, hip, joint, 0.095, 0.076);
      thigh.scale.y *= 0.54;
      knee.position.copy(joint);
      align(shin, joint, foot, 0.038, 0.034);
    }
    for (const { count, length, width, height, attr, geometry } of ribbons) {
      for (let k = 0; k <= count; k++) {
        const t = k / count;
        const gust = sin(t * 9 - time * 6.3 + 2 * length) * 0.058 * t + sin(t * 18 - time * 5.6) * 0.021 * t;
        const x = -0.117 - t * length;
        const y = 2.558 + (height + 0.162) * sin(t * 2.37) + gust + (height - 0.079) * t;
        const z = 0.217 + (0.095 + height * 0.42) * t + 0.077 * sin(time * 4.1 - t * 9) * t;
        const half = width * (0.26 + 0.24 * sin(t * 2.6)) * (k === count ? 0.58 : 1);
        attr.setXYZ(k * 2, x, y + half, z + 0.022 * t);
        attr.setXYZ(k * 2 + 1, x, y - half, z - 0.022 * t);
      }
      attr.needsUpdate = true;
      geometry.computeVertexNormals();
    }
  }


  const skyUniforms = {
    uTime: { value: 0 }, uTop: { value: color(0x8cc7c1) }, uHaze: { value: color(0xf6e9cb) },
    uSunColor: { value: color(0xffe2a5) }, uSun: { value: v(-0.075, 0.078, -1).normalize() },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec3 vSky;
      void main() {
        vSky = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uTop, uHaze, uSun, uSunColor;
      varying vec3 vSky;

      float cloudPuff(vec2 p, vec2 center, vec2 size) {
        return 1.0 - smoothstep(0.44, 1.05, length((p - center) / size));
      }
      float cloudBank(vec2 p, vec2 offset, float scale) {
        vec2 q = (p - offset) / scale;
        float bank = cloudPuff(q, vec2(0.0, 0.0), vec2(0.139, 0.012));
        bank = max(bank, cloudPuff(q, vec2(-0.037, 0.009), vec2(0.053, 0.019)));
        bank = max(bank, cloudPuff(q, vec2(0.022, 0.015), vec2(0.062, 0.025)));
        bank = max(bank, cloudPuff(q, vec2(0.082, 0.002), vec2(0.077, 0.011)));
        return bank;
      }
      void main() {
        vec3 d = normalize(vSky);
        float up = pow(clamp((d.y + 0.031) / 0.272, 0.0, 1.0), 0.57);
        vec3 sky = mix(uHaze, uTop, up);
        float sunDistance = distance(d, uSun);
        float halo = exp(-sunDistance * 7.0) * 0.57;
        sky = mix(sky, uSunColor, halo);
        float sunDisk = 1.0 - smoothstep(0.036, 0.039, sunDistance);
        sky = mix(sky, mix(uSunColor, vec3(1.0, 0.97, 0.83), 0.80), sunDisk * 0.97);
        vec2 skyUV = vec2(atan(d.x, -d.z) + uTime * 0.0011, d.y);
        float cloud = cloudBank(skyUV, vec2(-0.77, 0.066), 1.28);
        cloud = max(cloud, cloudBank(skyUV, vec2(-0.45, 0.125), 0.75));
        cloud = max(cloud, cloudBank(skyUV, vec2(0.135, 0.130), 1.03));
        cloud = max(cloud, cloudBank(skyUV, vec2(0.32, 0.033), 0.69));
        cloud = max(cloud, cloudBank(skyUV, vec2(-1.26, 0.184), 1.34));
        float wisp = sin(skyUV.x * 156.0 + skyUV.y * 116.0) * sin(skyUV.y * 224.0) * 0.08;
        cloud = clamp(cloud * (0.92 + wisp), 0.0, 1.0);
        vec3 cloudColor = mix(uHaze, vec3(1.0, 0.966, 0.884), 0.76);
        sky = mix(sky, cloudColor, cloud * 0.88);
        gl_FragColor = vec4(sky, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = mesh(scene, new THREE.SphereGeometry(204, 36, 26), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -10;

  const waterUniforms = {
    uTime: skyUniforms.uTime, uHorizon: skyUniforms.uHaze, uSun: skyUniforms.uSun,
    uShallow: { value: color(0x92c9b3) }, uDeep: { value: color(0x4e97a2) }, uGlint: { value: color(0xffdfad) },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    toneMapped: false,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        float wave = sin(world.z * 1.85 + world.x * 0.18 - uTime * 1.4) * 0.032;
        wave += sin(world.x * 1.34 + world.z * 0.46 + uTime * 0.83) * 0.016;
        world.y += wave;
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uShallow, uDeep, uHorizon, uGlint, uSun;
      varying vec3 vWorld;

      void main() {
        vec2 p = vWorld.xz;
        float depth = -p.y;
        float wave = sin(p.y * 2.06 - uTime * 1.38 + 0.57 * sin(p.x * 0.74));
        float crossWave = sin(p.y * 3.84 + p.x * 1.12 + uTime * 0.67);
        float chop = sin(p.y * 8.1 - p.x * 0.97 - uTime * 1.88);
        float ridges = smoothstep(0.48, 0.98, wave * 0.56 + crossWave * 0.30 + chop * 0.14);
        vec3 sea = mix(uShallow, uDeep, smoothstep(5.6, 34.0, depth));
        sea += wave * vec3(0.017, 0.033, 0.030);
        sea = mix(sea, vec3(0.83, 0.94, 0.89), ridges * 0.32);
        vec3 lineOfSight = normalize(vWorld - cameraPosition);
        float towardsSun = abs(lineOfSight.x - uSun.x);
        float shimmer = pow(max(0.0, wave * 0.45 + crossWave * 0.35 + chop * 0.2), 2.3);
        sea = mix(sea, uGlint, shimmer * exp(-towardsSun * 12.0) * 0.52);
        float shore = depth - 6.65 + 0.15 * sin(p.x * 0.43 + uTime * 0.73);
        float lace = 1.0 - smoothstep(0.045, 0.16, abs(shore + 0.13 * sin(uTime * 1.45)));
        lace += (1.0 - smoothstep(0.04, 0.16, abs(shore - 0.52 + 0.20 * sin(uTime * 1.04)))) * 0.47;
        sea = mix(sea, vec3(0.91, 0.94, 0.85), lace * (0.49 + crossWave * 0.11));
        float aerial = 1.0 - exp(-pow(distance(vWorld, cameraPosition) * 0.018, 1.45));
        sea = mix(sea, uHorizon, aerial * 0.96);
        gl_FragColor = vec4(sea, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const ocean = mesh(scene, new THREE.PlaneGeometry(406, 258, 138, 93), waterMat, 0, -0.535, -132.5);
  ocean.rotation.x = -PI / 2;

  const coastline = [
    [-20, -0.92, 0xadb99d], [-8.9, -0.78, 0xb9c8a4], [-7.45, -0.65, 0xc3bf98],
    [-6.29, -0.495, 0xc6b38c], [-5.4, -0.33, 0xe2c69b], [-4.54, -0.15, 0xe6d0a6],
    [-3.43, 0.04, 0xdac69b], [-2.52, 0.068, 0xd1c299], [-1.62, -0.032, 0xd9c19a],
    [1.63, -0.032, 0xd9c19a], [2.52, 0.044, 0xd6c39c], [3.80, 0.14, 0xcfc09a],
    [5.41, 0.23, 0xcab78e], [7.9, 0.25, 0xc9bb93], [12, 0.22, 0xc1b78f], [34, 0.15, 0xbeb98f],
  ];
  function groundAt(z) {
    for (let i = 1; i < coastline.length; i++) {
      if (z <= coastline[i][0]) {
        const a = coastline[i - 1];
        const b = coastline[i];
        return lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0]));
      }
    }
    return coastline[coastline.length - 1][1];
  }

  const landVertices = [];
  const landColors = [];
  const landIndices = [];
  const columns = 162;
  for (let row = 0; row < coastline.length; row++) {
    const [z, height, shade] = coastline[row];
    for (let column = 0; column <= columns; column++) {
      const x = lerp(-176, 176, column / columns);
      const rise = (Math.abs(z) > 2 ? 0.029 : 0) * sin(x * 0.37 + z * 0.51) +
        (z < -5.35 && z > -9.0 ? 0.024 * sin(x * 0.77) : 0);
      landVertices.push(x, height + rise, z);
      const tint = color(shade).multiplyScalar(0.97 + 0.046 * random());
      landColors.push(tint.r, tint.g, tint.b);
      if (column < columns && row + 1 < coastline.length) {
        const a = row * (columns + 1) + column;
        landIndices.push(a, a + columns + 1, a + 1, a + 1, a + columns + 1, a + columns + 2);
      }
    }
  }
  const landGeom = new THREE.BufferGeometry();
  landGeom.setIndex(landIndices);
  landGeom.setAttribute('position', new THREE.Float32BufferAttribute(landVertices, 3));
  landGeom.setAttribute('color', new THREE.Float32BufferAttribute(landColors, 3));
  landGeom.computeVertexNormals();
  mesh(scene, landGeom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })).receiveShadow = true;

  const roadTexture = paint(1024, 320, (ctx) => {
    const soft = ctx.createLinearGradient(0, 0, 0, 320);
    soft.addColorStop(0, '#b5a289');
    soft.addColorStop(0.26, '#c5ad91');
    soft.addColorStop(0.60, '#c1aa91');
    soft.addColorStop(1, '#af9b84');
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, 1024, 320);
    for (let i = 0; i < 16500; i++) {
      ctx.fillStyle = random() < 0.47 ? '#594f4325' : '#ffebcc35';
      ctx.fillRect(random() * 1024, random() * 320, 0.4 + random() * 2.4, 0.6 + random() * 1.4);
    }
    ctx.fillStyle = '#f4e3bcad';
    ctx.fillRect(0, 15, 1024, 2);
    ctx.fillRect(0, 302, 1024, 2);
    ctx.fillStyle = '#f4e3bc63';
    for (let i = 0; i < 1024; i += 256) ctx.fillRect(i + 52, 177, 94, 2);
  });
  roadTexture.wrapS = THREE.RepeatWrapping;
  roadTexture.repeat.x = 24;
  roadTexture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
  const road = mesh(scene, new THREE.PlaneGeometry(192, 3.22),
    new THREE.MeshStandardMaterial({ map: roadTexture, roughness: 0.99 }), 0, -0.014, 0);
  road.rotation.x = -PI / 2;
  road.receiveShadow = true;


  const instanceDummy = new THREE.Object3D();
  function scatter(parent, geometry, mat, entries) {
    const objects = new THREE.InstancedMesh(geometry, mat, entries.length);
    entries.forEach(([x, y, z, sx, sy, sz, yaw, roll, shade], i) => {
      instanceDummy.position.set(x, y, z);
      instanceDummy.scale.set(sx, sy, sz);
      instanceDummy.rotation.set(0, yaw, roll);
      instanceDummy.updateMatrix();
      objects.setMatrixAt(i, instanceDummy.matrix);
      if (shade !== undefined) objects.setColorAt(i, color(shade));
    });
    parent.add(objects);
    return objects;
  }

  const duneTile = group(scene);
  const tileLength = 25;
  const blades = [];
  const petals = [];
  const pollen = [];
  const stems = [];
  const pebbles = [];
  const grassColors = [0x818b56, 0x9e9b58, 0x6b865f, 0xc4ae6e, 0xa8a363];
  const bloomColors = [0xffedce, 0xfff2d8, 0xe7a47c, 0xf4e2ab];
  for (let i = 0; i < 194; i++) {
    const x = random() * tileLength;
    const z = random() < 0.62 ? -1.76 - random() * 3.80 : 1.75 + random() * 4.7;
    const y = groundAt(z) - 0.044;
    const width = 0.18 + random() * 0.31;
    const height = 0.18 + random() * (z > 0 ? 0.42 : 0.30);
    const stemColor = grassColors[Math.floor(random() * grassColors.length)];
    for (let n = 0; n < 8; n++) {
      const bladeHeight = height * (0.48 + random() * 0.64);
      blades.push([x + (random() - 0.5) * width, y, z + (random() - 0.5) * width, 0.10 + random() * 0.10,
        bladeHeight, 0.09, random() * tau, (random() - 0.5) * 0.58,
        n % 3 === 0 ? grassColors[Math.floor(random() * grassColors.length)] : stemColor]);
    }
    if (i % 5 === 0 && Math.abs(z) < 4.6) {
      const shade = bloomColors[Math.floor(random() * bloomColors.length)];
      for (let j = 0; j < 3; j++) {
        const bx = x + (random() - 0.5) * 0.40;
        const bz = z + (random() - 0.5) * 0.37;
        const h = 0.14 + random() * 0.24;
        const radius = 0.023 + random() * 0.018;
        stems.push([bx, y + h * 0.51, bz, 0.006, h, 0.006, 0, 0, 0x728954]);
        pollen.push([bx, y + h + 0.012, bz, radius * 0.66, 0.017, radius * 0.66, 0, 0, 0xe5af49]);
        for (let k = 0; k < 5; k++) {
          const a = k * tau / 5;
          petals.push([bx + cos(a) * radius, y + h, bz + sin(a) * radius,
            radius * 0.90, 0.012, radius * 0.50, -a, 0, shade]);
        }
      }
    }
  }
  const stoneColors = [0xa69d85, 0xb9a990, 0xc5b499, 0x959182, 0xa2a08c];
  for (let i = 0; i < 96; i++) {
    const x = random() * tileLength;
    const z = (random() < 0.54 ? -1 : 1) * (1.65 + random() * 4.45);
    const r = 0.039 + Math.pow(random(), 2.3) * 0.21;
    pebbles.push([x, groundAt(z) + r * 0.12, z, r * (1.10 + random() * 0.53), r * 0.38,
      r, random() * tau, (random() - 0.5) * 0.33, stoneColors[Math.floor(random() * stoneColors.length)]]);
  }

  const bladeVerts = [];
  const bladeIndices = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const spread = 0.22 * Math.pow(1 - t, 0.88) + 0.002;
    const curve = 0.52 * t * t;
    bladeVerts.push(curve - spread, t, -t * 0.16, curve + spread, t, t * 0.17);
    if (i < 6) bladeIndices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(bladeVerts, 3));
  blade.setIndex(bladeIndices);
  blade.computeVertexNormals();
  const grassMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 1 });
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms.uWind = skyUniforms.uTime;
    shader.vertexShader = 'uniform float uWind;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      #ifdef USE_INSTANCING
        float sway = sin(uWind * 1.95 + instanceMatrix[3].x * 0.61 + instanceMatrix[3].z * 1.65);
        transformed.x += sway * position.y * position.y * 0.24;
      #endif
    `);
  };
  const wildflowerMat = material(0xffffff, 0.95);
  const rock = new THREE.IcosahedronGeometry(1, 1);
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const smallBall = new THREE.SphereGeometry(1, 8, 6);
  scatter(duneTile, blade, grassMat, blades);
  scatter(duneTile, peg, wildflowerMat, stems);
  scatter(duneTile, smallBall, wildflowerMat, petals);
  scatter(duneTile, smallBall, wildflowerMat, pollen);
  scatter(duneTile, rock, rockMat, pebbles);
  const driftwood = material(0xa58d6a, 0.98);
  const driftwoodLight = material(0xd8bd91, 0.98);
  for (const [x, z] of [[3.1, -4.31], [16.9, 3.62], [23.4, -3.79]]) {
    const y = groundAt(z) + 0.064;
    const drift = [[x - 0.44, y, z + 0.11], [x - 0.13, y + 0.048, z + 0.02], [x + 0.25, y - 0.008, z - 0.09], [x + 0.37, y + 0.11, z - 0.16]];
    tube(duneTile, driftwood, drift, 0.049);
    tube(duneTile, driftwoodLight, drift.map(([a, b, c]) => [a, b + 0.030, c + 0.022]), 0.011);
  }
  const duneTiles = [duneTile];
  for (let i = 1; i < 5; i++) {
    const tile = duneTile.clone();
    duneTiles.push(tile);
    scene.add(tile);
  }

  const skerries = [0x768c83, 0x6b8480, 0x87988b, 0x8b9c89, 0x627b78];
  function headland(x, z, spread, height, count) {
    const stones = [];
    for (let i = 0; i < count; i++) {
      const offset = (i / (count - 1) - 0.5) * spread;
      const envelope = 0.38 + (1 - Math.abs(offset / spread) * 2) * 0.62;
      const sx = 0.7 + random() * spread * 0.23;
      const sy = height * (0.55 + random() * 0.35) * envelope;
      stones.push([x + offset, -0.61 + sy * 0.29, z + (random() - 0.5) * 2.0, sx, sy, 0.76 + random() * 1.8,
        random() * tau, (random() - 0.5) * 0.51, skerries[i % skerries.length]]);
    }
    scatter(scene, rock, rockMat, stones);
  }
  headland(4.7, -22.4, 9.2, 1.39, 23);
  headland(12.9, -29.5, 8.9, 0.88, 16);
  headland(-27, -58, 25, 1.65, 22);

  const lanternTower = group(scene, 5.50, 0.58, -22.0);
  const plaster = material(0xf3e6ca, 0.79);
  const towerRed = material(0xb65f4b, 0.81);
  const balconyIron = material(0x535e58, 0.65);
  function towerRing(top, bottom, height, y, mat) {
    return mesh(lanternTower, new THREE.CylinderGeometry(top, bottom, height, 20), mat, 0, y, 0);
  }
  towerRing(0.36, 0.44, 0.16, 0.04, balconyIron);
  towerRing(0.222, 0.323, 1.66, 0.92, plaster);
  towerRing(0.260, 0.296, 0.35, 0.67, towerRed);
  towerRing(0.229, 0.255, 0.30, 1.28, towerRed);
  towerRing(0.307, 0.298, 0.10, 1.77, balconyIron);
  towerRing(0.208, 0.211, 0.065, 2.105, balconyIron);
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xffe7af, emissive: 0xffb85d, emissiveIntensity: 0.37, roughness: 0.39 });
  towerRing(0.185, 0.188, 0.182, 1.997, beaconMat);
  for (let k = 0; k < 8; k++) {
    const a = k * tau / 8;
    rod(lanternTower, balconyIron, v(0.206 * cos(a), 1.866, 0.206 * sin(a)), v(0.206 * cos(a), 2.10, 0.206 * sin(a)), 0.016);
  }
  mesh(lanternTower, new THREE.ConeGeometry(0.263, 0.31, 20), towerRed, 0, 2.25, 0);
  oval(lanternTower, towerRed, 0, 2.418, 0, 0.037, 0.050, 0.037);

  const sailing = group(scene, -12.5, -0.47, -35);
  mesh(sailing, loft([[-0.55, 0.007, 0.010, 0.025], [-0.37, 0.013, 0.145, 0.078],
    [0.25, 0.012, 0.123, 0.074], [0.52, 0.05, 0.003, 0.006]], 16, 16), enamel);
  rod(sailing, plaster, v(-0.04, 0.021, 0), v(-0.04, 1.15, 0), 0.013);
  function pennant(points, mat) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
    geometry.setIndex([0, 1, 3, 1, 2, 3, 2, 0, 3]);
    geometry.computeVertexNormals();
    return mesh(sailing, geometry, mat);
  }
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xffebc7, roughness: 0.97, side: THREE.DoubleSide });
  pennant([[-0.057, 1.11, 0], [-0.058, 0.127, 0], [-0.52, 0.18, -0.075], [-0.18, 0.46, 0.059]], sailMat);
  pennant([[0.04, 0.88, -0.01], [0.063, 0.16, -0.01], [0.43, 0.205, 0.07], [0.16, 0.42, 0.095]], sailMat);

  const gulls = [];
  const gullMat = new THREE.MeshStandardMaterial({ color: 0x5c696b, side: THREE.DoubleSide, roughness: 1 });
  for (let i = 0; i < 5; i++) {
    const root = group(scene);
    const wings = [];
    for (const s of [-1, 1]) {
      const wingGeometry = new THREE.BufferGeometry();
      wingGeometry.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, -0.035, s * 0.23, 0.074, -0.139, s * 0.50, 0.044, -0.015, s * 0.22, 0.016, 0.041,
      ], 3));
      wingGeometry.setIndex([0, 1, 3, 1, 2, 3]);
      wingGeometry.computeVertexNormals();
      wings.push(mesh(root, wingGeometry, gullMat));
    }
    oval(root, gullMat, 0, 0.01, 0, 0.046, 0.027, 0.105);
    root.scale.setScalar(0.51 + i * 0.061);
    gulls.push({ root, wings });
  }


  const shots = {
    chase: { yaw: 0.23, pitch: 0.106, distance: 8.65, targetX: 0, targetY: 1.73, slide: 0.162 },
    orbit: { yaw: -0.22, pitch: 0.258, distance: 9.8, targetX: 0, targetY: 1.64, slide: 0.151 },
    detail: { yaw: 0.45, pitch: 0.077, distance: 5.52, targetX: 0.20, targetY: 2.47, slide: 0.163 },
  };
  const viewpoint = { ...shots.chase };
  const look = v(0, 0, 0);
  let shot = 'chase';
  let yawGoal = shots.chase.yaw;
  let pitchGoal = shots.chase.pitch;
  let manual = false;
  let drag = null;
  let playing = !reduceMotion;
  let dusk = false;
  let duskMix = 0;
  let time = 0;
  let distance = 0;
  let lastFrame = null;

  const colors = [
    [skyUniforms.uTop.value, 0x83c4bf, 0x8989ae], [skyUniforms.uHaze.value, 0xf5e7c9, 0xf4ad89],
    [skyUniforms.uSunColor.value, 0xffe0a0, 0xff925c], [waterUniforms.uShallow.value, 0x89c4ae, 0xb799a1],
    [waterUniforms.uDeep.value, 0x478ca0, 0x5c6593], [waterUniforms.uGlint.value, 0xffdb9c, 0xffb173],
    [scene.fog.color, 0xdfe1cd, 0xe2ac9a], [key.color, 0xffe3b0, 0xffa66b],
    [hemi.color, 0xfff1df, 0xffc5ab], [hemi.groundColor, 0x99a68e, 0x89829d], [rimLight.color, 0xc1ede6, 0xe8b2d4],
  ].map(([live, day, evening]) => [live, color(day), color(evening)]);
  const sunDay = v(-0.025, 0.103, -1).normalize();
  const sunEvening = v(0.10, 0.064, -1).normalize();
  key.shadow.camera.updateProjectionMatrix();

  function resize() {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    camera.aspect = width / height;
    renderer.setSize(width, height, false);
    camera.updateProjectionMatrix();
  }

  function updateLights(dt) {
    duskMix = reduceMotion ? Number(dusk) : damp(duskMix, Number(dusk), 2.9, dt);
    for (const [live, day, evening] of colors) live.lerpColors(day, evening, duskMix);
    skyUniforms.uSun.value.copy(sunDay).lerp(sunEvening, duskMix).normalize();
    key.position.set(lerp(-3.8, 4.5, duskMix), lerp(7.6, 3.5, duskMix), lerp(5.5, 3.1, duskMix));
    hemi.intensity = lerp(2.05, 1.59, duskMix);
    key.intensity = lerp(2.45, 2.84, duskMix);
    rimLight.intensity = lerp(1.22, 1.44, duskMix);
    beaconMat.emissiveIntensity = lerp(0.37, 1.7 + 0.40 * sin(time * 1.8), duskMix);
    headlight.emissiveIntensity = lerp(0.29, 0.97, duskMix);
  }

  function updateCamera(dt) {
    const preset = shots[shot];
    const yaw = yawGoal + (shot === 'orbit' && !manual ? sin(time * 0.72) * 0.60 : 0);
    const approach = (now, target) => reduceMotion ? target : damp(now, target, drag ? 17 : 4.7, dt);
    viewpoint.yaw = approach(viewpoint.yaw, yaw);
    viewpoint.pitch = approach(viewpoint.pitch, pitchGoal);
    viewpoint.distance = approach(viewpoint.distance, preset.distance);
    viewpoint.targetX = approach(viewpoint.targetX, preset.targetX);
    viewpoint.targetY = approach(viewpoint.targetY, preset.targetY);
    viewpoint.slide = approach(viewpoint.slide, preset.slide);
    const compact = 1 - clamp((camera.aspect - 0.54) / 0.73, 0, 1);
    const radius = viewpoint.distance * max(1, 0.84 / camera.aspect);
    const planar = radius * cos(viewpoint.pitch);
    const frameHeight = 2 * radius * Math.tan(camera.fov * PI / 360);
    look.set(viewpoint.targetX, viewpoint.targetY + (reduceMotion ? 0 : 0.018 * sin(time * 1.67)), 0);
    camera.position.set(look.x + sin(viewpoint.yaw) * planar, look.y + sin(viewpoint.pitch) * radius, cos(viewpoint.yaw) * planar);
    camera.lookAt(look);
    camera.translateX(-frameHeight * camera.aspect * lerp(viewpoint.slide, 0.014, compact));
    camera.translateY(frameHeight * lerp(0.021, 0.139, compact));
    sky.position.copy(camera.position);
  }

  const playLabel = playButton.querySelector('.play-label');
  const lightLabel = lightButton.querySelector('.light-label');
  function updatePlayButton() {
    playButton.dataset.playing = String(playing);
    playLabel.textContent = playing ? '暂停' : '播放';
  }
  function togglePlay() {
    playing = !playing;
    updatePlayButton();
  }
  playButton.addEventListener('click', togglePlay);
  lightButton.addEventListener('click', () => {
    dusk = !dusk;
    document.documentElement.dataset.light = dusk ? 'dusk' : 'day';
    lightLabel.textContent = dusk ? '切换白昼' : '切换日落';
  });
  for (const button of shotButtons) {
    button.addEventListener('click', () => {
      shot = button.dataset.shot;
      yawGoal = shots[shot].yaw;
      pitchGoal = shots[shot].pitch;
      manual = false;
      for (const other of shotButtons) other.setAttribute('aria-pressed', String(button === other));
    });
  }
  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !event.repeat && document.activeElement === document.body) {
      event.preventDefault();
      togglePlay();
    }
  });

  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: viewpoint.yaw, pitch: viewpoint.pitch };
    canvas.setPointerCapture(event.pointerId);
    stage.dataset.dragging = 'true';
  });
  canvas.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) manual = true;
    if (!manual) return;
    yawGoal = clamp(drag.yaw - dx * 0.007, -1.20, 1.20);
    pitchGoal = clamp(drag.pitch + dy * 0.0044, 0.032, 0.73);
  });
  function stopDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    stage.dataset.dragging = 'false';
  }
  canvas.addEventListener('pointerup', stopDrag);
  canvas.addEventListener('pointercancel', stopDrag);
  canvas.addEventListener('lostpointercapture', stopDrag);

  resize();
  window.addEventListener('resize', resize);
  updatePlayButton();
  renderer.setAnimationLoop((now) => {
    const dt = lastFrame === null ? 0 : clamp((now - lastFrame) * 0.001, 0, 0.05);
    const firstFrame = lastFrame === null;
    lastFrame = now;
    if (playing) {
      time += dt;
      distance += dt * 5.15;
    }
    skyUniforms.uTime.value = time;
    animateRider(distance, time);
    roadTexture.offset.x = (distance / 8) % 1;
    for (let i = 0; i < duneTiles.length; i++) duneTiles[i].position.x = (i - 2) * tileLength - (distance % tileLength);
    sailing.position.x = -12.5 + 2.4 * sin(time * 0.13);
    sailing.position.y = -0.47 + 0.057 * sin(time * 1.23);
    sailing.rotation.z = 0.069 * sin(time * 0.86);
    for (let i = 0; i < gulls.length; i++) {
      const { root, wings } = gulls[i];
      const glide = (time * 0.63 + i * 1.34) % 34;
      root.position.set(-14.7 + glide, 4.17 + 0.28 * sin(time * 0.53 + i * 0.94) + i * 0.19, -19.2 - i * 1.32);
      root.rotation.y = 0.53 + 0.18 * sin(time * 0.45 + i);
      const flap = 0.13 + 0.32 * sin(time * (4.0 + i * 0.34) + i * 1.79);
      wings[0].rotation.z = -flap;
      wings[1].rotation.z = flap;
    }
    updateLights(dt);
    updateCamera(dt);
    renderer.render(scene, camera);
    if (firstFrame) {
      sceneStatus.hidden = true;
      document.documentElement.dataset.ready = 'true';
    }
  });
}
