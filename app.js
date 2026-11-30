import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// ========== CONFIG ==========
const COMPONENTS = [
    { id: 'motherboard', name: 'MOTHERBOARD', icon: '🟢', modelPath: './models/motherboaard/scene.gltf', autoPlace: true },
    { id: 'processor',   name: 'PROCESSOR',   icon: '⚙️', modelPath: './models/processor/scene.gltf' },
    { id: 'ram',         name: 'RAM',          icon: '📊', modelPath: './models/ram/scene.gltf' },
    { id: 'ssd',         name: 'SSD',          icon: '💾', modelPath: './models/ssd/scene.gltf' },
    { id: 'cabinet',     name: 'CABINET',      icon: '🖥️', modelPath: './models/cabinet/scene.gltf', autoPlace: true },
    { id: 'gpu',         name: 'GRAPHICS CARD',icon: '🎮', modelPath: './models/gpu/scene.gltf' },
    { id: 'psu',         name: 'PSU',          icon: '🔌', modelPath: './models/psu/scene.gltf' },
];

// Motherboard scaled larger so GPU fits properly within it
const DESIRED_SIZE = {
    motherboard: 7.5, processor: 0.8, ram: 2.5,
    ssd: 1.2, cabinet: 8.0, gpu: 4.5, psu: 3.5,
};

// Slot positions scaled to match larger motherboard (7.5)
const MB_SLOTS = {
    processor: { pos: new THREE.Vector3(-0.45, 0.0, -1.4), label: 'CPU SOCKET' },
    ram:       { pos: new THREE.Vector3(0.75, 0.0, -1.5),  label: 'RAM SLOT' },
    ssd:       { pos: new THREE.Vector3(-0.9, 0.0, 1.5),   label: 'M.2 SLOT' },
};

const CABINET_SLOTS = {
    gpu: new THREE.Vector3(-0.8, -0.3, 0.6),
    psu: new THREE.Vector3(-2.2, -3.0, 0.5),
};

const PLACE_ROTATIONS = {
    ram: new THREE.Euler(0, Math.PI / 2, 0),
    processor: new THREE.Euler(0, Math.PI, 0),
};
const CABINET_ROTATIONS = {
    gpu: new THREE.Euler(-Math.PI / 2, Math.PI, Math.PI),
    psu: new THREE.Euler(0, 0, 0),
};
const FLOAT_HEIGHT = 3.0;
const SNAP_DIST = 0.5;
const VSNAP_DIST = 0.15;

// ========== STATE ==========
const S = {
    step: 0, placed: [], rawModels: {}, wrapped: {},
    loadedCount: 0, totalModels: COMPONENTS.length + 1,
    startTime: null, assemblyGroup: null,
    gamePhase: 'mb-assembly', placedMeshes: {},
    // Drag
    dragPhase: 'idle', dragObj: null, dragging: false,
    slotWorld: null, snapped: false, compId: null,
    hlMeshes: [], arrowMesh: null, glowRing: null, labelSprite: null,
    // Cabinet interior helpers
    cabinetWireframe: null, componentLabels: [],
    interiorLights: [],
};

let scene, camera, renderer, controls, clock;
const mouse = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const gltfLoader = new GLTFLoader();

// ========== THREE.JS SETUP ==========
function initThreeJS() {
    const canvas = document.getElementById('three-canvas');
    const ct = document.getElementById('main-panel');
    scene = new THREE.Scene();

    // Original dark background
    scene.background = new THREE.Color(0x080810);

    const grid = new THREE.GridHelper(30, 60, 0x1a1a3e, 0x0d0d1a);
    grid.material.transparent = true;
    grid.material.opacity = 0.3;
    grid.position.y = -6.0; scene.add(grid);

    camera = new THREE.PerspectiveCamera(50, ct.clientWidth / ct.clientHeight, 0.01, 500);
    camera.position.set(0, 8, 0.01);

    renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(ct.clientWidth, ct.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.6;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    scene.add(new THREE.AmbientLight(0x8899bb, 2.5));
    const sun = new THREE.DirectionalLight(0xffffff, 4.0);
    sun.position.set(10, 20, 12); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); scene.add(sun);
    const fill = new THREE.DirectionalLight(0x8899ff, 1.8);
    fill.position.set(-8, 8, -8); scene.add(fill);
    const back = new THREE.DirectionalLight(0xff9955, 1.2);
    back.position.set(0, 5, -12); scene.add(back);
    const pl1 = new THREE.PointLight(0x00e5ff, 3.5, 35);
    pl1.position.set(6, 6, 6); scene.add(pl1);
    const pl2 = new THREE.PointLight(0xb388ff, 3.0, 35);
    pl2.position.set(-6, 6, -6); scene.add(pl2);
    // Front fill light for cabinet interior visibility
    const frontFill = new THREE.DirectionalLight(0xccddff, 2.0);
    frontFill.position.set(5, 3, 15); scene.add(frontFill);
    const topFill = new THREE.PointLight(0xffffff, 2.5, 25);
    topFill.position.set(0, 5, 0); scene.add(topFill);
    // Additional rim lights for depth
    const rimLeft = new THREE.PointLight(0x00e5ff, 2.0, 20);
    rimLeft.position.set(-8, 2, 4); scene.add(rimLeft);
    const rimRight = new THREE.PointLight(0xb388ff, 2.0, 20);
    rimRight.position.set(8, 2, 4); scene.add(rimRight);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true; controls.dampingFactor = 0.08;
    controls.minDistance = 4; controls.maxDistance = 30;
    controls.maxPolarAngle = Math.PI / 2 + 0.1;
    controls.target.set(0, 0, 0);

    S.assemblyGroup = new THREE.Group();
    scene.add(S.assemblyGroup);
    clock = new THREE.Clock();

    window.addEventListener('resize', () => {
        camera.aspect = ct.clientWidth / ct.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(ct.clientWidth, ct.clientHeight);
    });

    renderer.domElement.addEventListener('mousedown', onMouseDown);
    renderer.domElement.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('mouseup', onMouseUp);

    // Touch support for mobile devices
    renderer.domElement.addEventListener('touchstart', onTouchStart, { passive: false });
    renderer.domElement.addEventListener('touchmove', onTouchMove, { passive: false });
    renderer.domElement.addEventListener('touchend', onTouchEnd, { passive: false });
}

// ========== MODEL LOADING ==========
function loadModel(comp) {
    return new Promise(resolve => {
        gltfLoader.load(comp.modelPath, gltf => {
            gltf.scene.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
            S.rawModels[comp.id] = gltf.scene;
            S.loadedCount++; updateLoadingProgress(); resolve(gltf.scene);
        }, undefined, err => {
            console.error(`Failed: ${comp.id}`, err);
            S.loadedCount++; updateLoadingProgress(); resolve(null);
        });
    });
}
function loadReferenceModel() {
    return new Promise(resolve => {
        gltfLoader.load('./models/motherboard_with_components/scene.gltf', gltf => {
            S.rawModels['reference'] = gltf.scene;
            S.loadedCount++; updateLoadingProgress(); resolve(gltf.scene);
        }, undefined, () => { S.loadedCount++; updateLoadingProgress(); resolve(null); });
    });
}
function updateLoadingProgress() {
    const pct = Math.round((S.loadedCount / S.totalModels) * 100);
    const bar = document.getElementById('load-progress');
    const txt = document.getElementById('load-percent');
    if (bar) bar.style.width = pct + '%';
    if (txt) txt.textContent = pct + '%';
}

// ========== NORMALIZE ==========
function wrapAndNormalize() {
    for (const comp of COMPONENTS) {
        const raw = S.rawModels[comp.id]; if (!raw) continue;
        const ds = DESIRED_SIZE[comp.id] || 3.0;
        const box = new THREE.Box3().setFromObject(raw);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        if (maxDim <= 0) continue;
        const scale = ds / maxDim;
        const wrapper = new THREE.Group();
        wrapper.name = comp.id + '-wrapper';
        const clone = raw.clone();
        clone.position.set(-center.x, -center.y, -center.z);
        wrapper.add(clone);
        wrapper.scale.setScalar(scale);
        S.wrapped[comp.id] = wrapper;
        console.log(`${comp.id}: scale=${scale.toFixed(4)}, target=${ds}`);
    }
}

// ========== CAMERA ==========
function animateCamera(fromP, toP, fromT, toT, dur, done) {
    const t0 = performance.now();
    const sP = fromP.clone(), sT = fromT.clone();
    function step(now) {
        const p = Math.min((now - t0) / dur, 1);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        camera.position.lerpVectors(sP, toP, e);
        controls.target.lerpVectors(sT, toT, e);
        controls.update();
        if (p < 1) requestAnimationFrame(step);
        else if (done) done();
    }
    requestAnimationFrame(step);
}
function setTopDownView(animated, done) {
    const pos = new THREE.Vector3(0, 8, 0.01);
    const tgt = new THREE.Vector3(0, 0, 0);
    if (animated) animateCamera(camera.position.clone(), pos, controls.target.clone(), tgt, 1200, done);
    else { camera.position.copy(pos); controls.target.copy(tgt); controls.update(); if (done) done(); }
}
function setSideView(focusPos, done) {
    // Position camera farther back so both motherboard and floating component above are fully visible
    const pos = new THREE.Vector3(focusPos.x + 5.0, focusPos.y + 2.5, focusPos.z + 9);
    const tgt = focusPos.clone();
    tgt.y += 0.8; // look slightly above center to frame both board and component
    animateCamera(camera.position.clone(), pos, controls.target.clone(), tgt, 1200, done);
}
function setCabinetView(done) {
    const pos = new THREE.Vector3(10, 6, 10);
    const tgt = new THREE.Vector3(0, -0.5, 0);
    animateCamera(camera.position.clone(), pos, controls.target.clone(), tgt, 1600, done);
}

// ========== SLOT HIGHLIGHTS ==========
function createSlotHighlight(worldPos, label) {
    removeSlotHighlight();
    const rGeo = new THREE.RingGeometry(0.2, 0.35, 32);
    const rMat = new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(rGeo, rMat);
    ring.position.copy(worldPos); ring.position.y += 0.06;
    ring.rotation.x = -Math.PI / 2; scene.add(ring);
    const dGeo = new THREE.CircleGeometry(0.15, 32);
    const dMat = new THREE.MeshBasicMaterial({ color: 0x00ff88, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const dot = new THREE.Mesh(dGeo, dMat);
    dot.position.copy(worldPos); dot.position.y += 0.07;
    dot.rotation.x = -Math.PI / 2; scene.add(dot);
    const c = document.createElement('canvas');
    c.width = 512; c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#00e5ff'; ctx.font = 'bold 36px Orbitron, Arial, sans-serif';
    ctx.textAlign = 'center'; ctx.shadowColor = '#00e5ff'; ctx.shadowBlur = 12;
    ctx.fillText(label || 'SLOT', 256, 60);
    const tex = new THREE.CanvasTexture(c);
    const sMat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.9 });
    const spr = new THREE.Sprite(sMat);
    spr.position.copy(worldPos); spr.position.y += 1.2;
    spr.scale.set(2.5, 0.5, 1); scene.add(spr);
    S.hlMeshes = [ring, dot, spr];
}
function removeSlotHighlight() {
    S.hlMeshes.forEach(m => {
        scene.remove(m);
        if (m.geometry) m.geometry.dispose();
        if (m.material) { if (m.material.map) m.material.map.dispose(); m.material.dispose(); }
    });
    S.hlMeshes = [];
}
function setHighlightColor(hex) {
    if (S.hlMeshes[0]) S.hlMeshes[0].material.color.setHex(hex);
    if (S.hlMeshes[1]) S.hlMeshes[1].material.color.setHex(hex);
}

// ========== ARROW INDICATOR (for click-to-place) ==========
function createArrowIndicator(worldPos) {
    removeArrowIndicator();
    const arrowGeo = new THREE.ConeGeometry(0.25, 0.6, 16);
    const arrowMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 1.0, transparent: true, opacity: 0.95 });
    const arrow = new THREE.Mesh(arrowGeo, arrowMat);
    arrow.position.copy(worldPos); arrow.position.y += 2.0;
    arrow.rotation.x = Math.PI; arrow.name = 'arrow';
    scene.add(arrow); S.arrowMesh = arrow;
    arrow.userData.baseY = arrow.position.y;
    const ringGeo = new THREE.TorusGeometry(0.4, 0.05, 16, 48);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x00e5ff, emissive: 0x00e5ff, emissiveIntensity: 1.5, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.copy(worldPos); ring.position.y += 0.1;
    ring.rotation.x = -Math.PI / 2; scene.add(ring); S.glowRing = ring;
}
function removeArrowIndicator() {
    [S.arrowMesh, S.glowRing, S.labelSprite].forEach(o => {
        if (!o) return; scene.remove(o);
        o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material) { if (c.material.map) c.material.map.dispose(); c.material.dispose(); } });
    });
    S.arrowMesh = S.glowRing = S.labelSprite = null;
}

// ========== DRAG SYSTEM ==========
function updateMouse(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -((e.clientY - r.top) / r.height) * 2 + 1;
}

// ========== TOUCH EVENT HANDLERS (Mobile Support) ==========
function onTouchStart(e) {
    if (S.dragPhase !== 'horizontal' && S.dragPhase !== 'vertical') return;
    e.preventDefault();
    const touch = e.touches[0];
    updateMouse(touch);
    S.dragging = true;
    controls.enabled = false;
}

function onTouchMove(e) {
    if (!S.dragging || !S.dragObj) return;
    e.preventDefault();
    const touch = e.touches[0];
    updateMouse(touch);
    raycaster.setFromCamera(mouse, camera);

    if (S.dragPhase === 'horizontal') {
        if (S.snapped) return;
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOAT_HEIGHT);
        const pt = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, pt);
        if (pt) {
            S.dragObj.position.x = pt.x;
            S.dragObj.position.z = pt.z;
            const dx = pt.x - S.slotWorld.x, dz = pt.z - S.slotWorld.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < SNAP_DIST) {
                S.dragObj.position.x = S.slotWorld.x;
                S.dragObj.position.z = S.slotWorld.z;
                S.snapped = true;
                setHighlightColor(0x69f0ae);
                setDragText('✅ Locked! Lift finger to confirm');
            } else {
                S.snapped = false;
                setHighlightColor(0x00e5ff);
                setDragText('👆 Drag to align with the slot');
            }
        }
    } else if (S.dragPhase === 'vertical') {
        const n = camera.getWorldDirection(new THREE.Vector3()).clone();
        n.y = 0; n.normalize();
        if (n.length() < 0.01) n.set(0, 0, 1);
        const plane = new THREE.Plane();
        plane.setFromNormalAndCoplanarPoint(n, S.dragObj.position);
        const pt = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, pt);
        if (pt) {
            S.dragObj.position.x = S.slotWorld.x;
            S.dragObj.position.z = S.slotWorld.z;
            S.dragObj.position.y = Math.max(S.slotWorld.y, Math.min(FLOAT_HEIGHT + 1, pt.y));
            if (Math.abs(S.dragObj.position.y - S.slotWorld.y) < VSNAP_DIST) {
                S.dragObj.position.y = S.slotWorld.y;
                S.snapped = true;
                setDragText('✅ Seated! Lift finger to install');
            } else {
                S.snapped = false;
                setDragText('👆 Drag down to seat component');
            }
        }
    }
}

function onTouchEnd(e) {
    if (!S.dragging) return;
    e.preventDefault();
    S.dragging = false;
    controls.enabled = true;

    if (S.dragPhase === 'horizontal' && S.snapped) {
        S.dragPhase = 'transitioning';
        S.snapped = false;
        setDragText('🔄 Switching to side view...');
        const focusPos = S.slotWorld.clone();
        setSideView(focusPos, () => {
            S.dragPhase = 'vertical';
            setDragText('👆 Drag down to seat component');
        });
    } else if (S.dragPhase === 'vertical' && S.snapped) {
        finishDragPlacement();
    }
}

function onMouseDown(e) {
    if (S.dragPhase !== 'horizontal' && S.dragPhase !== 'vertical') return;
    updateMouse(e);
    S.dragging = true;
    controls.enabled = false;
    e.preventDefault();
}

function onMouseMove(e) {
    if (!S.dragging || !S.dragObj) return;
    updateMouse(e);
    raycaster.setFromCamera(mouse, camera);

    if (S.dragPhase === 'horizontal') {
        if (S.snapped) return;
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -FLOAT_HEIGHT);
        const pt = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, pt);
        if (pt) {
            S.dragObj.position.x = pt.x;
            S.dragObj.position.z = pt.z;
            const dx = pt.x - S.slotWorld.x, dz = pt.z - S.slotWorld.z;
            const dist = Math.sqrt(dx * dx + dz * dz);
            if (dist < SNAP_DIST) {
                S.dragObj.position.x = S.slotWorld.x;
                S.dragObj.position.z = S.slotWorld.z;
                S.snapped = true;
                setHighlightColor(0x69f0ae);
                setDragText('✅ Locked above slot! Release to confirm');
            } else {
                S.snapped = false;
                setHighlightColor(0x00e5ff);
                setDragText('↔ Drag to align with the highlighted slot');
            }
        }
    } else if (S.dragPhase === 'vertical') {
        const n = camera.getWorldDirection(new THREE.Vector3()).clone();
        n.y = 0; n.normalize();
        if (n.length() < 0.01) n.set(0, 0, 1);
        const plane = new THREE.Plane();
        plane.setFromNormalAndCoplanarPoint(n, S.dragObj.position);
        const pt = new THREE.Vector3();
        raycaster.ray.intersectPlane(plane, pt);
        if (pt) {
            // Keep X/Z locked to slot position during vertical drag
            S.dragObj.position.x = S.slotWorld.x;
            S.dragObj.position.z = S.slotWorld.z;
            S.dragObj.position.y = Math.max(S.slotWorld.y, Math.min(FLOAT_HEIGHT + 1, pt.y));
            if (Math.abs(S.dragObj.position.y - S.slotWorld.y) < VSNAP_DIST) {
                S.dragObj.position.y = S.slotWorld.y;
                S.snapped = true;
                setDragText('✅ Seated! Release to install');
            } else {
                S.snapped = false;
                setDragText('↕ Drag down to seat onto the motherboard');
            }
        }
    }
}

function onMouseUp() {
    if (!S.dragging) return;
    S.dragging = false;
    controls.enabled = true;

    if (S.dragPhase === 'horizontal' && S.snapped) {
        S.dragPhase = 'transitioning';
        S.snapped = false;
        setDragText('🔄 Switching to side view...');
        const focusPos = S.slotWorld.clone();
        setSideView(focusPos, () => {
            S.dragPhase = 'vertical';
            setDragText('↕ Drag down to seat onto the motherboard');
        });
    } else if (S.dragPhase === 'vertical' && S.snapped) {
        finishDragPlacement();
    }
}

// ========== PLACEMENT LOGIC ==========
function startDragPlacement(compId) {
    const wrapper = S.wrapped[compId];
    if (!wrapper) { showToast('⚠️ Model not loaded'); return; }
    const slot = MB_SLOTS[compId];
    if (!slot) return;

    S.compId = compId;
    S.slotWorld = slot.pos.clone();

    createSlotHighlight(S.slotWorld, slot.label);

    const obj = wrapper.clone();
    obj.name = compId + '-drag';
    if (PLACE_ROTATIONS[compId]) obj.rotation.copy(PLACE_ROTATIONS[compId]);
    // Spawn directly above the slot (no horizontal offset) for quick alignment
    obj.position.set(S.slotWorld.x + 1.5, FLOAT_HEIGHT, S.slotWorld.z);
    S.assemblyGroup.add(obj);
    S.dragObj = obj;
    S.dragPhase = 'horizontal';
    S.snapped = false;

    controls.enabled = false;
    showDragOverlay(true);
    setDragText('↔ Drag to align with the highlighted slot');
    updateUI();
    playSound(440, 0.1, 'sine');
}

function finishDragPlacement() {
    const compId = S.compId;
    S.dragPhase = 'idle';
    // Snap component exactly to slot position — zero gap, flush mount
    S.dragObj.position.set(S.slotWorld.x, S.slotWorld.y, S.slotWorld.z);
    // Boost visibility: ensure placed MB components render on top and glow
    S.dragObj.traverse(c => {
        if (c.isMesh && c.material) {
            c.material = c.material.clone();
            c.material.depthWrite = true;
            c.material.depthTest = true;
            c.renderOrder = 10;
            if (c.material.emissive) {
                c.material.emissive.setHex(0x111133);
                c.material.emissiveIntensity = 0.35;
            }
        }
    });
    S.placedMeshes[compId] = S.dragObj;
    S.dragObj = null;
    S.snapped = false;

    removeSlotHighlight();
    showDragOverlay(false);
    S.placed.push(compId);
    S.step++;

    playSound(880, 0.15, 'sine');
    setTimeout(() => playSound(1100, 0.15, 'sine'), 100);
    createParticleBurst(S.slotWorld);

    controls.enabled = true;

    if (S.step < COMPONENTS.length) {
        const next = COMPONENTS[S.step];
        if (next.autoPlace) {
            setTimeout(() => autoPlaceComponent(next.id), 600);
        } else {
            setTopDownView(true);
        }
    }
    checkCompletion();
    updateUI();
}

function autoPlaceComponent(compId) {
    const wrapper = S.wrapped[compId];
    if (!wrapper) return;
    const placed = wrapper.clone();
    placed.name = compId + '-placed';

    if (compId === 'motherboard') {
        const target = new THREE.Vector3(0, 0, 0);
        const start = target.clone(); start.y += 5;
        placed.position.copy(start);
        S.assemblyGroup.add(placed);
        S.placedMeshes[compId] = placed;
        animateDrop(placed, start, target, () => {
            S.placed.push(compId); S.step++;
            playSound(880, 0.15, 'sine');
            createParticleBurst(target);
            updateUI();
        });
    } else if (compId === 'cabinet') {
        S.gamePhase = 'cabinet-mount';
        setCabinetView(() => {
            const cabTarget = new THREE.Vector3(0, 0, 0);
            const cabStart = cabTarget.clone(); cabStart.y += 10;
            placed.position.copy(cabStart);
            // Make cabinet highly transparent for maximum interior component visibility
            placed.traverse(c => {
                if (c.isMesh && c.material) {
                    c.material = c.material.clone();
                    c.material.transparent = true;
                    c.material.opacity = 0.18; // Very transparent — components clearly visible
                    c.material.side = THREE.DoubleSide;
                    c.material.depthWrite = false;
                    c.material.polygonOffset = true;
                    c.material.polygonOffsetFactor = 1;
                    c.material.polygonOffsetUnits = 1;
                    c.renderOrder = -1; // Render cabinet behind everything
                }
            });
            scene.add(placed);
            S.placedMeshes[compId] = placed;

            // Add wireframe overlay for clearer cabinet structure
            addCabinetWireframe(placed);

            animateDrop(placed, cabStart, cabTarget, () => {
                S.placed.push(compId); S.step++;
                playSound(880, 0.15, 'sine');
                mountMotherboardInCabinet(() => {
                    S.gamePhase = 'cabinet-assembly';
                    updateUI();
                });
            });
        });
    }
}

// ========== CABINET WIREFRAME OVERLAY ==========
function addCabinetWireframe(cabinetMesh) {
    const wireGroup = new THREE.Group();
    wireGroup.name = 'cabinet-wireframe';
    cabinetMesh.traverse(c => {
        if (c.isMesh && c.geometry) {
            const edges = new THREE.EdgesGeometry(c.geometry, 15);
            const lineMat = new THREE.LineBasicMaterial({
                color: 0x00e5ff,
                transparent: true,
                opacity: 0.25,
                linewidth: 1,
            });
            const lineSegments = new THREE.LineSegments(edges, lineMat);
            // Copy world transform from the mesh
            lineSegments.position.copy(c.position);
            lineSegments.rotation.copy(c.rotation);
            lineSegments.scale.copy(c.scale);
            // Apply parent transforms
            c.updateWorldMatrix(true, false);
            lineSegments.applyMatrix4(c.matrixWorld);
            wireGroup.add(lineSegments);
        }
    });
    scene.add(wireGroup);
    S.cabinetWireframe = wireGroup;
}

// ========== 3D COMPONENT LABELS ==========
function createComponentLabel3D(text, position, color = 0x00e5ff) {
    // Ultra high-res canvas for maximum clarity — no blur
    const canvas = document.createElement('canvas');
    canvas.width = 2048; canvas.height = 512;
    const ctx = canvas.getContext('2d');

    // Background pill — solid dark for max contrast
    ctx.fillStyle = 'rgba(0, 4, 12, 0.95)';
    const radius = 60;
    const x = 60, y = 60, w = 1928, h = 392;
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fill();

    // Thin border — no glow
    const colorHex = '#' + new THREE.Color(color).getHexString();
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Single clean text pass — NO glow, NO shadow, NO highlight
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ffffff';
    ctx.font = '500 80px Orbitron, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 1024, 256);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.anisotropy = 16;
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, opacity: 1.0, depthTest: false });
    const sprite = new THREE.Sprite(spriteMat);
    sprite.position.copy(position);
    sprite.scale.set(3.5, 0.88, 1);
    sprite.renderOrder = 999;
    scene.add(sprite);
    S.componentLabels.push(sprite);
    return sprite;
}

function addCabinetComponentLabels() {
    // Clear previous labels
    S.componentLabels.forEach(l => {
        scene.remove(l);
        if (l.material) { if (l.material.map) l.material.map.dispose(); l.material.dispose(); }
    });
    S.componentLabels = [];

    // Add labels — well-separated positions to avoid overlap
    // GPU slot label — positioned close to the actual GPU slot
    const gpuSlot = CABINET_SLOTS.gpu.clone();
    gpuSlot.y += 1.0;
    gpuSlot.x += 0.5;
    createComponentLabel3D('GPU SLOT', gpuSlot, 0x00e5ff);

    // PSU bay label — positioned lower left
    const psuSlot = CABINET_SLOTS.psu.clone();
    psuSlot.y += 1.2;
    psuSlot.x -= 1.0;
    createComponentLabel3D('PSU BAY', psuSlot, 0xffab40);

    // Motherboard label — positioned high and centered
    const mbLabel = new THREE.Vector3(0.0, 2.8, 0.0);
    createComponentLabel3D('MOTHERBOARD', mbLabel, 0x69f0ae);
}

function removeCabinetComponentLabels() {
    S.componentLabels.forEach(l => {
        scene.remove(l);
        if (l.material) { if (l.material.map) l.material.map.dispose(); l.material.dispose(); }
    });
    S.componentLabels = [];
}

function mountMotherboardInCabinet(done) {
    const t0 = performance.now();
    const dur = 2000;
    const startRotX = S.assemblyGroup.rotation.x;
    const startRotY = S.assemblyGroup.rotation.y;
    const startRotZ = S.assemblyGroup.rotation.z;
    // Rotate 180° to the LEFT from front view (Y-axis rotation)
    // -Math.PI/2 on X tilts the board upright against the back wall
    // Math.PI on Y rotates it 180° to the left
    const endRotX = -Math.PI / 2;
    const endRotY = Math.PI;
    const endRotZ = Math.PI; // Flip front-to-back
    const startPos = S.assemblyGroup.position.clone();
    const endPos = new THREE.Vector3(0.2, -0.1, -0.8);

    function step(now) {
        const p = Math.min((now - t0) / dur, 1);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        S.assemblyGroup.rotation.x = startRotX + (endRotX - startRotX) * e;
        S.assemblyGroup.rotation.y = startRotY + (endRotY - startRotY) * e;
        S.assemblyGroup.rotation.z = startRotZ + (endRotZ - startRotZ) * e;
        S.assemblyGroup.position.lerpVectors(startPos, endPos, e);
        if (p < 1) requestAnimationFrame(step);
        else {
            playSound(660, 0.2, 'sine');
            createParticleBurst(endPos);
            addCabinetInteriorLights();
            addCabinetComponentLabels();
            if (done) done();
        }
    }
    requestAnimationFrame(step);
}

function addCabinetInteriorLights() {
    // Balanced interior lights — enough to see clearly without washing out
    const lights = [];

    // Main front key light
    const l1 = new THREE.PointLight(0xffffff, 8.0, 35);
    l1.position.set(0.5, 2.5, 8.0);
    scene.add(l1); lights.push(l1);

    // Front-bottom fill
    const l2 = new THREE.PointLight(0xddeeff, 5.0, 25);
    l2.position.set(0.5, -1.5, 8.0);
    scene.add(l2); lights.push(l2);

    // Left side fill
    const l3 = new THREE.PointLight(0xffeedd, 4.0, 22);
    l3.position.set(-4.0, 1.5, 3.0);
    scene.add(l3); lights.push(l3);

    // Right side fill
    const l4 = new THREE.PointLight(0xeeeeff, 4.0, 22);
    l4.position.set(4.0, 1.5, 3.0);
    scene.add(l4); lights.push(l4);

    // Bottom fill for PSU area
    const l5 = new THREE.PointLight(0xffddaa, 3.5, 18);
    l5.position.set(0, -3.0, 5.0);
    scene.add(l5); lights.push(l5);

    // Interior spot from directly in front
    const l6 = new THREE.SpotLight(0xffffff, 6.0, 25, Math.PI / 3, 0.5, 1.0);
    l6.position.set(0, 0, 12);
    l6.target.position.set(0, 0, 0);
    scene.add(l6); scene.add(l6.target); lights.push(l6);

    // Top-down interior light
    const l7 = new THREE.PointLight(0xccddff, 4.0, 20);
    l7.position.set(0, 5.0, 1.0);
    scene.add(l7); lights.push(l7);

    // Back-fill
    const l8 = new THREE.PointLight(0xffffff, 3.0, 20);
    l8.position.set(0, 0, -5.0);
    scene.add(l8); lights.push(l8);

    S.interiorLights = lights;

    // Moderate exposure boost for cabinet phase — avoid wash-out
    renderer.toneMappingExposure = 2.0;
}

// Click-to-place for GPU/PSU (post-cabinet) — these MERGE into the cabinet
function clickPlaceComponent(compId) {
    const wrapper = S.wrapped[compId];
    if (!wrapper) { showToast('⚠️ Model not loaded'); return; }
    const slotPos = CABINET_SLOTS[compId];
    if (!slotPos) return;

    const placed = wrapper.clone();
    placed.name = compId + '-placed';
    // Apply cabinet-specific rotations
    if (CABINET_ROTATIONS[compId]) placed.rotation.copy(CABINET_ROTATIONS[compId]);

    // Make the component fully opaque, high contrast, renders above the translucent cabinet
    placed.traverse(c => {
        if (c.isMesh && c.material) {
            c.material = c.material.clone();
            c.material.transparent = false;
            c.material.depthWrite = true;
            c.material.depthTest = true;
            c.renderOrder = 10; // Always render on top of cabinet
            // Strong emissive to make components pop
            if (c.material.emissive) {
                c.material.emissive.setHex(0x222244);
                c.material.emissiveIntensity = 0.5;
            }
        }
    });

    const start = slotPos.clone(); start.y += 5;
    placed.position.copy(start);
    scene.add(placed);
    S.placedMeshes[compId] = placed;

    removeArrowIndicator();

    // Remove the corresponding slot label when a component is placed
    removeSlotLabel(compId);

    animateDrop(placed, start, slotPos, () => {
        S.placed.push(compId); S.step++;
        document.getElementById('place-btn').classList.add('hidden');
        playSound(880, 0.15, 'sine');
        setTimeout(() => playSound(1100, 0.15, 'sine'), 100);
        createParticleBurst(slotPos);

        // Add a label ON the placed component
        const labelPos = slotPos.clone();
        labelPos.y += 1.2;
        const labelColor = compId === 'gpu' ? 0x00e5ff : 0xffab40;
        const labelText = compId === 'gpu' ? 'GRAPHICS CARD ✓' : 'PSU ✓';
        createComponentLabel3D(labelText, labelPos, labelColor);

        checkCompletion();
        updateUI();
    });
}

function removeSlotLabel(compId) {
    // Remove the slot label matching the component
    const labelTexts = { gpu: 'GPU SLOT', psu: 'PSU BAY' };
    const target = labelTexts[compId];
    if (!target) return;
    S.componentLabels = S.componentLabels.filter(l => {
        // Check if this sprite's texture content matches (approximate by position)
        const isGpu = compId === 'gpu' && Math.abs(l.position.x - CABINET_SLOTS.gpu.x) < 1 && Math.abs(l.position.z - CABINET_SLOTS.gpu.z) < 1;
        const isPsu = compId === 'psu' && Math.abs(l.position.x - CABINET_SLOTS.psu.x) < 1 && Math.abs(l.position.z - CABINET_SLOTS.psu.z) < 1;
        if (isGpu || isPsu) {
            scene.remove(l);
            if (l.material) { if (l.material.map) l.material.map.dispose(); l.material.dispose(); }
            return false;
        }
        return true;
    });
}

function selectClickPlace(compId) {
    const slotPos = CABINET_SLOTS[compId];
    if (!slotPos) return;
    createArrowIndicator(slotPos);
    const btn = document.getElementById('place-btn');
    btn.classList.remove('hidden');
    btn.textContent = `📌 PLACE ${COMPONENTS.find(c => c.id === compId).name}`;
    S.compId = compId;
    playSound(440, 0.1, 'sine');
    updateUI();
}

// ========== ANIMATION HELPERS ==========
function animateDrop(obj, from, to, done) {
    const dur = 1400, t0 = performance.now();
    function step(now) {
        const p = Math.min((now - t0) / dur, 1);
        const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        obj.position.lerpVectors(from, to, e);
        if (p < 1) requestAnimationFrame(step);
        else { obj.position.copy(to); if (done) done(); }
    }
    requestAnimationFrame(step);
}

function checkCompletion() {
    if (S.step >= COMPONENTS.length) {
        S.gamePhase = 'showcase';
        // Make cabinet more opaque on completion for a solid look
        if (S.placedMeshes['cabinet']) {
            S.placedMeshes['cabinet'].traverse(c => {
                if (c.isMesh && c.material && c.material.transparent) {
                    c.material.opacity = 0.55;
                    c.material.depthWrite = true;
                }
            });
        }
        // Remove wireframe on completion
        if (S.cabinetWireframe) {
            scene.remove(S.cabinetWireframe);
            S.cabinetWireframe = null;
        }
        removeCabinetComponentLabels();
        // Start the 360° orbit showcase instead of ending immediately
        startShowcase();
    }
}

// ========== POST-ASSEMBLY SHOWCASE ==========
function startShowcase() {
    // Show a banner telling the user they can view all sides
    const badge = document.getElementById('step-badge');
    const text = document.getElementById('instruction-text');
    if (badge) badge.textContent = '🎉 COMPLETE';
    if (text) text.textContent = '360° Showcase — viewing all sides of your assembled PC...';

    // Disable user orbit during showcase
    controls.enabled = false;

    const centerTarget = new THREE.Vector3(0, -0.5, 0);
    const orbitRadius = 14;
    const orbitHeight = 5;
    const totalDuration = 10000; // 10 seconds full orbit (faster showcase)
    const t0 = performance.now();
    const startAngle = Math.atan2(camera.position.z - centerTarget.z, camera.position.x - centerTarget.x);

    function showcaseStep(now) {
        const elapsed = now - t0;
        const progress = Math.min(elapsed / totalDuration, 1);
        // Smooth ease for orbit
        const eased = progress < 0.5 ? 2 * progress * progress : 1 - Math.pow(-2 * progress + 2, 3) / 2;
        const angle = startAngle + eased * Math.PI * 2;
        // Vary height slightly for visual interest (sine wave)
        const heightVar = Math.sin(progress * Math.PI * 4) * 1.5;
        camera.position.x = centerTarget.x + Math.cos(angle) * orbitRadius;
        camera.position.z = centerTarget.z + Math.sin(angle) * orbitRadius;
        camera.position.y = orbitHeight + heightVar;
        controls.target.copy(centerTarget);
        controls.update();

        // Update instruction text with viewing angle info
        const angleDeg = ((angle * 180 / Math.PI) % 360 + 360) % 360;
        let sideLabel = 'Front';
        if (angleDeg >= 45 && angleDeg < 135) sideLabel = 'Right Side';
        else if (angleDeg >= 135 && angleDeg < 225) sideLabel = 'Back';
        else if (angleDeg >= 225 && angleDeg < 315) sideLabel = 'Left Side';
        if (text) text.textContent = `360° Showcase — Viewing: ${sideLabel} (${Math.round(progress * 100)}%)`;

        if (progress < 1) {
            requestAnimationFrame(showcaseStep);
        } else {
            // Orbit complete — enable free-look and show completion
            controls.enabled = true;
            S.gamePhase = 'complete';
            if (text) text.textContent = '🎉 Assembly complete! Use mouse to explore your build.';
            // Let user freely explore for a moment, then show overlay
            setTimeout(showCompletion, 3000);
        }
    }
    requestAnimationFrame(showcaseStep);
}

// ========== ANIMATE ==========
function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    controls.update();
    // Pulse slot highlight
    if (S.hlMeshes[0]) {
        S.hlMeshes[0].scale.setScalar(1 + Math.sin(t * 3) * 0.2);
        if (S.hlMeshes[1]) S.hlMeshes[1].material.opacity = 0.3 + Math.sin(t * 2.5) * 0.3;
        if (S.hlMeshes[2]) S.hlMeshes[2].material.opacity = 0.5 + Math.sin(t * 2) * 0.4;
    }
    // Arrow bounce
    if (S.arrowMesh) {
        S.arrowMesh.position.y = (S.arrowMesh.userData.baseY || 2) + Math.sin(t * 3) * 0.25;
        S.arrowMesh.material.emissiveIntensity = 0.6 + Math.sin(t * 4) * 0.4;
    }
    if (S.glowRing) {
        S.glowRing.scale.setScalar(1 + Math.sin(t * 2.5) * 0.2);
        S.glowRing.material.opacity = 0.5 + Math.sin(t * 3) * 0.35;
    }
    // Component labels — static, no blinking
    // (labels stay at full opacity set during creation)
    // Pulse wireframe edges
    if (S.cabinetWireframe) {
        S.cabinetWireframe.traverse(c => {
            if (c.isLineSegments && c.material) {
                c.material.opacity = 0.15 + Math.sin(t * 1.5) * 0.1;
            }
        });
    }
    // RGB on completion / showcase
    if (S.gamePhase === 'complete' || S.gamePhase === 'showcase') {
        const h = (t * 0.15) % 1;
        scene.traverse(c => {
            if (c.isMesh && c.material && c.material.emissive) {
                c.material.emissive.setHSL((h + Math.random() * 0.02) % 1, 0.8, 0.06);
            }
        });
    }
    renderer.render(scene, camera);
}

// ========== UI ==========
function showDragOverlay(show) {
    const el = document.getElementById('drag-overlay');
    if (el) el.classList.toggle('hidden', !show);
    // Collapse the instruction bar during drag so it doesn't block the side-view component
    const bar = document.getElementById('instruction-bar');
    if (bar) {
        if (show) {
            bar.style.height = '36px';
            bar.style.padding = '0 16px';
            bar.style.opacity = '0.65';
            bar.style.pointerEvents = 'none';
            bar.style.transition = 'all 0.4s ease';
        } else {
            bar.style.height = '';
            bar.style.padding = '';
            bar.style.opacity = '';
            bar.style.pointerEvents = '';
        }
    }
}
function setDragText(text) {
    const el = document.getElementById('drag-phase-text');
    if (el) el.textContent = text;
    const inst = document.getElementById('instruction-text');
    if (inst) inst.textContent = text;
}

function buildSidebar() {
    const list = document.getElementById('component-list');
    list.innerHTML = '';
    COMPONENTS.forEach((comp, i) => {
        const card = document.createElement('div');
        card.className = 'component-card';
        card.id = `card-${comp.id}`;
        const placed = S.placed.includes(comp.id);
        const current = i === S.step;
        const locked = i > S.step;
        if (placed) card.classList.add('placed');
        else if (current) card.classList.add('available');
        else if (locked) card.classList.add('locked');

        let status, statusClass, badge;
        if (placed) { status = '✅ Installed'; statusClass = 'status-placed'; badge = '✓'; }
        else if (current && !comp.autoPlace) { status = '👆 Click to assemble'; statusClass = 'status-available'; badge = '→'; }
        else if (current && comp.autoPlace) { status = '⚡ Auto-placing...'; statusClass = 'status-available'; badge = '⟳'; }
        else { status = '🔒 Locked'; statusClass = ''; badge = '🔒'; }

        card.innerHTML = `<div class="card-icon">${comp.icon}</div><div class="card-info"><div class="card-name">${comp.name}</div><div class="card-status ${statusClass}">${status}</div></div><div class="card-badge">${badge}</div>`;
        card.addEventListener('click', () => handleCardClick(i));
        list.appendChild(card);
    });
}

function handleCardClick(i) {
    const comp = COMPONENTS[i];
    if (S.placed.includes(comp.id)) { showToast(`${comp.name} already installed`); return; }
    if (i !== S.step) { showToast(`⚠️ Install ${COMPONENTS[S.step].name} first!`); return; }
    if (comp.autoPlace) return;
    if (S.dragPhase !== 'idle') return;

    if (S.gamePhase === 'mb-assembly' && MB_SLOTS[comp.id]) {
        startDragPlacement(comp.id);
    } else if (S.gamePhase === 'cabinet-assembly') {
        selectClickPlace(comp.id);
    }
}

function updateUI() {
    buildSidebar();
    document.querySelectorAll('.progress-step').forEach((step, i) => {
        step.classList.remove('active', 'completed');
        if (i < S.step) step.classList.add('completed');
        else if (i === S.step) step.classList.add('active');
    });
    const pct = (S.placed.length / COMPONENTS.length) * 100;
    document.getElementById('assembly-progress-fill').style.width = pct + '%';
    document.getElementById('progress-text').textContent = `${S.placed.length} / ${COMPONENTS.length}`;
    updateInstruction();
}

function updateInstruction() {
    const badge = document.getElementById('step-badge');
    const text = document.getElementById('instruction-text');
    if (S.step >= COMPONENTS.length) {
        badge.textContent = 'COMPLETE';
        text.textContent = '🎉 All components installed! PC fully assembled!';
        return;
    }
    const comp = COMPONENTS[S.step];
    badge.textContent = `STEP ${S.step + 1}`;
    if (S.dragPhase !== 'idle' && S.dragPhase !== 'transitioning') return;
    if (comp.autoPlace) text.textContent = `📦 ${comp.name} is being auto-placed...`;
    else if (MB_SLOTS[comp.id]) text.textContent = `👆 Click "${comp.name}" in the sidebar to begin assembly`;
    else text.textContent = `👆 Click "${comp.name}" in the sidebar to install it into the cabinet`;
}

// ========== EFFECTS ==========
function createParticleBurst(pos) {
    const N = 40;
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(N * 3);
    const vel = [];
    for (let i = 0; i < N; i++) {
        arr[i*3]=pos.x; arr[i*3+1]=pos.y; arr[i*3+2]=pos.z;
        vel.push(new THREE.Vector3((Math.random()-0.5)*0.15, Math.random()*0.12+0.02, (Math.random()-0.5)*0.15));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({ color: 0x00e5ff, size: 0.08, transparent: true, opacity: 1 });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    const t0 = performance.now();
    function tick(now) {
        const p = (now-t0)/1200;
        if (p > 1) { scene.remove(pts); geo.dispose(); mat.dispose(); return; }
        const a = geo.attributes.position.array;
        for (let i = 0; i < N; i++) { a[i*3]+=vel[i].x; a[i*3+1]+=vel[i].y; a[i*3+2]+=vel[i].z; vel[i].y-=0.003; }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = 1 - p;
        requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
}

let audioCtx;
function playSound(freq, dur, type) {
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, audioCtx.currentTime);
        g.gain.setValueAtTime(0.08, audioCtx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(); o.stop(audioCtx.currentTime + dur);
    } catch(e) {}
}

let toastTimer;
function showToast(msg) {
    const t = document.getElementById('toast');
    document.getElementById('toast-message').textContent = msg;
    t.classList.remove('hidden');
    playSound(200, 0.2, 'square');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

function showCompletion() {
    document.getElementById('completion-overlay').classList.remove('hidden');
    const s = Math.floor((Date.now() - S.startTime) / 1000);
    document.getElementById('time-taken').textContent = `${Math.floor(s/60).toString().padStart(2,'0')}:${(s%60).toString().padStart(2,'0')}`;
    startConfetti();
    [523,659,784,1047].forEach((n,i) => setTimeout(() => playSound(n, 0.3, 'sine'), i*150));
}

function startConfetti() {
    const cvs = document.getElementById('confetti-canvas');
    const ctx = cvs.getContext('2d');
    cvs.width = window.innerWidth; cvs.height = window.innerHeight;
    const colors = ['#00e5ff','#b388ff','#ff4081','#69f0ae','#ffab40','#ff5252','#448aff'];
    const ps = Array.from({length: 250}, () => ({
        x: Math.random()*cvs.width, y: Math.random()*cvs.height - cvs.height,
        w: Math.random()*10+4, h: Math.random()*6+2,
        c: colors[Math.floor(Math.random()*colors.length)],
        vy: Math.random()*3+1.5, vx: (Math.random()-0.5)*2,
        r: Math.random()*360, rs: (Math.random()-0.5)*12,
    }));
    function draw() {
        ctx.clearRect(0,0,cvs.width,cvs.height);
        let live = false;
        for (const p of ps) {
            p.x+=p.vx; p.y+=p.vy; p.r+=p.rs;
            if (p.y < cvs.height + 50) live = true;
            ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.r*Math.PI/180);
            ctx.fillStyle = p.c; ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h); ctx.restore();
        }
        if (live) requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
}

// ========== INIT ==========
async function init() {
    console.log('🖥️ PC Assembly Puzzle - Starting...');

    await Promise.all([...COMPONENTS.map(c => loadModel(c)), loadReferenceModel()]);
    console.log('✅ All models loaded');

    document.getElementById('loading-screen').classList.add('fade-out');
    await new Promise(r => setTimeout(r, 650));
    document.getElementById('loading-screen').style.display = 'none';
    document.getElementById('app').classList.remove('hidden');

    initThreeJS();
    wrapAndNormalize();
    console.log('✅ Models normalized, renderer ready');

    S.startTime = Date.now();
    setTopDownView(false);
    updateUI();
    animate();

    setTimeout(() => autoPlaceComponent('motherboard'), 900);

    document.getElementById('place-btn').addEventListener('click', () => {
        if (S.compId && S.gamePhase === 'cabinet-assembly') clickPlaceComponent(S.compId);
    });
    document.getElementById('restart-btn').addEventListener('click', () => location.reload());
}
init().catch(console.error);
