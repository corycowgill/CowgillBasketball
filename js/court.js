// === 3D BASKETBALL COURT ===
import * as THREE from 'three';
import { COURT } from './utils.js';

export function createCourt(scene) {
    const group = new THREE.Group();

    // --- Floor ---
    const floorGeo = new THREE.PlaneGeometry(COURT.LENGTH + 20, COURT.WIDTH + 20);
    const floorCanvas = createCourtTexture();
    const floorTex = new THREE.CanvasTexture(floorCanvas);
    floorTex.anisotropy = 8;
    const floorMat = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.4, metalness: 0.05 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    group.add(floor);

    // --- Court lines (slightly above floor) ---
    const lines = createCourtLines();
    lines.position.y = 0.02;
    group.add(lines);

    // --- Arena surround ---
    // Walls
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1a1a2e, roughness: 0.8 });
    const wallH = 20;
    const wallGeos = [
        { w: COURT.LENGTH + 20, pos: [0, wallH / 2, -(COURT.WIDTH / 2 + 10)] },
        { w: COURT.LENGTH + 20, pos: [0, wallH / 2, COURT.WIDTH / 2 + 10] },
        { w: COURT.WIDTH + 20, pos: [-(COURT.LENGTH / 2 + 10), wallH / 2, 0], rot: Math.PI / 2 },
        { w: COURT.WIDTH + 20, pos: [COURT.LENGTH / 2 + 10, wallH / 2, 0], rot: Math.PI / 2 },
    ];
    wallGeos.forEach(({ w, pos, rot }) => {
        const geo = new THREE.PlaneGeometry(w, wallH);
        const wall = new THREE.Mesh(geo, wallMat);
        wall.position.set(...pos);
        if (rot) wall.rotation.y = rot;
        if (pos[2] > 0) wall.rotation.y = Math.PI;
        if (pos[0] > 0 && rot) wall.rotation.y = -Math.PI / 2;
        group.add(wall);
    });

    // Ceiling
    const ceilGeo = new THREE.PlaneGeometry(COURT.LENGTH + 20, COURT.WIDTH + 20);
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0a0a1a, roughness: 1 });
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = wallH;
    group.add(ceil);

    // Crowd (simple colored boxes on the sides)
    createCrowd(group);

    // --- Lighting ---
    // Overhead arena lights
    const light1 = new THREE.SpotLight(0xffffff, 2000, 60, Math.PI / 4, 0.5, 1);
    light1.position.set(-15, 18, 0);
    light1.target.position.set(-15, 0, 0);
    light1.castShadow = true;
    light1.shadow.mapSize.set(1024, 1024);
    group.add(light1);
    group.add(light1.target);

    const light2 = new THREE.SpotLight(0xffffff, 2000, 60, Math.PI / 4, 0.5, 1);
    light2.position.set(15, 18, 0);
    light2.target.position.set(15, 0, 0);
    light2.castShadow = true;
    light2.shadow.mapSize.set(1024, 1024);
    group.add(light2);
    group.add(light2.target);

    const ambientLight = new THREE.AmbientLight(0x404060, 0.8);
    group.add(ambientLight);

    const hemiLight = new THREE.HemisphereLight(0x8888cc, 0x443322, 0.6);
    group.add(hemiLight);

    scene.add(group);
    return group;
}

function createCourtTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

    // Scale: canvas maps to COURT.LENGTH+20 x COURT.WIDTH+20
    const scaleX = canvas.width / (COURT.LENGTH + 20);
    const scaleZ = canvas.height / (COURT.WIDTH + 20);

    // Outer area
    ctx.fillStyle = '#1a1209';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Court wood
    const courtX = 10 * scaleX;
    const courtZ = 10 * scaleZ;
    const courtW = COURT.LENGTH * scaleX;
    const courtH = COURT.WIDTH * scaleZ;

    // Draw wood planks
    ctx.fillStyle = '#b5803a';
    ctx.fillRect(courtX, courtZ, courtW, courtH);

    // Wood grain
    for (let i = 0; i < 200; i++) {
        const x = courtX + Math.random() * courtW;
        const y = courtZ + Math.random() * courtH;
        const w = 2 + Math.random() * 80;
        ctx.strokeStyle = `rgba(${140 + Math.random() * 40}, ${100 + Math.random() * 30}, ${40 + Math.random() * 20}, ${0.15 + Math.random() * 0.15})`;
        ctx.lineWidth = 0.5 + Math.random();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + (Math.random() - 0.5) * 3);
        ctx.stroke();
    }

    // Plank lines (horizontal)
    const plankWidth = courtH / 12;
    ctx.strokeStyle = 'rgba(60, 40, 15, 0.3)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 12; i++) {
        ctx.beginPath();
        ctx.moveTo(courtX, courtZ + i * plankWidth);
        ctx.lineTo(courtX + courtW, courtZ + i * plankWidth);
        ctx.stroke();
    }

    // Darker stain in paint/key areas
    const centerX = canvas.width / 2;
    const centerZ = canvas.height / 2;
    const keyW = COURT.KEY_WIDTH * scaleZ;
    const keyL = COURT.KEY_LENGTH * scaleX;

    // Left key
    ctx.fillStyle = 'rgba(180, 50, 30, 0.12)';
    ctx.fillRect(courtX, centerZ - keyW / 2, keyL, keyW);
    // Right key
    ctx.fillRect(courtX + courtW - keyL, centerZ - keyW / 2, keyL, keyW);

    // Center circle area
    ctx.fillStyle = 'rgba(180, 50, 30, 0.08)';
    ctx.beginPath();
    ctx.arc(centerX, centerZ, COURT.CENTER_CIRCLE * scaleX, 0, Math.PI * 2);
    ctx.fill();

    return canvas;
}

function createCourtLines() {
    const group = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const paintMat = new THREE.LineBasicMaterial({ color: 0xffffff });

    const halfL = COURT.LENGTH / 2;
    const halfW = COURT.WIDTH / 2;

    // Helper to create line from points
    function line(points, mat) {
        const geo = new THREE.BufferGeometry().setFromPoints(
            points.map(p => new THREE.Vector3(p[0], 0, p[1]))
        );
        const l = new THREE.Line(geo, mat || lineMat);
        group.add(l);
        return l;
    }

    // Court boundary
    line([[-halfL, -halfW], [halfL, -halfW], [halfL, halfW], [-halfL, halfW], [-halfL, -halfW]]);

    // Half court line
    line([[0, -halfW], [0, halfW]]);

    // Center circle
    const circPts = [];
    for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        circPts.push([Math.cos(a) * COURT.CENTER_CIRCLE, Math.sin(a) * COURT.CENTER_CIRCLE]);
    }
    line(circPts);

    // Keys (paint) - both ends
    const keyHW = COURT.KEY_WIDTH / 2;
    const keyL = COURT.KEY_LENGTH;
    // Left key
    line([[-halfL, -keyHW], [-halfL + keyL, -keyHW], [-halfL + keyL, keyHW], [-halfL, keyHW]]);
    // Right key
    line([[halfL, -keyHW], [halfL - keyL, -keyHW], [halfL - keyL, keyHW], [halfL, keyHW]]);

    // Free throw circles
    const ftPts = [];
    for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        ftPts.push([Math.cos(a) * 6, Math.sin(a) * 6]);
    }
    // Left
    const leftFT = ftPts.map(p => [p[0] + (-halfL + keyL), p[1]]);
    line(leftFT);
    // Right
    const rightFT = ftPts.map(p => [p[0] + (halfL - keyL), p[1]]);
    line(rightFT);

    // 3-point lines - both ends
    function threePointLine(side) {
        const dir = side === 'left' ? -1 : 1;
        const baseX = dir * halfL;
        const pts = [];

        // Corner (straight part)
        const cornerZ = 22;
        pts.push([baseX + dir * 0, -cornerZ]);

        // Arc
        const arcCenter = baseX + dir * COURT.BACKBOARD_OFFSET;
        for (let i = 0; i <= 40; i++) {
            const frac = i / 40;
            const startAngle = side === 'left' ? -Math.PI / 2 + 0.38 : Math.PI / 2 + 0.38;
            const endAngle = side === 'left' ? Math.PI / 2 - 0.38 : -Math.PI / 2 - 0.38;
            const a = startAngle + (endAngle - startAngle) * frac;
            const x = arcCenter + Math.cos(a) * COURT.THREE_PT;
            const z = Math.sin(a) * COURT.THREE_PT;
            pts.push([x, z]);
        }

        pts.push([baseX + dir * 0, cornerZ]);
        line(pts, paintMat);
    }
    threePointLine('left');
    threePointLine('right');

    // Restricted area arcs (4ft radius)
    function restrictedArc(side) {
        const dir = side === 'left' ? -1 : 1;
        const cx = dir * (halfL - COURT.BACKBOARD_OFFSET);
        const pts = [];
        for (let i = 0; i <= 32; i++) {
            const startA = side === 'left' ? -Math.PI / 2 : Math.PI / 2;
            const endA = side === 'left' ? Math.PI / 2 : -Math.PI / 2;
            const a = startA + (endA - startA) * (i / 32);
            pts.push([cx + Math.cos(a) * 4, Math.sin(a) * 4]);
        }
        line(pts);
    }
    restrictedArc('left');
    restrictedArc('right');

    return group;
}

function createCrowd(group) {
    const halfL = COURT.LENGTH / 2 + 10;
    const halfW = COURT.WIDTH / 2 + 10;

    // Crowd sections (rows of colored dots behind the walls - simple bleachers)
    const crowdColors = [0x2244aa, 0xcc2222, 0x22aa44, 0xaaaa22, 0x8822aa, 0xff6633];

    // Create bleacher-like structures on each side
    for (let side = 0; side < 2; side++) {
        const z = side === 0 ? -halfW - 1 : halfW + 1;
        for (let row = 0; row < 4; row++) {
            for (let i = 0; i < 30; i++) {
                const x = -halfL + 3 + i * (COURT.LENGTH + 14) / 30;
                const y = 2 + row * 2.5;
                const zOff = side === 0 ? -row * 1.5 : row * 1.5;

                const geo = new THREE.SphereGeometry(0.5, 6, 4);
                const mat = new THREE.MeshStandardMaterial({
                    color: crowdColors[Math.floor(Math.random() * crowdColors.length)],
                    roughness: 1,
                });
                const person = new THREE.Mesh(geo, mat);
                person.position.set(x, y, z + zOff);
                group.add(person);
            }
        }
    }
}
