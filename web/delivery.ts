import * as T from "three";

// Illustrative diorama, no GPS or road coordinates. Movement is driven by server stages.
export function city(canvas: HTMLCanvasElement, stage: () => number) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true });
  if (!gl) return () => {};
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    antialias: true,
    alpha: true,
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-8, 8, 3, -3, 0.1, 80);
  const colors = new Map<number, T.MeshStandardMaterial>();
  const cube = new T.BoxGeometry(1, 1, 1),
    sphere = new T.IcosahedronGeometry(0.5, 1),
    round = new T.CylinderGeometry(0.5, 0.5, 1, 16);
  function part(
    group: T.Object3D,
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    shape: T.BufferGeometry = cube,
  ) {
    if (!colors.has(color))
      colors.set(
        color,
        new T.MeshStandardMaterial({
          color,
          flatShading: true,
          roughness: 0.76,
          emissive: color === light ? 0xfb8829 : 0,
          emissiveIntensity: 0.6,
        }),
      );
    const mesh = new T.Mesh(shape, colors.get(color));
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    group.add(mesh);
    return mesh;
  }
  const light = 0xffce76,
    orange = 0xff650b,
    ink = 0x251d2a,
    cream = 0xffeac0;
  scene.add(new T.HemisphereLight(0xffdfc2, 0xb493aa, 1.8));
  const sun = new T.DirectionalLight(0xffdca6, 2.7);
  sun.position.set(5, 7, 6);
  scene.add(sun);
  part(scene, 0x373041, 0, -0.12, 0, 18, 0.25, 5);
  part(scene, 0x49414c, 0, 0.03, 0.95, 18, 0.08, 1.98);
  for (let i = -14; i < 15; i++)
    part(scene, cream, i * 0.65, 0.08, 0.95, 0.32, 0.01, 0.04);
  for (let i = -6; i < 7; i++) {
    const h = 1.5 + Math.cos(i * 17) * 0.91;
    part(scene, 0x302838, i * 1.42, h / 2, -3, 1.34, h, 1);
    for (let j = 0; j < Math.floor(h / 0.45); j++)
      part(
        scene,
        (i + j) % 3 ? 0x574452 : light,
        i * 1.42,
        0.35 + j * 0.4,
        -2.49,
        0.65,
        0.15,
        0.025,
      );
  }
  for (const side of [-1, 1]) {
    const x = side * 5.7;
    part(
      scene,
      side < 0 ? 0xdb6640 : 0x82a09b,
      x,
      0.82,
      -0.85,
      2.45,
      1.64,
      1.5,
    );
    part(scene, ink, x, 0.69, -0.06, 0.52, 1.35, 0.09);
    for (const offset of [-0.73, 0.73])
      part(scene, light, x + offset, 0.9, -0.05, 0.5, 0.63, 0.05);
    if (side < 0) {
      part(scene, cream, x, 1.69, -0.85, 2.6, 0.18, 1.6);
      for (let i = 0; i < 9; i++)
        part(
          scene,
          i % 2 ? cream : orange,
          x - 1.12 + 0.28 * i,
          1.45,
          -0.02,
          0.28,
          0.12,
          0.74,
        ).rotation.x = 0.35;
    } else {
      const roof = new T.ConeGeometry(1.84, 0.94, 4);
      roof.rotateY(Math.PI / 4);
      part(scene, 0xc75432, x, 2.09, -0.85, 1, 1, 0.7, roof);
      part(scene, cream, x + 0.7, 2.22, -0.93, 0.28, 0.64, 0.24);
    }
    for (const px of [2.5, 3.5, 7.6]) {
      part(scene, 0x8d5746, side * px, 0.5, -0.65, 0.14, 1, 0.14);
      part(scene, 0x578464, side * px, 1.15, -0.65, 0.87, 1.28, 0.86, sphere);
    }
    part(scene, ink, side * 4.15, 0.82, -0.1, 0.06, 1.6, 0.06);
    part(scene, light, side * 4.15, 1.65, -0.1, 0.29, 0.35, 0.29, sphere);
  }
  const bike = new T.Group();
  scene.add(bike);
  for (const x of [-0.47, 0.47]) {
    part(bike, ink, x, 0.27, 0, 0.49, 0.23, 0.49, round).rotation.x =
      Math.PI / 2;
    part(bike, cream, x, 0.27, 0.13, 0.22, 0.04, 0.22, round).rotation.x =
      Math.PI / 2;
  }
  part(bike, orange, -0.11, 0.51, 0, 1.17, 0.36, 0.49, sphere);
  part(bike, orange, 0.42, 0.64, 0, 0.2, 0.69, 0.29).rotation.z = 0.18;
  part(bike, light, 0.54, 0.92, 0, 0.2, 0.21, 0.2, sphere);
  part(bike, ink, -0.22, 0.74, 0, 0.77, 0.12, 0.41);
  part(bike, orange, -0.63, 1, 0, 0.51, 0.53, 0.55);
  part(bike, cream, -0.63, 1, 0.28, 0.24, 0.1, 0.02);
  part(bike, 0xffab42, -0.08, 1.12, 0, 0.42, 0.71, 0.42, sphere).rotation.z =
    -0.23;
  part(bike, ink, 0.185, 0.9, 0.18, 0.11, 0.47, 0.11).rotation.z = 0.55;
  part(bike, 0xc2825a, 0.03, 1.54, 0, 0.4, 0.44, 0.4, sphere);
  part(bike, ink, 0.02, 1.64, 0, 0.53, 0.35, 0.5, sphere);
  part(bike, ink, 0.15, 0.64, 0.2, 0.14, 0.54, 0.15).rotation.z = 0.27;
  const resize = new ResizeObserver(() => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = Math.max(2.6, (8 * h) / w);
    camera.top = half;
    camera.bottom = -half;
    camera.left = (-half * w) / h;
    camera.right = (half * w) / h;
    camera.updateProjectionMatrix();
  });
  resize.observe(canvas);
  let frame = 0,
    last = 0,
    x = -5.5;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - last < 48) return;
    last = now;
    const t = now / 1000;
    const target = [-5.5, -5.2, -4.8, 4.65, 5.6][stage()] ?? -5.5;
    x = reduced ? target : x + (target - x) * 0.027;
    bike.position.set(x, 0.09 + (reduced ? 0 : 0.012 * Math.sin(9 * t)), 1.39);
    camera.position.set(reduced ? 0 : 1.8 * Math.sin(t * 0.35), 7, 15);
    camera.lookAt(0, 0.96, 0);
    renderer.render(scene, camera);
  }
  draw(50);
  return () => {
    resize.disconnect();
    cancelAnimationFrame(frame);
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) obj.geometry.dispose();
    });
    for (const m of colors.values()) m.dispose();
    renderer.dispose();
  };
}
