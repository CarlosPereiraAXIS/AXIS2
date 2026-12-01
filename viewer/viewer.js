// AXIS · Visualizador 3D privado
// Carrega viewer/models/<id>/config.json e o STL indicado nele.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const $ = (id) => document.getElementById(id);
const ID_RE = /^[a-z0-9]{10,40}$/;

const COLORS = {
  part: 0xb4b9c2,
  cap: 0x2f6fd8,
  edge: 0x1a1d26,
  measure: 0x5cc0ff,
};

// ---------------------------------------------------------------- arranque
const params = new URLSearchParams(location.search);
const id = (params.get('id') || '').trim().toLowerCase();

if (!ID_RE.test(id)) {
  showError();
} else {
  start(id).catch((err) => {
    console.warn('[AXIS viewer]', err);
    showError();
  });
}

function showError() {
  $('loading').hidden = true;
  $('error').hidden = false;
  document.title = 'AXIS · Link inválido';
}

async function start(id) {
  const base = `models/${id}/`;
  const res = await fetch(base + 'config.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('config ' + res.status);
  const cfg = await res.json();

  if (cfg.expira) {
    const end = new Date(cfg.expira + 'T23:59:59');
    if (!isNaN(end) && Date.now() > end.getTime()) throw new Error('expirado');
  }

  fillHeader(cfg);

  const file = String(cfg.ficheiro || 'peca.stl');
  if (!/^[\w.-]+\.stl$/i.test(file)) throw new Error('ficheiro inválido');

  const geometry = await loadSTL(base + file, Number(cfg.tamanho) || 0);
  const unit = String(cfg.unidades || 'mm').toLowerCase();
  if (unit === 'in' || unit === 'pol') geometry.scale(25.4, 25.4, 25.4);
  if (unit === 'm') geometry.scale(1000, 1000, 1000);
  if (unit === 'cm') geometry.scale(10, 10, 10);

  initViewer(geometry);
}

function fillHeader(cfg) {
  const name = cfg.peca || 'Peça';
  const who = [cfg.cliente, cfg.projeto].filter(Boolean).join(' · ');
  $('part-name').textContent = name;
  $('part-client').textContent = who;
  $('part-date').textContent = formatDate(cfg.data);
  $('part-sep').hidden = !(who && cfg.data);
  $('part-info').hidden = false;
  document.title = `${name} · AXIS`;
  if (cfg.notas) {
    $('notes').textContent = cfg.notas;
    $('notes-block').hidden = false;
  }
}

function formatDate(s) {
  if (!s) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
}

function loadSTL(url, sizeHint) {
  const pct = $('loading-pct');
  const bar = $('loading-bar');
  const txt = $('loading-txt');
  return new Promise((resolve, reject) => {
    new STLLoader().load(
      url,
      (geo) => {
        pct.textContent = '100%';
        bar.style.width = '100%';
        txt.textContent = 'A preparar a vista…';
        // deixa o ecrã atualizar antes do trabalho pesado
        setTimeout(() => resolve(geo), 30);
      },
      (e) => {
        const total = e.lengthComputable && e.total ? e.total : sizeHint;
        if (total) {
          const p = Math.min(99, Math.floor((e.loaded / total) * 100));
          pct.textContent = p + '%';
          bar.style.width = p + '%';
        } else {
          pct.textContent = (e.loaded / 1048576).toFixed(1) + ' MB';
        }
      },
      reject
    );
  });
}

// ---------------------------------------------------------------- cena
function initViewer(rawGeometry) {
  const wrap = $('canvas-wrap');

  // Geometria centrada na origem; normais suaves só onde a superfície é curva
  rawGeometry.computeBoundingBox();
  const center = rawGeometry.boundingBox.getCenter(new THREE.Vector3());
  rawGeometry.translate(-center.x, -center.y, -center.z);
  const triCount = rawGeometry.attributes.position.count / 3;
  let geometry = rawGeometry;
  if (triCount < 1_500_000) {
    try { geometry = toCreasedNormals(rawGeometry, THREE.MathUtils.degToRad(30)); }
    catch { rawGeometry.computeVertexNormals(); }
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const box = geometry.boundingBox.clone();
  const size = box.getSize(new THREE.Vector3());
  const radius = geometry.boundingSphere.radius;

  // Renderer
  const renderer = new THREE.WebGLRenderer({ antialias: true, stencil: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x0a0a0f, 1);
  renderer.localClippingEnabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  wrap.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  wrap.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.85;

  const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x1a1c26, 0.6);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(1, 1.6, 1.2).multiplyScalar(radius * 3);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9cc8ff, 0.7);
  rim.position.set(-1.4, 0.6, -1).multiplyScalar(radius * 3);
  scene.add(rim);

  const camera = new THREE.PerspectiveCamera(35, 1, radius / 200, radius * 200);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.09;
  controls.screenSpacePanning = true;
  controls.minDistance = radius * 0.15;
  controls.maxDistance = radius * 25;
  controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

  // Plano de corte partilhado por todos os materiais
  const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  const clipping = [];

  // Peça
  const material = new THREE.MeshStandardMaterial({
    color: COLORS.part, metalness: 0.62, roughness: 0.34,
    clippingPlanes: clipping, clipShadows: true, side: THREE.FrontSide,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 6;
  scene.add(mesh);

  // ---- Tampa da secção (técnica de stencil do exemplo oficial do three.js)
  const capGroup = new THREE.Group();
  capGroup.visible = false;
  scene.add(capGroup);
  const stencilBase = {
    depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true,
    stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: [clipPlane],
  };
  const back = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    ...stencilBase, side: THREE.BackSide,
    stencilFail: THREE.IncrementWrapStencilOp, stencilZFail: THREE.IncrementWrapStencilOp, stencilZPass: THREE.IncrementWrapStencilOp,
  }));
  back.renderOrder = 1;
  const front = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    ...stencilBase, side: THREE.FrontSide,
    stencilFail: THREE.DecrementWrapStencilOp, stencilZFail: THREE.DecrementWrapStencilOp, stencilZPass: THREE.DecrementWrapStencilOp,
  }));
  front.renderOrder = 1;
  const capMat = new THREE.MeshStandardMaterial({
    color: COLORS.cap, metalness: 0.2, roughness: 0.55, side: THREE.DoubleSide,
    stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc,
    stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(radius * 4, radius * 4), capMat);
  cap.renderOrder = 1.1;
  cap.onAfterRender = (r) => r.clearStencil();
  capGroup.add(back, front, cap);

  // Interior visto pelo corte noutra cor, caso o stencil falhe em algum telemóvel
  const inner = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: COLORS.cap, side: THREE.BackSide, clippingPlanes: clipping,
  }));
  inner.renderOrder = 5;
  inner.visible = false;
  scene.add(inner);

  // Arestas (calculadas só quando se ligam)
  let edges = null;
  function setEdges(on) {
    if (on && !edges) {
      edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 25),
        new THREE.LineBasicMaterial({ color: COLORS.edge, clippingPlanes: clipping, transparent: true, opacity: 0.9 })
      );
      edges.renderOrder = 7;
      scene.add(edges);
    }
    if (edges) edges.visible = on;
  }

  // Caixa envolvente
  const boxHelper = new THREE.Box3Helper(box, new THREE.Color(COLORS.measure));
  boxHelper.material.transparent = true;
  boxHelper.material.opacity = 0.55;
  boxHelper.visible = false;
  scene.add(boxHelper);

  // Grelha no chão
  const gridSize = niceStep(Math.max(size.x, size.z) * 3);
  const grid = new THREE.GridHelper(gridSize, 20, 0x2b4a7a, 0x1b2233);
  grid.material.transparent = true;
  grid.material.opacity = 0.7;
  grid.position.y = box.min.y - size.y * 0.002;
  scene.add(grid);

  // ---- Dimensões
  $('dim-x').textContent = fmt(size.x);
  $('dim-y').textContent = fmt(size.y);
  $('dim-z').textContent = fmt(size.z);
  $('dims-unit').textContent = `mm · ${fmt(size.x)} × ${fmt(size.y)} × ${fmt(size.z)}`;

  // ---- Câmara e vistas
  const target = new THREE.Vector3();
  const VIEWS = {
    front: new THREE.Vector3(0, 0, 1),
    top: new THREE.Vector3(0, 1, 0.0001),
    side: new THREE.Vector3(1, 0, 0),
    iso: new THREE.Vector3(1, 0.8, 1.15).normalize(),
  };
  let anim = null;

  function fitDistance() {
    const vFov = THREE.MathUtils.degToRad(camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
    const fov = Math.min(vFov, hFov);
    return (radius / Math.sin(fov / 2)) * 1.08;
  }

  function goTo(name, instant = false) {
    const dir = VIEWS[name === 'reset' ? 'iso' : name];
    const toPos = dir.clone().multiplyScalar(fitDistance()).add(target.clone().set(0, 0, 0));
    const toTarget = new THREE.Vector3(0, 0, 0);
    document.querySelectorAll('.views button[data-view]').forEach((b) =>
      b.classList.toggle('active', b.dataset.view === (name === 'reset' ? 'iso' : name)));
    if (instant) {
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      camera.up.set(0, 1, 0);
      controls.update();
      return;
    }
    anim = {
      t0: performance.now(), dur: 450,
      fromPos: camera.position.clone(), toPos,
      fromTarget: controls.target.clone(), toTarget,
    };
  }

  function stepAnim(now) {
    if (!anim) return;
    let t = Math.min(1, (now - anim.t0) / anim.dur);
    t = 1 - Math.pow(1 - t, 3);
    // interpolação esférica em torno do alvo para não atravessar a peça
    const a = anim.fromPos.clone().sub(anim.fromTarget);
    const b = anim.toPos.clone().sub(anim.toTarget);
    const la = a.length(), lb = b.length();
    const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), a.normalize());
    const qb = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), b.normalize());
    const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(qa.slerp(qb, t));
    controls.target.lerpVectors(anim.fromTarget, anim.toTarget, t);
    camera.position.copy(controls.target).add(dir.multiplyScalar(la + (lb - la) * t));
    if (t >= 1) anim = null;
  }

  controls.addEventListener('start', () => {
    anim = null;
    document.querySelectorAll('.views button.active').forEach((b) => b.classList.remove('active'));
  });

  $('views').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-view]');
    if (b) goTo(b.dataset.view);
  });

  // ---- Medição
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const measureGroup = new THREE.Group();
  scene.add(measureGroup);
  const markerGeo = new THREE.SphereGeometry(radius * 0.012, 16, 12);
  const markerMat = new THREE.MeshBasicMaterial({ color: COLORS.measure, depthTest: false });
  const lineMat = new THREE.LineBasicMaterial({ color: COLORS.measure, depthTest: false });
  const hover = new THREE.Mesh(markerGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.8 }));
  hover.renderOrder = 20;
  hover.visible = false;
  scene.add(hover);

  let measuring = false;
  let pending = null; // primeiro ponto à espera do segundo
  const measures = [];

  function pick(ev) {
    const r = renderer.domElement.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(mesh, false);
    for (const h of hits) {
      if (clipping.length && clipPlane.distanceToPoint(h.point) < 0) continue; // parte cortada
      return h.point.clone();
    }
    // com corte ativo, um clique na tampa também conta
    if (clipping.length) {
      const p = raycaster.ray.intersectPlane(clipPlane, new THREE.Vector3());
      if (p && pointInsideSection(p)) return p;
    }
    return null;
  }

  // ponto no plano de corte está dentro da peça? (paridade de interseções)
  function pointInsideSection(p) {
    const rc = new THREE.Raycaster(p.clone(), new THREE.Vector3(0.577, 0.577, 0.577));
    const n = rc.intersectObject(mesh, false).length;
    return n % 2 === 1;
  }

  function addMarker(p) {
    const m = new THREE.Mesh(markerGeo, markerMat);
    m.position.copy(p);
    m.renderOrder = 20;
    measureGroup.add(m);
    return m;
  }

  function addMeasure(a, b) {
    const d = a.distanceTo(b);
    const g = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(g, lineMat);
    line.renderOrder = 20;
    measureGroup.add(line);
    const div = document.createElement('div');
    div.className = 'm-label';
    div.textContent = `${fmt(d, 2)} mm`;
    const label = new CSS2DObject(div);
    label.position.lerpVectors(a, b, 0.5);
    measureGroup.add(label);
    measures.push({ a, b, d });
    const li = document.createElement('li');
    const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y), dz = Math.abs(b.z - a.z);
    li.innerHTML = `<strong>${fmt(d, 2)} mm</strong><em>ΔX ${fmt(dx)} · ΔY ${fmt(dy)} · ΔZ ${fmt(dz)}</em>`;
    $('measures').appendChild(li);
    $('btn-clear').disabled = false;
  }

  function clearMeasures() {
    for (const o of [...measureGroup.children]) {
      if (o.isCSS2DObject) o.element.remove();
      if (o.isLine) o.geometry.dispose();
      measureGroup.remove(o);
    }
    measures.length = 0;
    pending = null;
    $('measures').innerHTML = '';
    $('btn-clear').disabled = true;
  }

  function setMeasuring(on) {
    measuring = on;
    $('btn-measure').setAttribute('aria-pressed', String(on));
    $('measure-hint').hidden = !on;
    wrap.classList.toggle('measuring', on);
    if (!on) {
      hover.visible = false;
      if (pending) { measureGroup.remove(pending.marker); pending = null; }
    }
  }

  $('btn-measure').addEventListener('click', () => setMeasuring(!measuring));
  $('btn-clear').addEventListener('click', clearMeasures);

  // distinguir um toque/clique de um arrastar (rodar)
  let down = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, multi: !e.isPrimary };
  });
  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!measuring || !down || down.multi || e.pointerId !== down.id) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const dt = performance.now() - down.t;
    down = null;
    if (moved > 6 || dt > 500) return;
    const p = pick(e);
    if (!p) return;
    if (!pending) {
      pending = { point: p, marker: addMarker(p) };
      $('measure-hint').textContent = 'Agora escolhe o segundo ponto';
    } else {
      addMarker(p);
      addMeasure(pending.point, p);
      pending = null;
      $('measure-hint').textContent = 'Toca em dois pontos da peça para medir';
    }
  });
  renderer.domElement.addEventListener('pointermove', (e) => {
    if (!measuring || e.pointerType !== 'mouse') return;
    const p = pick(e);
    hover.visible = !!p;
    if (p) hover.position.copy(p);
  });
  renderer.domElement.addEventListener('pointerleave', () => { hover.visible = false; });

  // ---- Plano de corte
  const cut = { axis: 'off', t: 0.5, flip: false };
  const slider = $('cut-slider');

  function updateCut() {
    if (cut.axis === 'off') {
      clipping.length = 0;
      capGroup.visible = false;
      inner.visible = false;
      $('cut-controls').hidden = true;
      return;
    }
    const k = cut.axis;
    const min = box.min[k], max = box.max[k];
    // pequena margem para que 0% e 100% mostrem a peça inteira / vazia
    const pos = min + (max - min) * cut.t;
    const n = new THREE.Vector3();
    n[k] = cut.flip ? 1 : -1;
    clipPlane.normal.copy(n);
    clipPlane.constant = cut.flip ? -pos : pos;
    if (!clipping.length) clipping.push(clipPlane);
    capGroup.visible = true;
    inner.visible = true;
    // posicionar a tampa no plano
    const c = clipPlane.coplanarPoint(new THREE.Vector3());
    cap.position.copy(c);
    cap.lookAt(c.clone().sub(clipPlane.normal));
    $('cut-controls').hidden = false;
    $('cut-pos').textContent = `${k.toUpperCase()} = ${fmt(pos - min)} / ${fmt(max - min)} mm`;
  }

  document.querySelectorAll('[data-cut]').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('[data-cut]').forEach((x) => x.classList.toggle('active', x === b));
    cut.axis = b.dataset.cut;
    // materiais precisam de recompilar quando o nº de planos muda
    [material, inner.material, ...(edges ? [edges.material] : [])].forEach((m) => (m.needsUpdate = true));
    updateCut();
  }));
  slider.addEventListener('input', () => { cut.t = slider.value / 1000; updateCut(); });
  $('cut-flip').addEventListener('click', () => { cut.flip = !cut.flip; updateCut(); });

  // ---- Opções de visualização
  $('opt-edges').addEventListener('change', (e) => setEdges(e.target.checked));
  $('opt-box').addEventListener('change', (e) => { boxHelper.visible = e.target.checked; });
  $('opt-grid').addEventListener('change', (e) => { grid.visible = e.target.checked; });

  // ---- Painel (telemóvel: recolhível)
  const panel = $('panel');
  const toggle = $('panel-toggle');
  if (window.matchMedia('(max-width: 760px)').matches) {
    panel.classList.add('collapsed');
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', () => {
    const c = panel.classList.toggle('collapsed');
    toggle.setAttribute('aria-expanded', String(!c));
  });

  // ---- Tamanho e ciclo de desenho
  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(wrap);
  resize();
  goTo('iso', true);

  renderer.setAnimationLoop((now) => {
    stepAnim(now);
    controls.update();
    // marcadores com tamanho constante no ecrã
    const s = camera.position.distanceTo(controls.target) / (radius * 2.6);
    for (const o of measureGroup.children) if (o.isMesh) o.scale.setScalar(s);
    hover.scale.setScalar(s);
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });

  // mostrar a interface
  $('views').hidden = false;
  $('panel').hidden = false;
  const loading = $('loading');
  loading.classList.add('fade');
  setTimeout(() => (loading.hidden = true), 400);

  // apoio para testes automáticos (sem dados do cliente)
  window.__axisViewer = { THREE, camera, controls, mesh, renderer, scene, size, measures, setCutAxis: (a) => document.querySelector(`[data-cut="${a}"]`).click() };
}

// ---------------------------------------------------------------- utilitários
function fmt(v, d = 1) {
  return Number(v).toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d });
}

function niceStep(v) {
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}
