import * as T from "three";

// Geometric garnish in the foreground, with a separate still-life behind the WebGL view.
export function garnish(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!gl) return () => {};
  const renderer = new T.WebGLRenderer({
    canvas,
    context: gl,
    alpha: true,
    antialias: true,
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(36, 1, 0.1, 80);
  camera.position.z = 9;
  const key = new T.DirectionalLight(0xffe0a0, 3.3);
  key.position.set(-4, 6, 3);
  const rim = new T.DirectionalLight(0xff992f, 5);
  rim.position.set(3, 3, -3);
  scene.add(key, rim, new T.HemisphereLight(0xfff3da, 0x692506, 1.3));
  const green = new T.MeshStandardMaterial({
    color: 0x6a982e,
    roughness: 0.67,
    side: T.DoubleSide,
  });
  const red = new T.MeshStandardMaterial({ color: 0xd62607, roughness: 0.34 });
  const vein = new T.MeshStandardMaterial({ color: 0x96ac42 });
  function leaf() {
    const g = new T.Group(),
      verts: number[] = [],
      faces: number[] = [];
    for (let i = 0; i <= 28; i++) {
      const x = i / 28,
        w = Math.sin(x * Math.PI) ** 0.8 * (i % 2 ? 0.205 : 0.184);
      for (let j = -1; j <= 1; j++)
        verts.push(
          x - 0.5,
          j * w,
          0.13 * Math.sin(x * 3.2) + j * j * w * 0.42 + 0.1 * j * x,
        );
      if (!i) continue;
      const k = i * 3;
      faces.push(
        k - 3,
        k,
        k + 1,
        k - 3,
        k + 1,
        k - 2,
        k - 2,
        k + 1,
        k + 2,
        k - 2,
        k + 2,
        k - 1,
      );
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    const path = new T.CatmullRomCurve3(
      Array.from(
        { length: 18 },
        (_, i) =>
          new T.Vector3(
            i / 17 - 0.5,
            0,
            0.13 * Math.sin((i / 17) * 3.2) + 0.005,
          ),
      ),
    );
    g.add(
      new T.Mesh(geo, green),
      new T.Mesh(new T.TubeGeometry(path, 22, 0.008, 5, false), vein),
    );
    return g;
  }
  function chili() {
    const g = new T.Group();
    const points = Array.from({ length: 29 }, (_, i) => {
      const t = i / 28;
      return new T.Vector2(
        0.092 * Math.sin(Math.PI * t) ** 0.45 * (1.5 - t),
        t - 0.5,
      );
    });
    const geo = new T.LatheGeometry(points, 18);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const t = pos.getY(i) + 0.5;
      pos.setX(i, pos.getX(i) + t * t * 0.37);
    }
    geo.computeVertexNormals();
    const stem = new T.CatmullRomCurve3([
      new T.Vector3(0, -0.45, 0),
      new T.Vector3(-0.015, -0.56, 0),
      new T.Vector3(0.1, -0.69, 0),
    ]);
    g.add(
      new T.Mesh(geo, red),
      new T.Mesh(new T.TubeGeometry(stem, 12, 0.022, 6, false), green),
    );
    return g;
  }
  const objects = [
    [-2.13, 1.24, 0.5, 0.62],
    [1.61, 1.79, 0.38, -0.85],
    [2.25, -0.54, 0.53, 0.95],
    [-1.89, -1.96, 0.28, -0.5],
    [-2.38, -0.96, 0.62, -1.03],
    [1.98, 0.89, 0.48, 1.05],
  ].map(([x, y, size, angle], i) => {
    const item = i < 4 ? leaf() : chili();
    item.scale.setScalar(size);
    item.position.set(x, y, i * 0.07);
    scene.add(item);
    return { item, y, angle };
  });
  const dust = new T.BufferGeometry(),
    vertices = [];
  for (let i = 0; i < 155; i++) {
    const angle = i * 2.39996,
      r = 1.95 + 0.95 * Math.sin(i * 8.77) ** 2;
    vertices.push(r * Math.cos(angle), r * Math.sin(angle), Math.cos(i * 1.7));
  }
  dust.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  const sparks = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffab4c,
      size: 0.014,
      opacity: 0.65,
      transparent: true,
    }),
  );
  scene.add(sparks);
  let tx = 0,
    ty = 0,
    frame = 0,
    last = 0;
  function move(e: PointerEvent) {
    tx = (e.clientX / innerWidth - 0.5) * 0.32;
    ty = (e.clientY / innerHeight - 0.5) * 0.28;
  }
  const resize = new ResizeObserver(() => {
    const size = canvas.clientWidth;
    if (size)
      renderer.setSize(
        Math.min(size * devicePixelRatio, 1250),
        Math.min(size * devicePixelRatio, 1250),
        false,
      );
  });
  resize.observe(canvas);
  window.addEventListener("pointermove", move);
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - last < 32 || canvas.getBoundingClientRect().bottom < 0) return;
    last = now;
    const t = now / 1000;
    camera.position.x += (tx - camera.position.x) * 0.06;
    camera.position.y += (-ty - camera.position.y) * 0.06;
    objects.forEach(({ item, y, angle }, i) => {
      item.position.y = y + 0.09 * Math.sin(t * 0.8 + i * 4);
      item.rotation.set(
        0.6 * Math.cos(t * 0.64 + i),
        0.8 * Math.sin(t * 0.53 + i),
        angle + 0.2 * Math.sin(t * 0.58 + i),
      );
    });
    sparks.rotation.z = t * 0.022;
    renderer.render(scene, camera);
  }
  draw(40);
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    window.removeEventListener("pointermove", move);
    scene.traverse((o) => {
      if (o instanceof T.Mesh || o instanceof T.Points) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    renderer.dispose();
  };
}
