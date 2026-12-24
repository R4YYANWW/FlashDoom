import * as THREE from 'three';

// BASIC SETUP
const mount = document.querySelector("#game");
const startScreen = document.querySelector("#start-screen");
const playButton = document.querySelector("#play");
const message = document.querySelector("#message");
const dayLabel = document.querySelector("#day");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ccce8);
scene.fog = new THREE.Fog(0x8ccce8, 25, 65);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
mount.appendChild(renderer.domElement);

// LIGHTING
scene.add(new THREE.HemisphereLight(0xd9f2ff, 0x61734b, 2));

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.position.set(-12, 22, 9);
sun.castShadow = true;
scene.add(sun);

// BLOCK TYPES
const materials = {
  grass: new THREE.MeshLambertMaterial({ color: 0x65b94b }),
  dirt: new THREE.MeshLambertMaterial({ color: 0x93613d }),
  stone: new THREE.MeshLambertMaterial({ color: 0x92999b }),
  wood: new THREE.MeshLambertMaterial({ color: 0xa8753e }),
  leaves: new THREE.MeshLambertMaterial({ color: 0x348d42 })
};

const geometry = new THREE.BoxGeometry(1, 1, 1);

const blocks = new Map();
const blockMeshes = [];

function blockKey(x, y, z) {
  return `${x},${y},${z}`;
}

// ADD BLOCK
function addBlock(x, y, z, type = "grass") {
  const key = blockKey(x, y, z);

  if (blocks.has(key)) return;

  const mesh = new THREE.Mesh(
    geometry,
    materials[type] || materials.grass
  );

  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  mesh.userData = { x, y, z, type };

  scene.add(mesh);
  blocks.set(key, mesh);
  blockMeshes.push(mesh);
}

// REMOVE BLOCK
function removeBlock(mesh) {
  if (!mesh) return;

  const { x, y, z } = mesh.userData;

  blocks.delete(blockKey(x, y, z));
  scene.remove(mesh);

  const index = blockMeshes.indexOf(mesh);

  if (index !== -1) {
    blockMeshes.splice(index, 1);
  }
}

// TERRAIN GENERATION
function terrainHeight(x, z) {
  return Math.floor(
    1 +
    Math.sin(x * 0.35) * 0.7 +
    Math.cos(z * 0.31) * 0.6
  );
}

for (let x = -18; x <= 18; x++) {
  for (let z = -18; z <= 18; z++) {
    const top = terrainHeight(x, z);

    for (let y = -2; y <= top; y++) {
      let type = "dirt";

      if (y === top) {
        type = "grass";
      } else if (y < top - 2) {
        type = "stone";
      }

      addBlock(x, y, z, type);
    }
  }
}

// GENERATE TREES
const trees = [
  [-5, -4],
  [6, -7],
  [10, 5],
  [-11, 8],
  [2, 12]
];

for (const [tx, tz] of trees) {
  const base = terrainHeight(tx, tz);

  // Tree trunk
  for (let y = 1; y <= 3; y++) {
    addBlock(tx, base + y, tz, "wood");
  }

  // Leaves
  for (let dx = -2; dx <= 2; dx++) {
    for (let dz = -2; dz <= 2; dz++) {
      for (let dy = 2; dy <= 4; dy++) {
        if (
          Math.abs(dx) +
          Math.abs(dz) +
          Math.abs(dy - 3) <= 4
        ) {
          addBlock(
            tx + dx,
            base + dy,
            tz + dz,
            "leaves"
          );
        }
      }
    }
  }
}

// PLAYER
const player = {
  velocityY: 0,
  onGround: false,
  speed: 5.5,
  height: 1.6
};

let yaw = 0;
let pitch = 0;
let locked = false;

const keys = {};

camera.position.set(
  0,
  terrainHeight(0, 7) + 2.1,
  7
);

// HOTBAR
const blockTypes = [
  "grass",
  "dirt",
  "stone",
  "wood",
  "leaves"
];

let selectedBlock = "grass";

function selectBlock(index) {
  selectedBlock = blockTypes[index];

  document.querySelectorAll(".slot").forEach((slot, i) => {
    slot.classList.toggle("selected", i === index);
  });

  message.textContent = "Selected: " + selectedBlock;
}

document.querySelectorAll(".slot").forEach(slot => {
  slot.addEventListener("click", () => {
    selectBlock(Number(slot.dataset.slot));
  });
});

// POINTER LOCK
playButton.addEventListener("click", () => {
  renderer.domElement.requestPointerLock();
});

document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === renderer.domElement;

  startScreen.style.display = locked ? "none" : "grid";

  if (!locked) {
    message.textContent = "Paused — click PLAY to continue";
  }
});

// MOUSE LOOK
document.addEventListener("mousemove", event => {
  if (!locked) return;

  yaw -= event.movementX * 0.0022;
  pitch -= event.movementY * 0.0022;

  pitch = Math.max(
    -Math.PI / 2 + 0.05,
    Math.min(Math.PI / 2 - 0.05, pitch)
  );

  camera.rotation.order = "YXZ";
  camera.rotation.set(pitch, yaw, 0);
});

// KEYBOARD
document.addEventListener("keydown", event => {
  keys[event.code] = true;

  if (event.code === "Space") {
    event.preventDefault();

    if (player.onGround && locked) {
      player.velocityY = 7.2;
      player.onGround = false;
    }
  }

  if (/Digit[1-5]/.test(event.code)) {
    selectBlock(Number(event.code.slice(5)) - 1);
  }
});

document.addEventListener("keyup", event => {
  keys[event.code] = false;
});

document.addEventListener("contextmenu", event => {
  event.preventDefault();
});

// BLOCK TARGETING
const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);

function getTargetBlock() {
  raycaster.setFromCamera(center, camera);

  const hits = raycaster.intersectObjects(
    blockMeshes,
    false
  );

  return hits.find(hit => hit.distance < 6) || null;
}

// BREAK AND PLACE BLOCKS
renderer.domElement.addEventListener("mousedown", event => {
  if (!locked) return;

  const hit = getTargetBlock();

  if (!hit) return;

  // Left click: break block
  if (event.button === 0) {
    removeBlock(hit.object);
    message.textContent = "Block broken!";
  }

  // Right click: place block
  if (event.button === 2) {
    const normal = hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld);

    const position = hit.object.position
      .clone()
      .add(normal);

    const x = Math.round(position.x);
    const y = Math.round(position.y);
    const z = Math.round(position.z);

    // Don't place blocks inside the player
    const tooClose =
      Math.abs(x - camera.position.x) < 0.8 &&
      Math.abs(z - camera.position.z) < 0.8 &&
      y > camera.position.y - 1.8 &&
      y < camera.position.y + 0.5;

    if (!tooClose) {
      addBlock(x, y, z, selectedBlock);
      message.textContent = "Block placed!";
    }
  }
});

// PLAYER MOVEMENT
function updatePlayer(delta) {
  if (!locked) return;

  const forward = new THREE.Vector3(
    -Math.sin(yaw),
    0,
    -Math.cos(yaw)
  );

  const right = new THREE.Vector3(
    Math.cos(yaw),
    0,
    -Math.sin(yaw)
  );

  const movement = new THREE.Vector3();

  if (keys.KeyW) movement.add(forward);
  if (keys.KeyS) movement.sub(forward);
  if (keys.KeyD) movement.add(right);
  if (keys.KeyA) movement.sub(right);

  if (movement.lengthSq() > 0) {
    movement.normalize();
    movement.multiplyScalar(player.speed * delta);

    camera.position.x += movement.x;
    camera.position.z += movement.z;
  }

  // Gravity
  player.velocityY -= 18 * delta;
  camera.position.y += player.velocityY * delta;

  // Ground collision
  const groundHeight =
    terrainHeight(
      Math.round(camera.position.x),
      Math.round(camera.position.z)
    ) + 2.1;

  if (camera.position.y <= groundHeight) {
    camera.position.y = groundHeight;
    player.velocityY = 0;
    player.onGround = true;
  } else {
    player.onGround = false;
  }

  // Respawn if player falls
  if (camera.position.y < -8) {
    camera.position.set(
      0,
      terrainHeight(0, 7) + 2.1,
      7
    );

    player.velocityY = 0;
    message.textContent = "Respawned!";
  }
}

// DAY COUNTER
let day = 1;
let dayTimer = 0;

function updateDay(delta) {
  dayTimer += delta;

  if (dayTimer >= 180) {
    day++;
    dayTimer = 0;

    dayLabel.textContent = "DAY " + day;
    message.textContent = "A new day begins!";
  }
}

// GAME LOOP
let lastTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);

  const delta = Math.min(
    (now - lastTime) / 1000,
    0.05
  );

  lastTime = now;

  updatePlayer(delta);
  updateDay(delta);

  renderer.render(scene, camera);
}

requestAnimationFrame(animate);

// RESIZE
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(
    window.innerWidth,
    window.innerHeight
  );
});
