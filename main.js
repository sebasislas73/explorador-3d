import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

let scene, camera, renderer, model, mixer, clock, spotLight;
const actions = {};
let activeAction, isReady = false;
const keys = { W: false, A: false, S: false, D: false, Shift: false, Space: false };

let score = 0;
let timeLeft = 60; 
let gameActive = false;
let timerStarted = false;
const totalItems = 10;
const obstacles = [];
const collectibles = [];

const cameraOffset = new THREE.Vector3(0, 180, -450); 

const init = () => {
    if (scene) return;
    scene = new THREE.Scene();
    clock = new THREE.Clock();
    camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 1, 30000);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0; 
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.body.appendChild(renderer.domElement);

    spotLight = new THREE.PointLight(0xffffff, 18000, 1500);
    spotLight.castShadow = true;
    scene.add(spotLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.5));

    setupUI();
    loadHDR();
    loadFloor(); 
    createLevel(); 
    loadPlayer();
    
    gameActive = true; 
    animate();
};

function setupUI() {
    if(!document.getElementById('gameUI')) {
        const ui = document.createElement('div');
        ui.id = 'gameUI';
        ui.style.cssText = 'position:absolute; top:20px; left:20px; font-family:Arial; font-weight:bold; text-shadow: 2px 2px 4px #000; z-index:10; pointer-events:none; width: 100%; height: 100%;';
        ui.innerHTML = `
            <div id="scoreBoard" style="color:gold; font-size:28px; display:flex; align-items:center; margin-bottom:5px;">
                <img src="textures/icono.png" style="width:35px; height:35px; margin-right:10px; object-fit:contain;"> 
                <span id="scoreText">Fichas: 0 / 10</span>
            </div>
            <div id="timerBoard" style="color:white; font-size:24px;">Tiempo: 60s</div>
            <div id="minimap" style="position:absolute; top:20px; right:40px; width:150px; height:150px; background:rgba(0,0,0,0.6); border:2px solid #00ffff; pointer-events:none;">
                <div id="playerMarker" style="position:absolute; width:8px; height:8px; background:white; border-radius:50%; transform:translate(-50%, -50%); z-index:5;"></div>
            </div>
        `;
        document.body.appendChild(ui);
    }
}

function updateMinimap() {
    if(!model) return;
    const mapSize = 150;
    const worldSize = 5000; 
    const playerMarker = document.getElementById('playerMarker');
    
    const px = ((model.position.x + worldSize/2) / worldSize) * mapSize;
    const pz = ((model.position.z + worldSize/2) / worldSize) * mapSize;
    playerMarker.style.left = `${px}px`;
    playerMarker.style.top = `${pz}px`;

    const map = document.getElementById('minimap');
    document.querySelectorAll('.ficha-map').forEach(e => e.remove());
    
    collectibles.forEach(item => {
        const fx = ((item.position.x + worldSize/2) / worldSize) * mapSize;
        const fz = ((item.position.z + worldSize/2) / worldSize) * mapSize;
        const dot = document.createElement('div');
        dot.className = 'ficha-map';
        dot.style.cssText = `position:absolute; width:4px; height:4px; background:#00ffff; left:${fx}px; top:${fz}px; transform:translate(-50%, -50%); box-shadow: 0 0 5px #00ffff;`;
        map.appendChild(dot);
    });
}

function startTimer() {
    if (timerStarted) return;
    timerStarted = true;
    const timerInterval = setInterval(() => {
        if (!gameActive) { clearInterval(timerInterval); return; }
        timeLeft--;
        const timerDoc = document.getElementById('timerBoard');
        if(timerDoc) timerDoc.innerText = `Tiempo: ${timeLeft}s`;
        if (timeLeft <= 0 && score < totalItems) {
            gameActive = false;
            alert("¡TIEMPO AGOTADO!");
            location.reload(); 
        }
    }, 1000);
}

function loadHDR() {
    new RGBELoader().load('hdr/visuality.hdr', (texture) => {
        texture.mapping = THREE.EquirectangularReflectionMapping;
        scene.background = texture; 
        scene.environment = texture;
    });
}

function loadFloor() {
    const loader = new THREE.TextureLoader();
    const texture = loader.load('textures/floor.jpg');
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(100, 100);
    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(30000, 30000),
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
}

function createLevel() {
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8, roughness: 0.2 });
    
    // 1. Monolitos GRANDES (Colisión sólida mejorada)
    const monoGeo = new THREE.CylinderGeometry(30, 40, 160, 6); 
    for(let i=0; i<30; i++) {
        const mono = new THREE.Mesh(monoGeo, obsMat);
        mono.position.set(Math.random()*4500-2250, 80, Math.random()*4500-2250);
        mono.castShadow = true;
        // Colisión circular de 55 unidades
        mono.userData = { jumpable: false, radius: 55 }; 
        scene.add(mono);
        obstacles.push(mono);
    }

    // 2. Pirámides PEQUEÑAS (Aumentadas a 150 y +10% tamaño)
    // Tamaño original: 6.0 -> +10%: 6.6
    const pyrGeo = new THREE.ConeGeometry(6.6, 13.2, 4); 
    for(let i=0; i<150; i++) {
        const pyr = new THREE.Mesh(pyrGeo, obsMat);
        pyr.position.set(Math.random()*4500-2250, 6.6, Math.random()*4500-2250);
        pyr.castShadow = true;
        pyr.userData = { jumpable: true, radius: 15 }; 
        scene.add(pyr);
        obstacles.push(pyr);
    }

    // 3. Fichas
    const diamGeo = new THREE.OctahedronGeometry(15, 0);
    const diamMat = new THREE.MeshStandardMaterial({ color: 0x00ffff, emissive: 0x00ffff, emissiveIntensity: 2 });
    for(let i=0; i<totalItems; i++) {
        const diam = new THREE.Mesh(diamGeo, diamMat);
        diam.position.set(Math.random()*4000-2000, 20, Math.random()*4000-2000); 
        diam.userData = { initialY: 20 };
        scene.add(diam);
        collectibles.push(diam);
    }
}

async function loadPlayer() {
    const loader = new FBXLoader();
    try {
        const fbx = await loader.loadAsync('models/Idle.fbx');
        model = fbx;
        model.scale.setScalar(0.12);
        model.traverse(c => { if(c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
        scene.add(model);
        mixer = new THREE.AnimationMixer(model);
        const anims = ['Idle', 'Walking', 'Running', 'Jump'];
        for(const a of anims) {
            const clip = await loader.loadAsync(`models/${a}.fbx`);
            const action = mixer.clipAction(clip.animations[0]);
            if(a === 'Jump') { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
            actions[a.toLowerCase()] = action;
        }
        activeAction = actions['idle'];
        activeAction.play();
        isReady = true;
    } catch(e) { console.error(e); }
}

function animate() {
    requestAnimationFrame(animate);
    if (!gameActive) return;

    const delta = clock.getDelta();
    const time = clock.getElapsedTime();
    if(mixer) mixer.update(delta);

    if(isReady && model) {
        let moving = false;
        const prevPos = model.position.clone();
        const currentSpeed = (keys.Shift ? 430 : 190) * delta; 

        if(keys.A) model.rotation.y += 4.5 * delta;
        if(keys.D) model.rotation.y -= 4.5 * delta;
        if(keys.W || keys.S) {
            model.translateZ(currentSpeed * (keys.W ? 1 : -1));
            moving = true;
        }

        spotLight.position.set(model.position.x, model.position.y + 350, model.position.z);
        spotLight.target = model;

        const isMidAir = actions['jump']?.isRunning() && actions['jump'].time > 0.15;

        // --- LÓGICA DE COLISIÓN MEJORADA ---
        for (const obs of obstacles) {
            // Calculamos distancia en el plano XZ (suelo)
            const dx = model.position.x - obs.position.x;
            const dz = model.position.z - obs.position.z;
            const distance = Math.sqrt(dx * dx + dz * dz);

            if (distance < obs.userData.radius) {
                // Si es monolito (siempre colisiona) o pirámide (si no saltas)
                if (!obs.userData.jumpable || (!isMidAir && obs.userData.jumpable)) {
                    model.position.x = prevPos.x;
                    model.position.z = prevPos.z;
                    break; // Salimos del bucle para optimizar
                }
            }
        }

        collectibles.forEach((item, index) => {
            item.rotation.y += 0.08;
            item.position.y = item.userData.initialY + Math.sin(time * 4) * 6;
            const dx = model.position.x - item.position.x;
            const dz = model.position.z - item.position.z;
            if (Math.sqrt(dx * dx + dz * dz) < 50) {
                scene.remove(item);
                collectibles.splice(index, 1);
                score++;
                document.getElementById('scoreText').innerText = `Fichas: ${score} / 10`;
                if(score >= totalItems) {
                    gameActive = false;
                    alert("¡ERES EL MEJOR, PATRÓN SEBAS!");
                    location.reload();
                }
            }
        });

        updateMinimap();

        let anim = keys.Space ? 'jump' : (moving ? (keys.Shift ? 'running' : 'walking') : 'idle');
        if(actions[anim] && activeAction !== actions[anim]) {
            actions[anim].reset().fadeIn(0.1).play();
            activeAction.fadeOut(0.1);
            activeAction = actions[anim];
        }

        const ideal = cameraOffset.clone().applyMatrix4(model.matrixWorld);
        camera.position.lerp(ideal, 0.1);
        camera.lookAt(model.position.x, 40, model.position.z); 
    }
    renderer.render(scene, camera);
}

const startButtonAction = () => {
    const overlays = document.querySelectorAll('div');
    overlays.forEach(div => {
        if (div.innerText.includes("INICIAR") || div.style.position === 'absolute') {
            div.style.display = 'none';
        }
    });
    init();
};

window.addEventListener('mousedown', startButtonAction, {once: true});
window.onkeydown = (e) => { 
    const k = e.key.toUpperCase(); 
    if(keys.hasOwnProperty(k)) { keys[k] = true; if(isReady) startTimer(); }
    if(e.code === 'Space') { keys.Space = true; if(isReady) startTimer(); }
    if(e.shiftKey) keys.Shift = true;
};
window.onkeyup = (e) => { 
    const k = e.key.toUpperCase(); 
    if(keys.hasOwnProperty(k)) keys[k] = false;
    if(e.code === 'Space') keys.Space = false;
    if(e.key === 'Shift') keys.Shift = false;
};