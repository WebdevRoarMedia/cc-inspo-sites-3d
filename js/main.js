import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { Reflector } from "three/addons/objects/Reflector.js";

{
  const { gsap, ScrollTrigger, Lenis } = window;
  gsap.registerPlugin(ScrollTrigger);

  const SITES = window.SITES;
  const N = SITES.length;
  const pad = (n) => String(n).padStart(2, "0");
  const host = (u) => u.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrowMQ = matchMedia("(max-width: 900px)");
  const listMode = reduce || narrowMQ.matches;
  narrowMQ.addEventListener("change", () => location.reload());

  const body = document.body;
  const hero = document.querySelector(".hero");

  /* ---------------------------------------------------------------
     1. DOM: floor cards, list, threads
  --------------------------------------------------------------- */
  const cardHTML = (s, i) => `
    <article class="floor-card">
      <a class="fc-shot" href="${esc(s.url)}" target="_blank" rel="noopener" aria-label="Open ${esc(s.name)}">
        <div class="fc-bar"><i></i><i></i><i></i><span class="url">${esc(host(s.url))}</span></div>
        <div class="fc-img"><img src="assets/shots/${esc(s.id)}.jpg" alt="${esc(s.name)} homepage" /></div>
      </a>
      <div class="fc-copy">
        <div class="fc-head"><span class="fc-num">${pad(i + 1)}</span><h3 class="fc-name">${esc(s.name)}</h3></div>
        <p class="fc-meta"><b>${esc(s.sector)}</b> &middot; ${esc(s.place)}</p>
        <p class="fc-why">${esc(s.why)}</p>
        <div class="fc-foot">
          <div class="tags">${s.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
          <a class="btn" href="${esc(s.url)}" target="_blank" rel="noopener">Visit site <span>&rarr;</span></a>
        </div>
      </div>
    </article>`;

  const panel = document.getElementById("panel");
  if (listMode) {
    document.getElementById("sites").hidden = false;
    document.getElementById("sitesList").innerHTML = SITES.map(cardHTML).join("");
    panel.remove();
  } else {
    document.getElementById("sites").remove();
    panel.innerHTML = SITES.map(cardHTML).join("");
  }

  const THREADS = [
    ["Type", "Serif with one <em>italic</em> idea", "Reposé, The Solenne, Kategora and Kononenko lead with editorial serifs. Kategora uses the same single-italic accent we do."],
    ["Hero", "Cinematic, full-bleed openers", "Aerials, macro video and space scenes. Reposé, Lenval, Stellar and United Carriers set a mood before saying a word."],
    ["Utility", "The site as a tool", "Office selectors, draggable master plans and 3D tours. Likova, ERA, Belgrade Arbor and NRG let people explore, not just read."],
    ["Color", "One loud accent", "ZEGGO's orange-red and ERA's plum show how a single accent can carry a brand. Same logic as RM Red."],
    ["Craft", "Loading as a brand moment", "Counters and branded preloaders on Lenval, Belgrade Arbor and ZEGGO turn wait time into anticipation."],
    ["Motion", "Scroll that tells a story", "United Carriers and Kategora use scroll to drive a sequence. It is the idea behind this page."],
  ];
  document.getElementById("threadsGrid").innerHTML = THREADS.map(
    ([l, h, p]) => `<div class="thread"><span class="label">${l}</span><h3>${h}</h3><p>${p}</p></div>`
  ).join("");

  /* ---------------------------------------------------------------
     2. Smooth scroll
  --------------------------------------------------------------- */
  let lenis = null;
  if (!reduce && Lenis) {
    lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.85 });
    lenis.stop();
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  document.querySelectorAll('a[href^="#"]').forEach((a) =>
    a.addEventListener("click", (e) => {
      const id = a.getAttribute("href");
      const target = id === "#top" ? 0 : document.querySelector(id);
      if (target === null) return;
      e.preventDefault();
      if (lenis) lenis.scrollTo(target, { duration: 2 });
      else window.scrollTo({ top: target === 0 ? 0 : target.getBoundingClientRect().top + scrollY, behavior: reduce ? "auto" : "smooth" });
    })
  );

  /* ---------------------------------------------------------------
     3. Loading progress (DOM images + 3D assets)
  --------------------------------------------------------------- */
  const loaderNum = document.getElementById("loaderNum");
  const loaderBar = document.getElementById("loaderBar");
  const shown = { v: 0 };
  let best = 0;
  const showProg = () => {
    loaderNum.textContent = String(Math.round(shown.v * 100)).padStart(3, "0");
    loaderBar.style.width = `${shown.v * 100}%`;
  };
  const setProg = (v) => {
    best = Math.max(best, v);
    gsap.to(shown, { v: best, duration: 0.5, ease: "power2.out", onUpdate: showProg, overwrite: true });
  };
  let domDone = 0, assetRatio = 0;
  const imgs = [...document.images];
  const update = () => setProg(0.3 * (domDone / (imgs.length + 1)) + 0.7 * assetRatio);

  const manager = new THREE.LoadingManager();
  manager.onProgress = (_u, loaded, total) => { assetRatio = loaded / total; update(); };

  const domReady = Promise.all([
    ...imgs.map((img) =>
      img.complete
        ? (domDone++, Promise.resolve())
        : new Promise((r) => {
            const done = () => { domDone++; update(); r(); };
            img.addEventListener("load", done, { once: true });
            img.addEventListener("error", done, { once: true });
          })
    ),
    document.fonts.ready.then(() => { domDone++; update(); }),
  ]);

  /* ---------------------------------------------------------------
     4. Three.js construction site
  --------------------------------------------------------------- */
  // Scene units: the tower is 76.7 units for 246 m, so 1 unit = 3.2 m (HUD)
  const M_PER_UNIT = 3.2;
  const B_X = 31;          // tower position
  const P_X = 70;          // stack of floors waiting to be lifted

  // Tower crane KB-160 (Randonavt, CC-BY 4.0), raw model measurements
  const CRANE = { scale: 1.12, tipR: 52.64, tipY: 96.27, tipZ: -52.63, hookTop: 88.52, hookBottom: 85.79, railY: 2.77, ropeX: 1.27 };
  const CR_R = CRANE.tipR * CRANE.scale;                       // hook radius
  const CR_X = (B_X + P_X) / 2;                                // crane sits behind, equidistant from tower and stack
  const CR_Z = -Math.sqrt(CR_R * CR_R - ((P_X - B_X) / 2) ** 2);
  const slewTo = (x, z) => Math.atan2(-(x - CR_X), -(z - CR_Z)); // boom points along local -z
  const SLEW_B = slewTo(B_X, 0);
  const SLEW_P = SLEW_B + Math.atan2(Math.sin(slewTo(P_X, 0) - SLEW_B), Math.cos(slewTo(P_X, 0) - SLEW_B));

  // Camera matched to the background video: the site stands on the far bank, in the skyline
  const PLATE = {
    aspect: 16 / 9, posY: 0.6,   // video object-fit: cover; object-position 50% 60%
    shore: 0.564,                // far shoreline, as a fraction of the video's height
    fov: 36,                     // vertical field of view
    dist: 470,                   // camera to the site, so the tower reads at skyline scale
    height: 3,                   // camera height over the water
    cx: 48,                      // point the camera orbits (between mast and stack)
  };
  const SLING = 4;
  const CLEAR = 8;         // clearance over the tower while carrying

  const S = { slew: SLEW_P + 0.35, hook: 60, level: 0, orbit: 0.3, top: 0, plan: 0, active: -1, attach: 0, shown: 0 };
  const intro = { k: 1 };
  let has3D = false;
  let render3D = () => {};
  let rig = null;

  const canvas = document.getElementById("scene");

  // Tower model (NanoRay, CC-BY 4.0), in the file's raw coordinates
  const TOWER = {
    letters: "Object_23",                                  // the logo lettering
    strip: { x0: -10.7, x1: 8.9, y0: -144.3, y1: -138.2 }, // flat crown strip that held the logo
    wallMesh: "Object_29",
    ribMesh: "Object_24",
    ribPitch: 0.8025, ribX: -9.86,
    // Edges of the window bands (scene units). Cuts snap to these so no slice splits a window row.
    bandEdges: [11.43, 13.29, 14.81, 17, 17.61, 18.23, 18.85, 19.47, 20.08, 20.7, 21.32, 21.87, 22.49, 22.98, 23.79, 25.55, 27.17, 29.16, 29.78, 30.39, 31.01, 31.63, 32.25, 32.87, 33.48, 34.04, 34.65, 35.14, 35.76, 36.38, 37, 37.61, 38.23, 38.85, 39.47, 40.09, 40.7, 41.32, 41.94, 42.56, 43.17, 43.79, 44.41, 45.03, 45.65, 46.2, 46.82, 47.31, 47.92, 48.54, 49.16, 49.78, 50.4, 51.01, 51.63, 52.25, 52.87, 53.48, 54.1, 54.72, 55.34, 55.55, 57.28, 58.86, 60.58, 61.32, 61.94, 62.56, 63.18, 63.79, 64.41, 65.03, 65.65, 66.27, 66.88, 67.5, 68.12, 68.74, 69.36, 69.97, 70.53, 71.14, 71.7],
    shaftBottom: 11.43,
    crownBottom: 71.7,
  };

  const build3D = async () => {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(PLATE.fov, 1, 1, 6000);
    // Haze matched to the skyline in the video
    scene.fog = new THREE.Fog("#c8d4df", 120, 1900);

    const gltf = new GLTFLoader(manager);
    const texLoader = new THREE.TextureLoader(manager);
    const rgbe = new RGBELoader(manager);
    const loadTex = (name, repeat, srgb) => {
      const t = texLoader.load(`assets/textures/${name}.jpg`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(repeat, repeat);
      t.anisotropy = renderer.capabilities.getMaxAnisotropy();
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      return t;
    };

    const [sky, craneG, towerG] = await Promise.all([
      rgbe.loadAsync("assets/env/sky_2k.hdr"),
      gltf.loadAsync("assets/sketchfab/tower_crane_kb-160/scene.gltf"),
      gltf.loadAsync("assets/sketchfab/metlife_building/scene.gltf"),
    ]);

    // Sky and light
    sky.mapping = THREE.EquirectangularReflectionMapping;
    scene.environment = sky; // lighting only: the video is the background
    scene.environmentIntensity = 0.8;

    const sun = new THREE.DirectionalLight(0xfff2e2, 2.8);
    sun.position.set(PLATE.cx - 260, 320, 520); // from behind the camera, like the video
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    Object.assign(sun.shadow.camera, { left: -170, right: 170, top: 170, bottom: -170, near: 20, far: 900 });
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.05;
    sun.target.position.set(PLATE.cx, 0, 0);
    scene.add(sun, sun.target);

    // Ground: a concrete quay on the far bank
    const quay = new THREE.Mesh(new THREE.BoxGeometry(108, 1.6, 112), new THREE.MeshStandardMaterial({ color: "#7d7a74", roughness: 0.95 }));
    quay.position.set(39, -0.8, -32);
    quay.receiveShadow = true;
    scene.add(quay);

    // The river: a half disc toward the camera that only shows the reflection, with a light ripple.
    // Its radius keeps it short of the lawn in the video at every orbit angle.
    const waterR = PLATE.dist - PLATE.height / Math.tan(THREE.MathUtils.degToRad(2.2));
    const water = new Reflector(new THREE.CircleGeometry(waterR, 96, Math.PI, Math.PI), {
      textureWidth: Math.round(window.innerWidth * 0.6),
      textureHeight: Math.round(window.innerHeight * 0.6),
      clipBias: 0.003,
      shader: {
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, opacity: { value: 0.45 } },
        vertexShader: Reflector.ReflectorShader.vertexShader,
        fragmentShader: /* glsl */ `
          uniform vec3 color;
          uniform sampler2D tDiffuse;
          uniform float time;
          uniform float opacity;
          varying vec4 vUv;
          #include <logdepthbuf_pars_fragment>
          void main() {
            #include <logdepthbuf_fragment>
            vec4 uv = vUv;
            float y = uv.y / uv.w;
            uv.x += (sin(y * 260.0 + time * 1.7) * 0.0026 + sin(y * 95.0 - time * 1.1) * 0.0018) * uv.w;
            vec4 base = texture2DProj(tDiffuse, uv);
            gl_FragColor = vec4(base.rgb * color, base.a * opacity);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    });
    water.material.uniforms.color.value = new THREE.Color(0.72, 0.82, 0.92);
    water.material.transparent = true;
    water.material.depthWrite = false;
    water.rotation.x = -Math.PI / 2;
    water.position.set(PLATE.cx, -0.9, 0);
    scene.add(water);

    const shadowy = (o) => o.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });

    // ---------- Tower crane: fixed base on rails, slewing top, hook on the boom tip ----------
    const K = CRANE.scale;
    craneG.scene.updateMatrixWorld(true);
    const craneBase = new THREE.Group(), craneTop = new THREE.Group(), hookAsm = new THREE.Group();
    const parts = { tracks: craneBase, base: craneBase, turnable_platform: craneTop, boom: craneTop, wire_1: craneTop, wires_2: craneTop, hook: hookAsm };
    const craneMeshes = [];
    craneG.scene.traverse((o) => { if (o.isMesh) craneMeshes.push(o); });
    for (const m of craneMeshes) {
      const part = parts[m.parent && m.parent.name];
      if (!part) continue; // the hoist rope (wires_3) is drawn live
      const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (part === hookAsm) g.translate(0, -CRANE.hookTop, -CRANE.tipZ);
      part.add(new THREE.Mesh(g, m.material));
    }
    craneBase.scale.setScalar(K);
    craneTop.scale.setScalar(K);
    hookAsm.scale.setScalar(K);
    craneBase.position.set(CR_X, -CRANE.railY * K, CR_Z);
    craneTop.position.copy(craneBase.position);
    [craneBase, craneTop, hookAsm].forEach((g) => { shadowy(g); scene.add(g); });
    const TIP_Y = (CRANE.tipY - CRANE.railY) * K;
    const HOOK_DROP = (CRANE.hookTop - CRANE.hookBottom) * K;

    const cableMat = new THREE.MeshStandardMaterial({ color: "#1f1f22", roughness: 0.5, metalness: 0.6 });
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
    cyl.translate(0, -0.5, 0);
    const rope = () => { const c = new THREE.Mesh(cyl, cableMat); c.castShadow = true; scene.add(c); return c; };
    const cables = [rope(), rope()];
    const slings = [rope(), rope(), rope(), rope()];
    const DOWN = new THREE.Vector3(0, -1, 0);
    const dir = new THREE.Vector3();
    const aim = (mesh, from, to, r) => {
      dir.subVectors(to, from);
      const len = Math.max(0.01, dir.length());
      mesh.position.copy(from);
      mesh.scale.set(r, len, r);
      mesh.quaternion.setFromUnitVectors(DOWN, dir.normalize());
    };

    // ---------- The tower: logo removed, baked to vertex colours, cut into floors ----------
    const towerRoot = towerG.scene;
    {
      // Replace the flat crown strip that carried the lettering with plain wall and ribs
      const { x0, x1, y0, y1 } = TOWER.strip;
      let wallMat = null, ribMat = null, parent = null;
      towerRoot.traverse((o) => {
        if (!o.isMesh) return;
        if (o.name === TOWER.wallMesh) { wallMat = o.material; parent = o.parent; }
        if (o.name === TOWER.ribMesh) ribMat = o.material;
        const g = o.geometry, P = g.attributes.position, I = g.index;
        if (!I) return;
        const keep = [];
        for (let t = 0; t < I.count; t += 3) {
          const a = I.getX(t), b = I.getX(t + 1), c = I.getX(t + 2);
          const cx = (P.getX(a) + P.getX(b) + P.getX(c)) / 3;
          const cy = (P.getY(a) + P.getY(b) + P.getY(c)) / 3;
          const cz = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
          if (cx > x0 && cx < x1 && cy > y0 && cy < y1 && (cz > 9.5 || cz < -14.5)) continue;
          keep.push(a, b, c);
        }
        g.setIndex(keep);
      });
      const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const plane = new THREE.PlaneGeometry(w, h);
      const front = new THREE.Mesh(plane, wallMat); front.position.set(cx, cy, 9.9);
      const back = new THREE.Mesh(plane, wallMat); back.position.set(cx, cy, -14.92); back.rotation.y = Math.PI;
      parent.add(front, back);
      const rib = new THREE.BoxGeometry(0.16, h, 0.81);
      for (let x = TOWER.ribX - TOWER.ribPitch; x < x1; x += TOWER.ribPitch) {
        if (x < x0 + 0.1) continue;
        const r1 = new THREE.Mesh(rib, ribMat); r1.position.set(x, cy, 10.305);
        const r2 = new THREE.Mesh(rib, ribMat); r2.position.set(x, cy, -15.435);
        parent.add(r1, r2);
      }
    }
    // Bake every mesh into two triangle soups (glass and solid) with per-vertex colour
    towerRoot.updateMatrixWorld(true);
    const soup = { glass: { p: [], n: [], c: [] }, solid: { p: [], n: [], c: [] } };
    const v3 = new THREE.Vector3(), n3 = new THREE.Vector3(), nm = new THREE.Matrix3();
    towerRoot.traverse((o) => {
      if (!o.isMesh || o.name === TOWER.letters) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      if (!g.attributes.normal) g.computeVertexNormals();
      const P = g.attributes.position, Nn = g.attributes.normal;
      const col = o.material.color;
      const isGlass = col.b > col.r * 1.6 || col.g > col.r * 1.6;
      const dst = isGlass ? soup.glass : soup.solid;
      nm.getNormalMatrix(o.matrixWorld);
      for (let i = 0; i < P.count; i++) {
        v3.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
        n3.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize();
        dst.p.push(v3.x, v3.y, v3.z);
        dst.n.push(n3.x, n3.y, n3.z);
        dst.c.push(col.r, col.g, col.b);
      }
    });
    // Centre the shaft on the origin and collect its footprint
    const shaftPts = [];
    let sx0 = Infinity, sx1 = -Infinity, sz0 = Infinity, sz1 = -Infinity;
    for (const s of [soup.glass, soup.solid]) for (let i = 0; i < s.p.length; i += 3) {
      const y = s.p[i + 1];
      if (y > 20 && y < 60) {
        sx0 = Math.min(sx0, s.p[i]); sx1 = Math.max(sx1, s.p[i]);
        sz0 = Math.min(sz0, s.p[i + 2]); sz1 = Math.max(sz1, s.p[i + 2]);
        if (i % 30 === 0) shaftPts.push([s.p[i], s.p[i + 2]]);
      }
    }
    const ox = (sx0 + sx1) / 2, oz = (sz0 + sz1) / 2;
    for (const s of [soup.glass, soup.solid]) for (let i = 0; i < s.p.length; i += 3) { s.p[i] -= ox; s.p[i + 2] -= oz; }
    const FP = { w: sx1 - sx0, d: sz1 - sz0 };

    // Convex hull of the shaft for the slab caps
    const hull = (() => {
      const pts = shaftPts.map(([x, z]) => [x - ox, z - oz]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up = [];
      for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of pts.reverse()) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
      return lo.slice(0, -1).concat(up.slice(0, -1));
    })();
    const capShape = new THREE.Shape(hull.map(([x, z]) => new THREE.Vector2(x * 0.985, -z * 0.985)));
    const capGeo = new THREE.ExtrudeGeometry(capShape, { depth: 0.3, bevelEnabled: false });
    capGeo.rotateX(-Math.PI / 2);
    const capMat = new THREE.MeshStandardMaterial({ color: "#a9a59c", roughness: 0.9 });

    // Cut heights: podium, 14 floors snapped to window band edges, crown
    const cuts = [0, TOWER.shaftBottom];
    for (let k = 1; k < N; k++) {
      const target = TOWER.shaftBottom + ((TOWER.crownBottom - TOWER.shaftBottom) * k) / N;
      cuts.push(TOWER.bandEdges.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)));
    }
    cuts.push(TOWER.crownBottom, 77.2);

    // Triangles overlapping a height range (long ribs land in several slices; clipping trims them)
    const sliceGeo = (s, b, t) => {
      const P = [], Nn = [], C = [];
      for (let i = 0; i < s.p.length; i += 9) {
        const ya = s.p[i + 1], yb = s.p[i + 4], yc = s.p[i + 7];
        if (Math.max(ya, yb, yc) < b - 0.01 || Math.min(ya, yb, yc) > t + 0.01) continue;
        for (let k = 0; k < 9; k++) { P.push(s.p[i + k]); Nn.push(s.n[i + k]); C.push(s.c[i + k]); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(Nn, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3));
      return g;
    };
    const ranges = cuts.slice(0, -1).map((b, i) => [b, cuts[i + 1]]);
    const sliceData = ranges.map(([b, t]) => ({ range: [b, t], glass: sliceGeo(soup.glass, b, t), solid: sliceGeo(soup.solid, b, t) }));
    soup.glass = soup.solid = null;

    const glassBase = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.55, side: THREE.DoubleSide });
    const solidBase = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
    const slices = [];
    const makeSlice = (data, cap = true) => {
      const planes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0)];
      const holder = new THREE.Group();
      const body = new THREE.Group();
      for (const [geo, base] of [[data.glass, glassBase], [data.solid, solidBase]]) {
        if (!geo.attributes.position.count) continue;
        const mat = base.clone();
        mat.clippingPlanes = planes;
        mat.clipShadows = true;
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = m.receiveShadow = true;
        body.add(m);
      }
      holder.add(body);
      let slab = null;
      if (cap) {
        slab = new THREE.Mesh(capGeo, capMat);
        slab.castShadow = slab.receiveShadow = true;
        holder.add(slab);
      }
      scene.add(holder);
      const [r0, r1] = data.range;
      const F = { holder, body, slab, planes, range: data.range, h: r1 - r0, x: 0, z: 0, bottom: 0, visible: true };
      slices.push(F);
      return F;
    };
    const placeSlice = (F) => {
      F.holder.visible = F.visible;
      F.body.position.set(F.x, F.bottom - F.range[0], F.z);
      if (F.slab) F.slab.position.set(F.x, F.bottom + F.h - 0.32, F.z);
      F.planes[0].constant = -(F.bottom - 0.01);
      F.planes[1].constant = F.bottom + F.h + 0.01;
    };

    Object.assign(makeSlice(sliceData[0], false), { x: B_X, bottom: 0 });
    // Up to two floors wait under the next lift; the stack runs out as the last lifts go up
    const stackA = Object.assign(makeSlice(sliceData[1]), { x: P_X, bottom: 0 });
    const stackB = Object.assign(makeSlice(sliceData[2]), { x: P_X, bottom: stackA.h });
    const stackCount = (i) => Math.max(0, Math.min(2, N - i)); // floors still below lift i
    const stackTop = (i) => [0, stackA.h, stackA.h + stackB.h][stackCount(i)];
    const lifts = sliceData.slice(1).map((d, i) => makeSlice(d, i < N)); // 14 floors + crown
    const dropBottom = (i) => cuts[i + 1];

    // ---------- Camera and frame ----------
    let W = 1, H = 1;
    const resize = () => {
      W = hero.clientWidth;
      H = hero.clientHeight;
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    };
    window.addEventListener("resize", resize);
    resize();

    const fitDistance = (fw, fh, aspect) => {
      const half = THREE.MathUtils.degToRad(camera.fov / 2);
      return Math.max(fh, fw / aspect) / 2 / Math.tan(half);
    };
    const tSide = new THREE.Vector3(), pSide = new THREE.Vector3();
    const tTop = new THREE.Vector3(), pTop = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const upSide = new THREE.Vector3(0, 1, 0), upTop = new THREE.Vector3(0, 0, -1);
    const hookTip = new THREE.Vector3(), corner = new THREE.Vector3();
    const cA = new THREE.Vector3(), cB = new THREE.Vector3();
    const clock = new THREE.Clock();

    render3D = () => {
      const aspect = W / H;
      const wide = aspect > 1.1;
      const e = S.top;

      // Plate camera: the video's horizon and our horizon line up on screen
      const vidH = Math.max(H, W / PLATE.aspect);
      const shoreY = (H - vidH) * PLATE.posY + PLATE.shore * vidH;
      const f = H / 2 / Math.tan(THREE.MathUtils.degToRad(PLATE.fov / 2));
      const dist = PLATE.dist * (1 + 0.12 * intro.k);
      const horizonY = shoreY - (PLATE.height / dist) * f;
      const pitch = (horizonY - H / 2) / f; // tan of the upward tilt
      const a = S.orbit + 0.12 * intro.k;
      pSide.set(PLATE.cx + Math.sin(a) * dist, PLATE.height, Math.cos(a) * dist);
      tSide.set(pSide.x - Math.sin(a) * dist, PLATE.height + pitch * dist, pSide.z - Math.cos(a) * dist);

      // Top view: site plan
      const dTop = fitDistance(wide ? 260 : 190, 190, aspect);
      tTop.set(wide ? 25 : 50, 0, wide ? -10 : 0);
      pTop.set(tTop.x, dTop, tTop.z + 0.01);

      camTarget.lerpVectors(tSide, tTop, e);
      camera.position.lerpVectors(pSide, pTop, e);
      camera.position.y += Math.sin(e * Math.PI) * 60;
      camera.up.lerpVectors(upSide, upTop, e).normalize();
      camera.lookAt(camTarget);
      const shift = wide ? (1 - e) * 0.1 * W : 0;
      if (shift > 0.5) camera.setViewOffset(W, H, -shift, 0, W, H);
      else camera.clearViewOffset();
      water.visible = e < 0.5;
      water.material.uniforms.time.value = clock.getElapsedTime();

      // Rig
      const phi = S.slew;
      craneTop.rotation.y = phi;
      const sx = -Math.sin(phi), sz = -Math.cos(phi);   // boom direction
      const px = Math.cos(phi) * CRANE.ropeX * K, pz = -Math.sin(phi) * CRANE.ropeX * K; // across the boom
      const tx = CR_X + sx * CR_R, tz = CR_Z + sz * CR_R;
      const blockTop = S.hook + HOOK_DROP;
      hookAsm.position.set(tx, blockTop, tz);
      hookAsm.rotation.y = phi;
      hookTip.set(tx, S.hook, tz);
      aim(cables[0], cA.set(tx - px, TIP_Y, tz - pz), cB.set(tx - px * 0.8, blockTop - 0.2, tz - pz * 0.8), 0.09);
      aim(cables[1], cA.set(tx + px, TIP_Y, tz + pz), cB.set(tx + px * 0.8, blockTop - 0.2, tz + pz * 0.8), 0.09);

      // Floors: stacked, hanging or placed, all derived from the timeline state
      const level = Math.round(S.level);
      stackA.visible = stackCount(level) >= 1;
      stackB.visible = stackCount(level) >= 2;
      const hangIdx = S.attach > 0.5 ? Math.round(S.active) : -1;
      lifts.forEach((F, i) => {
        F.visible = i <= Math.round(S.shown);
        if (i === hangIdx) {
          F.x = tx;
          F.z = tz;
          F.bottom = S.hook - SLING - F.h;
        } else if (i < level) {
          F.x = B_X;
          F.z = 0;
          F.bottom = dropBottom(i);
        } else {
          F.x = P_X;
          F.z = 0;
          F.bottom = stackTop(i);
        }
      });
      slings.forEach((sl) => (sl.visible = hangIdx >= 0));
      if (hangIdx >= 0) {
        const F = lifts[hangIdx];
        const top = F.bottom + F.h;
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([cx, cz], k) => aim(slings[k], hookTip, corner.set(tx + cx * FP.w * 0.36, top, tz + cz * FP.d * 0.3), 0.08));
      }
      slices.forEach(placeSlice);

      renderer.render(scene, camera);
    };

    rig = { lifts, stackTop, dropBottom };
    has3D = true;
  };

  /* ---------------------------------------------------------------
     5. HUD
  --------------------------------------------------------------- */
  const hudHook = document.getElementById("hudHook");
  const hudLevel = document.getElementById("hudLevel");
  const updateHud = () => {
    hudHook.textContent = `${(S.hook * M_PER_UNIT).toFixed(1)} M`;
    const lv = Math.round(S.level);
    hudLevel.textContent = lv > N ? "Topped out" : `${pad(lv)} / ${pad(N)}`;
  };

  /* ---------------------------------------------------------------
     6. Scroll choreography
  --------------------------------------------------------------- */
  const buildHero = () => {
    if (!has3D || reduce) return;
    const { lifts, stackTop, dropBottom } = rig;
    const cards = listMode ? [] : gsap.utils.toArray(".panel .floor-card");
    if (cards.length) gsap.set(cards, { yPercent: -50 });

    const tl = gsap.timeline({
      defaults: { ease: "power2.inOut" },
      scrollTrigger: {
        trigger: hero,
        start: "top top",
        end: () => "+=" + window.innerHeight * (N + 5),
        pin: true,
        scrub: 1,
        invalidateOnRefresh: true,
        onLeaveBack: () => body.classList.remove("on-dark"),
      },
      onUpdate: () => {
        updateHud();
        body.classList.toggle("on-dark", S.plan > 0.5);
      },
    });

    tl.to(".hero-title", { autoAlpha: 0, y: -60, duration: 0.8, ease: "power2.in" }, 0)
      .to(".scroll-hint", { autoAlpha: 0, duration: 0.4 }, 0);

    let t = 0.5;
    const LIFT = 4.7;
    lifts.forEach((F, i) => {
      const pickHook = stackTop(i) + F.h + SLING;
      const dropB = dropBottom(i);
      const dropHook = dropB + F.h + SLING;
      const carry = dropB + CLEAR + F.h + SLING;
      const card = cards[i];
      const prev = cards[i - 1];

      // Panel: previous card out, this one in (image first, then the copy below it)
      if (prev) {
        tl.to(prev, { autoAlpha: 0, y: -24, duration: 0.35, ease: "power2.in" }, t);
        tl.set(prev, { className: "floor-card" }, t);
      }
      if (card) {
        const shot = card.querySelector(".fc-shot");
        const copy = card.querySelectorAll(".fc-copy > *");
        tl.set(card, { className: "floor-card is-current" }, t + 0.3);
        tl.fromTo(card, { autoAlpha: 0, y: 0 }, { autoAlpha: 1, duration: 0.25, ease: "none" }, t + 0.3);
        tl.fromTo(shot, { clipPath: "inset(0% 0% 100% 0% round 12px)", y: 30 }, { clipPath: "inset(0% 0% 0% 0% round 12px)", y: 0, duration: 0.8, ease: "power3.out" }, t + 0.3);
        tl.fromTo(copy, { autoAlpha: 0, y: 26 }, { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08, ease: "power3.out" }, t + 0.6);
      }

      // Crane: fetch, lift, swing over, set down
      tl.to(S, { slew: SLEW_P, duration: 0.9 }, t);
      tl.to(S, { hook: pickHook, duration: 0.8 }, t + 0.9);
      tl.set(S, { active: i, attach: 1 }, t + 1.7);
      tl.to(S, { hook: carry, duration: 0.9 }, t + 1.75);
      tl.to(S, { slew: SLEW_B, duration: 1.1 }, t + 2.65);
      tl.to(S, { hook: dropHook, duration: 0.9, ease: "power2.out" }, t + 3.75);
      tl.set(S, { attach: 0, level: i + 1, shown: i + 1 }, t + 4.65);
      tl.to(S, { hook: dropHook + 6, duration: 0.4 }, t + 4.67);
      t += LIFT + 0.3;
    });
    tl.to(S, { orbit: 0.08, duration: t, ease: "none" }, 0);

    // Topped out: rise to the site plan
    tl.to(S, { slew: SLEW_B - 0.6, hook: dropBottom(N) + 16, duration: 1 }, t);
    tl.to(S, { top: 1, duration: 2.6 }, t + 0.2);
    tl.to(S, { plan: 1, duration: 1 }, t + 1.6);
    tl.to(".hud", { autoAlpha: 0, duration: 0.5 }, t + 1.2);
    tl.to(".hero-end", { autoAlpha: 1, duration: 0.8 }, t + 2.4);
    tl.from(".hero-end .display", { y: 60, duration: 1, ease: "power3.out" }, t + 2.4);
    tl.to({}, { duration: 0.8 });
  };

  const planEl = document.getElementById("plan");
  const heroVideo = document.getElementById("heroVideo");
  gsap.ticker.add(() => {
    planEl.style.opacity = (S.plan * 0.8).toFixed(3);
    heroVideo.style.opacity = (1 - S.top).toFixed(3);
  });

  const buildRest = () => {
    gsap.utils.toArray("main > section:not(.hero)").forEach((sec) =>
      ScrollTrigger.create({
        trigger: sec,
        start: "top 40px",
        end: "bottom 40px",
        onToggle: (self) => self.isActive && body.classList.toggle("on-dark", sec.dataset.theme === "dark"),
      })
    );
    if (reduce) return;
    gsap.utils.toArray(".sites-list .floor-card").forEach((el) =>
      gsap.from(el, { y: 60, autoAlpha: 0, duration: 1, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 88%" } })
    );
    gsap.from(".threads-head > *", { y: 50, autoAlpha: 0, duration: 1, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: ".threads", start: "top 75%" } });
    gsap.from(".thread", { y: 50, autoAlpha: 0, duration: 0.9, stagger: 0.08, ease: "power3.out", scrollTrigger: { trigger: ".threads-grid", start: "top 80%" } });
    gsap.from(".closing > :not(.foot):not(.credits)", { y: 70, autoAlpha: 0, duration: 1.1, stagger: 0.1, ease: "power3.out", scrollTrigger: { trigger: ".closing", start: "top 60%" } });
  };

  // Render only while the hero is on screen
  let heroVisible = true;
  new IntersectionObserver(([en]) => (heroVisible = en.isIntersecting)).observe(hero);
  gsap.ticker.add(() => { if (has3D && heroVisible) render3D(); });

  /* ---------------------------------------------------------------
     7. Start
  --------------------------------------------------------------- */
  const sceneReady = build3D().catch((err) => {
    console.error("3D scene failed", err);
    canvas.style.display = "none";
    hero.style.background = "var(--cream)";
  });
  const timeout = new Promise((r) => setTimeout(r, 25000));

  Promise.race([Promise.all([domReady, sceneReady]), timeout]).then(() => {
    setProg(1);
    buildHero();
    buildRest();
    updateHud();
    ScrollTrigger.refresh();

    gsap.timeline({ delay: 0.6 })
      .to(".loader > *", { y: -20, autoAlpha: 0, duration: 0.4, stagger: 0.05, ease: "power2.in" })
      .to("#loader", { yPercent: -100, duration: 1.1, ease: "power4.inOut" }, "-=0.1")
      .add(() => {
        body.classList.remove("is-loading");
        document.getElementById("loader").remove();
        if (lenis) lenis.start();
      })
      .from(".hero-title > *", { y: 70, autoAlpha: 0, duration: 1.2, stagger: 0.1, ease: "power3.out" }, "-=0.6")
      .from(".topbar, .hud, .scroll-hint", { autoAlpha: 0, duration: 0.8 }, "<0.2")
      .to(intro, { k: 0, duration: reduce ? 0 : 2.8, ease: "power3.out" }, "<-0.4");
  });
}
