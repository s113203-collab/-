document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const gameContainer = document.getElementById('game-container');
    const scoreDisplay = document.getElementById('score');
    const timerDisplay = document.getElementById('timer'); // Timer UI
    const messageBox = document.getElementById('message-box');
    const startButton = document.getElementById('startButton');
    const instructions = document.getElementById('instructions');
    const liverySelection = document.getElementById('livery-selection');

    // 3D Scene objects
    let scene, camera, renderer, player, clock, road, obstacles = [], buildings = [], trees = [], enemies = [];
    let distanceToNextObstacle = 100;
    const roadWidth = 20;
    const finishLine = 1000; // Finish line at 1000m

    let gameState = {
        running: false,
        speed: 0,
        maxSpeed: 2.5, // Reset speed
        acceleration: 0.02,
        deceleration: 0.01, // Natural slowdown
        playerTurnSpeed: 0.08,
        score: 0,
        time: 0 // Timer state
    };
    const keys = {};

    const liveries = {
        'ferrari': { body: 0xdc0000, details: 0x000000 },
        'redbull': { body: 0x0600ef, details: 0xffc700 },
        'mercedes': { body: 0x00d2be, details: 0x000000 }
    };
    let currentLivery = 'ferrari';

    const buildingWindowTexture = createWindowTexture();

    function init() {
        scene = new THREE.Scene();
        
        const loader = new THREE.CubeTextureLoader();
        const texture = loader.load([
            'https://threejs.org/examples/textures/cube/Bridge2/px.jpg',
            'https://threejs.org/examples/textures/cube/Bridge2/nx.jpg',
            'https://threejs.org/examples/textures/cube/Bridge2/py.jpg',
            'https://threejs.org/examples/textures/cube/Bridge2/ny.jpg',
            'https://threejs.org/examples/textures/cube/Bridge2/pz.jpg',
            'https://threejs.org/examples/textures/cube/Bridge2/nz.jpg',
        ]);
        scene.background = texture;

        clock = new THREE.Clock();
        camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
        camera.position.set(0, 5, 15);
        camera.lookAt(0, 0, 0);

        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        renderer.shadowMap.enabled = true;
        gameContainer.appendChild(renderer.domElement);

        const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
        scene.add(ambientLight);
        const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
        dirLight.position.set(10, 20, 5);
        dirLight.castShadow = true;
        scene.add(dirLight);

        const ground = new THREE.Mesh(
            new THREE.PlaneGeometry(500, 500),
            new THREE.MeshLambertMaterial({ color: 0x556b2f })
        );
        ground.rotation.x = -Math.PI / 2;
        ground.position.y = -0.5;
        ground.receiveShadow = true;
        scene.add(ground);

        const roadTexture = createRoadTexture();
        road = new THREE.Mesh(
            new THREE.PlaneGeometry(roadWidth, 400),
            new THREE.MeshLambertMaterial({ map: roadTexture })
        );
        road.rotation.x = -Math.PI / 2;
        road.receiveShadow = true;
        scene.add(road);

        const railHeight = 1.5;
        const railLength = 400;
        const railGeo = new THREE.BoxGeometry(0.5, railHeight, railLength);
        const railMat = new THREE.MeshLambertMaterial({ color: 0x999999 });

        const railLeft = new THREE.Mesh(railGeo, railMat);
        railLeft.position.set(-(roadWidth / 2) - 0.25, railHeight / 2 - 0.5, 0);
        railLeft.castShadow = true;
        scene.add(railLeft);

        const railRight = new THREE.Mesh(railGeo, railMat);
        railRight.position.set((roadWidth / 2) + 0.25, railHeight / 2 - 0.5, 0);
        railRight.castShadow = true;
        scene.add(railRight);

        player = createF1Car();
        player.position.z = 6;
        scene.add(player);
        setCarLivery(currentLivery);

        // Create enemies
        const enemy1 = createEnemyCar('redbull', new THREE.Vector3(-3, 0, -10));
        const enemy2 = createEnemyCar('mercedes', new THREE.Vector3(3, 0, -20));
        enemies.push(enemy1, enemy2);
        scene.add(enemy1.mesh, enemy2.mesh);

        window.addEventListener('keydown', (e) => keys[e.key.toLowerCase()] = true);
        window.addEventListener('keyup', (e) => keys[e.key.toLowerCase()] = false);
        window.addEventListener('resize', onWindowResize, false);
        liverySelection.addEventListener('click', onLiverySelect);
    }

    function createEnemyCar(livery, startPosition) {
        const carMesh = createF1Car();
        setCarLivery(livery, carMesh);
    
        carMesh.position.copy(startPosition);
    
        return {
            mesh: carMesh,
            speed: gameState.maxSpeed * (0.85 + Math.random() * 0.1),
            targetX: startPosition.x,
            initialPosition: startPosition.clone()
        };
    }

    function createF1Car() {
        const car = new THREE.Group();
        const materials = {
            body: new THREE.MeshLambertMaterial({ color: 0xffffff }),
            details: new THREE.MeshLambertMaterial({ color: 0x000000 }),
            tires: new THREE.MeshLambertMaterial({ color: 0x1a1a1a })
        };
        const bodyShape = new THREE.Shape();
        const length = 4.5, width = 1.8;
        bodyShape.moveTo(-width / 2, -length / 2);
        bodyShape.lineTo(width / 2, -length / 2);
        bodyShape.lineTo(width / 2 - 0.4, length / 2 - 0.5);
        bodyShape.lineTo(-width / 2 + 0.4, length / 2 - 0.5);
        bodyShape.closePath();
        const extrudeSettings = { steps: 1, depth: 0.6, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.1, bevelSegments: 2 };
        const bodyGeometry = new THREE.ExtrudeGeometry(bodyShape, extrudeSettings);
        const body = new THREE.Mesh(bodyGeometry, materials.body);
        body.name = 'body';
        body.rotation.x = Math.PI / 2;
        body.position.y = 0.8;
        body.castShadow = true;
        car.add(body);
        const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.6, 1), materials.details);
        cockpit.name = 'cockpit';
        cockpit.position.set(0, 1.1, -0.5);
        car.add(cockpit);
        const frontWing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.1, 1.2), materials.details);
        frontWing.name = 'frontWing';
        frontWing.position.set(0, 0.4, -2.2);
        car.add(frontWing);
        const rearWing = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.8), materials.details);
        rearWing.name = 'rearWing';
        rearWing.position.set(0, 1.2, 2.0);
        car.add(rearWing);
        const wheelGeo = new THREE.CylinderGeometry(0.4, 0.4, 0.3, 18);
        const positions = [{ x: 1.2, z: -1.5 }, { x: -1.2, z: -1.5 }, { x: 1.2, z: 1.5 }, { x: -1.2, z: 1.5 }];
        positions.forEach(pos => {
            const wheel = new THREE.Mesh(wheelGeo, materials.tires);
            wheel.rotation.z = Math.PI / 2;
            wheel.position.set(pos.x, 0.4, pos.z);
            car.add(wheel);
        });
        return car;
    }

    function setCarLivery(liveryName, car = player) {
        const colors = liveries[liveryName];
        car.getObjectByName('body').material.color.set(colors.body);
        car.getObjectByName('cockpit').material.color.set(colors.details);
        car.getObjectByName('frontWing').material.color.set(colors.details);
        car.getObjectByName('rearWing').material.color.set(colors.details);
    }

    function createRoadTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#444';
        ctx.fillRect(0, 0, 64, 128);
        ctx.fillStyle = '#fff';
        ctx.fillRect(2, 0, 4, 128);
        ctx.fillRect(58, 0, 4, 128);
        for (let i = 0; i < 128; i += 20) {
            ctx.fillRect(30, i, 4, 10);
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(1, 2);
        return texture;
    }

    function createWindowTexture() {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#202020';
        ctx.fillRect(0, 0, 64, 128);
        ctx.fillStyle = '#ffff00';
        for (let y = 4; y < 128; y += 12) {
            for (let x = 4; x < 64; x += 12) {
                if (Math.random() > 0.3) {
                    ctx.fillRect(x, y, 6, 8);
                }
            }
        }
        const texture = new THREE.CanvasTexture(canvas);
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(4, 8);
        return texture;
    }

    function spawnBuilding() {
        const building = new THREE.Group();
        const height = Math.random() * 60 + 30;
        const width = Math.random() * 10 + 10;
        const depth = Math.random() * 10 + 10;
        const mainMaterial = new THREE.MeshLambertMaterial({ map: buildingWindowTexture });
        const roofMaterial = new THREE.MeshLambertMaterial({ color: 0x505050 });
        const materials = [mainMaterial, mainMaterial, roofMaterial, roofMaterial, mainMaterial, mainMaterial];
        const mainBlock = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials);
        mainBlock.castShadow = true;
        building.add(mainBlock);
        const side = Math.random() > 0.5 ? 1 : -1;
        building.position.set(side * (roadWidth / 2 + 15 + Math.random() * 10), height / 2 - 0.5, -150 - Math.random() * 100);
        buildings.push(building);
        scene.add(building);
    }

    function spawnTree() {
        const tree = new THREE.Group();
    
        const trunkGeo = new THREE.CylinderGeometry(0.2, 0.3, 2);
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 0.5;
        trunk.castShadow = true;
        tree.add(trunk);
    
        const leavesGeo = new THREE.ConeGeometry(1.5, 4, 8);
        const leavesMat = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        const leaves = new THREE.Mesh(leavesGeo, leavesMat);
        leaves.position.y = 3;
        leaves.castShadow = true;
        tree.add(leaves);
    
        const side = Math.random() > 0.5 ? 1 : -1;
        tree.position.set(
            side * (roadWidth / 2 + 6 + Math.random() * 8),
            0,
            -150 - Math.random() * 150
        );
        
        trees.push(tree);
        scene.add(tree);
    }

    function startGame() {
        instructions.style.display = 'none';
        scoreDisplay.style.display = 'block';
        timerDisplay.style.display = 'block'; // Show timer
        gameState.running = true;
        gameState.score = 0;
        gameState.time = 0; // Reset timer
        gameState.speed = 0;
        distanceToNextObstacle = 50;
        player.position.set(0, 0, 6);
        player.rotation.set(0, 0, 0);

        // Reset obstacles, buildings, trees, and enemies
        [...obstacles, ...buildings, ...trees].forEach(obj => scene.remove(obj));
        obstacles = [];
        buildings = [];
        trees = [];
        
        enemies.forEach(enemy => {
            enemy.mesh.position.copy(enemy.initialPosition);
            enemy.speed = gameState.maxSpeed * (0.85 + Math.random() * 0.1);
        });

        for(let i=0; i<20; i++) spawnBuilding();
        for(let i=0; i<30; i++) spawnTree();
        
        animate();
    }

    function winGame() {
        gameState.running = false;
        messageBox.innerHTML = `<p>恭喜！你已到達終點！<br>你的時間: ${gameState.time.toFixed(2)} 秒</p><button id="restartButton">重新開始</button>`;
        messageBox.style.display = 'block';
        document.getElementById('restartButton').addEventListener('click', () => {
            messageBox.style.display = 'none';
            instructions.style.display = 'block';
        });
    }

    function endGame() {
        gameState.running = false;
        messageBox.innerHTML = `<p>遊戲結束！<br>你前進了 ${Math.floor(gameState.score)} M</p><button id="restartButton">再試一次</button>`;
        messageBox.style.display = 'block';
        document.getElementById('restartButton').addEventListener('click', () => {
            messageBox.style.display = 'none';
            instructions.style.display = 'block';
        });
    }

    function spawnObstacle() {
        const obstacleType = Math.random();
        let obstacle;
        if (obstacleType < 0.4) {
            const geometry = new THREE.ConeGeometry(1, 2.5, 16);
            const material = new THREE.MeshLambertMaterial({ color: 0xff8c00 });
            obstacle = new THREE.Mesh(geometry, material);
            obstacle.position.y = 1.25;
        } else if (obstacleType < 0.7) {
            const geometry = new THREE.BoxGeometry(4, 1, 1);
            const material = new THREE.MeshLambertMaterial({ color: 0xffff00 });
            obstacle = new THREE.Mesh(geometry, material);
            obstacle.position.y = 0.5;
            if (Math.random() > 0.5) obstacle.rotation.y = Math.PI / 12;
        } else {
            const geometry = new THREE.BoxGeometry(2, 2, 2);
            const material = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
            obstacle = new THREE.Mesh(geometry, material);
            obstacle.position.y = 1;
        }
        obstacle.castShadow = true;
        obstacle.position.x = (Math.random() - 0.5) * (roadWidth - 4);
        obstacle.position.z = -200 - Math.random() * 100;
        obstacles.push(obstacle);
        scene.add(obstacle);
    }

    function updateGame() {
        if (!gameState.running) return;
        const delta = clock.getDelta();

        gameState.time += delta;
        timerDisplay.textContent = `時間: ${gameState.time.toFixed(2)}`;

        if (keys['w'] || keys['arrowup']) { gameState.speed = Math.min(gameState.maxSpeed, gameState.speed + gameState.acceleration); }
        else if (keys['s'] || keys['arrowdown']) { gameState.speed = Math.max(0, gameState.speed - gameState.acceleration * 2); }
        else { gameState.speed = Math.max(0, gameState.speed - gameState.deceleration); }

        let targetRotation = 0;
        if (keys['a'] || keys['arrowleft']) { player.position.x -= gameState.playerTurnSpeed; targetRotation = 0.2; }
        if (keys['d'] || keys['arrowright']) { player.position.x += gameState.playerTurnSpeed; targetRotation = -0.2; }
        player.rotation.y += (targetRotation - player.rotation.y) * 0.1;
        
        const carHalfWidth = 1.4;
        const roadHalfWidth = roadWidth / 2;
        player.position.x = THREE.MathUtils.clamp(player.position.x, -(roadHalfWidth - carHalfWidth), (roadHalfWidth - carHalfWidth));

        const playerBox = new THREE.Box3().setFromObject(player.getObjectByName('body'));
        
        obstacles.forEach((obstacle, i) => {
            obstacle.position.z += gameState.speed;
            const obstacleBox = new THREE.Box3().setFromObject(obstacle);
            if (playerBox.intersectsBox(obstacleBox)) { endGame(); return; }
            if (obstacle.position.z > camera.position.z + 20) { scene.remove(obstacle); obstacles.splice(i, 1); }
        });

        [...buildings, ...trees].forEach((obj) => {
            obj.position.z += gameState.speed;
            if (obj.position.z > camera.position.z + 20) {
                const isTree = obj.children.some(child => child.geometry instanceof THREE.ConeGeometry);
                if (isTree) {
                    obj.position.z = -250 - Math.random() * 150;
                } else {
                    obj.position.z = -250 - Math.random() * 100;
                }
            }
        });

        updateEnemies();

        distanceToNextObstacle -= gameState.speed;
        if (distanceToNextObstacle <= 0) {
            spawnObstacle();
            distanceToNextObstacle = 100 + Math.random() * 150;
        }

        gameState.score += gameState.speed * delta * 10;
        if (gameState.score >= finishLine) {
            gameState.score = finishLine;
            winGame();
        }
        scoreDisplay.textContent = `距離: ${Math.floor(gameState.score)} / ${finishLine} M`;
    }

    function updateEnemies() {
        const playerBox = new THREE.Box3().setFromObject(player.getObjectByName('body'));
    
        enemies.forEach(enemy => {
            // Make enemies move relative to the player's view
            enemy.mesh.position.z += gameState.speed - enemy.speed;
    
            const enemyBox = new THREE.Box3().setFromObject(enemy.mesh.getObjectByName('body'));
    
            // Simple AI: check for obstacles ahead and swerve
            let danger = false;
            obstacles.forEach(obstacle => {
                const obstacleBox = new THREE.Box3().setFromObject(obstacle);
                const sensorBox = enemyBox.clone().translate(new THREE.Vector3(0, 0, -20 * enemy.speed));
                if (sensorBox.intersectsBox(obstacleBox)) {
                    danger = true;
                    enemy.targetX = (obstacle.position.x > enemy.mesh.position.x) ? 
                                    enemy.mesh.position.x - 3 : 
                                    enemy.mesh.position.x + 3;
                }
            });
    
            if (!danger && Math.random() < 0.02) {
                enemy.targetX = (Math.random() - 0.5) * (roadWidth - 4);
            }
    
            const carHalfWidth = 1.4;
            const roadHalfWidth = roadWidth / 2;
            enemy.targetX = THREE.MathUtils.clamp(enemy.targetX, -(roadHalfWidth - carHalfWidth), (roadHalfWidth - carHalfWidth));
    
            enemy.mesh.position.x += (enemy.targetX - enemy.mesh.position.x) * 0.05;
    
            if (playerBox.intersectsBox(enemyBox)) {
                endGame();
                return;
            }
    
            if (enemy.mesh.position.z > camera.position.z + 20) {
                enemy.mesh.position.z = -300 - Math.random() * 200;
            }
        });
    }

    function animate() {
        if (!gameState.running) return;
        requestAnimationFrame(animate);
        updateGame();
        renderer.render(scene, camera);
    }

    onWindowResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    }
    onLiverySelect = (e) => {
        if (!e.target.classList.contains('livery-btn')) return;
        currentLivery = e.target.dataset.livery;
        liverySelection.querySelector('.active').classList.remove('active');
        e.target.classList.add('active');
        setCarLivery(currentLivery);
    }
    
    init();
    startButton.addEventListener('click', startGame);
});