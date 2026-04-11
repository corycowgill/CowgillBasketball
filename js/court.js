// === 3D BASKETBALL COURT & ARENA ===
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

    // --- Arena Structure ---
    const arenaW = COURT.LENGTH + 40;
    const arenaD = COURT.WIDTH + 40;
    const wallH = 30;

    // Arena floor (dark area outside court)
    const outerFloorGeo = new THREE.PlaneGeometry(arenaW, arenaD);
    const outerFloorMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.9 });
    const outerFloor = new THREE.Mesh(outerFloorGeo, outerFloorMat);
    outerFloor.rotation.x = -Math.PI / 2;
    outerFloor.position.y = -0.01;
    group.add(outerFloor);

    // Walls (dark arena walls behind seating)
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x12121e, roughness: 0.9 });
    const wallPositions = [
        { w: arenaW, h: wallH, pos: [0, wallH / 2, -arenaD / 2], ry: 0 },
        { w: arenaW, h: wallH, pos: [0, wallH / 2, arenaD / 2], ry: Math.PI },
        { w: arenaD, h: wallH, pos: [-arenaW / 2, wallH / 2, 0], ry: Math.PI / 2 },
        { w: arenaD, h: wallH, pos: [arenaW / 2, wallH / 2, 0], ry: -Math.PI / 2 },
    ];
    for (const { w, h, pos, ry } of wallPositions) {
        const geo = new THREE.PlaneGeometry(w, h);
        const wall = new THREE.Mesh(geo, wallMat);
        wall.position.set(...pos);
        wall.rotation.y = ry;
        group.add(wall);
    }

    // Ceiling
    const ceilGeo = new THREE.PlaneGeometry(arenaW, arenaD);
    const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0a0a14, roughness: 1 });
    const ceil = new THREE.Mesh(ceilGeo, ceilMat);
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = wallH;
    group.add(ceil);

    // --- Stadium Seating (bleachers) ---
    createStadiumSeating(group);

    // --- Crowd (people in seats) ---
    createCrowd(group);

    // --- Jumbotron / Scoreboard (center court, hanging) ---
    createScoreboard(group);

    // --- LIGHTING (bright arena) ---

    // Main overhead spotlights (4 bright ones over the court)
    const spotPositions = [
        [-18, 25, -8], [-18, 25, 8], [18, 25, -8], [18, 25, 8],
    ];
    for (const [sx, sy, sz] of spotPositions) {
        const spot = new THREE.SpotLight(0xfff8e8, 3000, 50, Math.PI / 3.5, 0.6, 1);
        spot.position.set(sx, sy, sz);
        spot.target.position.set(sx * 0.5, 0, sz * 0.3);
        spot.castShadow = true;
        spot.shadow.mapSize.set(1024, 1024);
        group.add(spot);
        group.add(spot.target);
    }

    // Additional fill spotlights along the sidelines
    for (let i = -2; i <= 2; i++) {
        const fill = new THREE.SpotLight(0xfff0dd, 1500, 45, Math.PI / 3, 0.7, 1);
        fill.position.set(i * 18, 26, 0);
        fill.target.position.set(i * 10, 0, 0);
        group.add(fill);
        group.add(fill.target);
    }

    // Bright ambient so nothing is pitch black
    const ambient = new THREE.AmbientLight(0x606080, 1.2);
    group.add(ambient);

    // Hemisphere: sky color top, warm floor bounce
    const hemi = new THREE.HemisphereLight(0xaabbdd, 0x886644, 0.9);
    group.add(hemi);

    // Point lights near each hoop for dramatic effect
    const hoopLight1 = new THREE.PointLight(0xffffcc, 400, 25, 2);
    hoopLight1.position.set(-COURT.LENGTH / 2 + 5, 14, 0);
    group.add(hoopLight1);
    const hoopLight2 = new THREE.PointLight(0xffffcc, 400, 25, 2);
    hoopLight2.position.set(COURT.LENGTH / 2 - 5, 14, 0);
    group.add(hoopLight2);

    scene.add(group);
    return group;
}

function createStadiumSeating(group) {
    const halfL = COURT.LENGTH / 2 + 12;
    const halfW = COURT.WIDTH / 2 + 5;
    const seatColor = 0x2a2a4a;
    const seatMat = new THREE.MeshStandardMaterial({ color: seatColor, roughness: 0.8 });

    // Build bleacher rows on all four sides
    const sides = [
        { axis: 'z', sign: -1, length: COURT.LENGTH + 10, offset: halfW },  // near side
        { axis: 'z', sign: 1, length: COURT.LENGTH + 10, offset: halfW },   // far side
        { axis: 'x', sign: -1, length: COURT.WIDTH + 4, offset: halfL },    // left end
        { axis: 'x', sign: 1, length: COURT.WIDTH + 4, offset: halfL },     // right end
    ];

    for (const side of sides) {
        const rows = 6;
        const rowH = 1.8;
        const rowDepth = 2.0;

        for (let r = 0; r < rows; r++) {
            const y = 0.5 + r * rowH;
            const pullBack = r * rowDepth;

            const geo = new THREE.BoxGeometry(
                side.axis === 'z' ? side.length : rowDepth,
                0.4,
                side.axis === 'z' ? rowDepth : side.length
            );
            const row = new THREE.Mesh(geo, seatMat);

            if (side.axis === 'z') {
                row.position.set(0, y, side.sign * (side.offset + pullBack));
            } else {
                row.position.set(side.sign * (side.offset + pullBack), y, 0);
            }
            group.add(row);

            // Seat backs (small vertical panels)
            if (r > 0) {
                const backGeo = new THREE.BoxGeometry(
                    side.axis === 'z' ? side.length : 0.15,
                    rowH * 0.6,
                    side.axis === 'z' ? 0.15 : side.length
                );
                const backMat = new THREE.MeshStandardMaterial({
                    color: r % 2 === 0 ? 0x333366 : 0x3a3a5a,
                    roughness: 0.8,
                });
                const back = new THREE.Mesh(backGeo, backMat);
                if (side.axis === 'z') {
                    back.position.set(0, y + rowH * 0.2, side.sign * (side.offset + pullBack - rowDepth * 0.45));
                } else {
                    back.position.set(side.sign * (side.offset + pullBack - rowDepth * 0.45), y + rowH * 0.2, 0);
                }
                group.add(back);
            }
        }
    }
}

function createCrowd(group) {
    const halfL = COURT.LENGTH / 2 + 12;
    const halfW = COURT.WIDTH / 2 + 5;

    const crowdColors = [
        0xcc2222, 0x2244cc, 0x22aa44, 0xdddd22, 0xaa22aa,
        0xff6633, 0x33cccc, 0xffffff, 0xffaa00, 0x8844ff,
    ];

    const skinTones = [0xf5d6b8, 0xd4a574, 0xc68642, 0x8d5524, 0x4a2511];

    // Near and far sidelines
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const zSign = sideIdx === 0 ? -1 : 1;
        for (let row = 0; row < 6; row++) {
            const y = 1.2 + row * 1.8;
            const zBase = zSign * (halfW + row * 2.0);
            const count = 35 - row * 2;

            for (let i = 0; i < count; i++) {
                const x = -halfL + 5 + i * (COURT.LENGTH + 4) / count;
                const z = zBase + (Math.random() - 0.5) * 0.8;

                // Body (shirt color)
                const bodyGeo = new THREE.BoxGeometry(0.4, 0.7, 0.35);
                const bodyMat = new THREE.MeshStandardMaterial({
                    color: crowdColors[Math.floor(Math.random() * crowdColors.length)],
                    roughness: 0.9,
                });
                const body = new THREE.Mesh(bodyGeo, bodyMat);
                body.position.set(x, y + 0.35, z);
                group.add(body);

                // Head
                const headGeo = new THREE.SphereGeometry(0.2, 6, 5);
                const headMat = new THREE.MeshStandardMaterial({
                    color: skinTones[Math.floor(Math.random() * skinTones.length)],
                    roughness: 0.8,
                });
                const head = new THREE.Mesh(headGeo, headMat);
                head.position.set(x, y + 0.9, z);
                group.add(head);
            }
        }
    }

    // End sections (behind hoops) - fewer rows
    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const xSign = sideIdx === 0 ? -1 : 1;
        for (let row = 0; row < 4; row++) {
            const y = 1.2 + row * 1.8;
            const xBase = xSign * (halfL + row * 2.0);
            const count = 15 - row;

            for (let i = 0; i < count; i++) {
                const z = -(COURT.WIDTH / 2) + 3 + i * (COURT.WIDTH - 2) / count;
                const x = xBase + (Math.random() - 0.5) * 0.8;

                const bodyGeo = new THREE.BoxGeometry(0.35, 0.7, 0.4);
                const bodyMat = new THREE.MeshStandardMaterial({
                    color: crowdColors[Math.floor(Math.random() * crowdColors.length)],
                    roughness: 0.9,
                });
                const body = new THREE.Mesh(bodyGeo, bodyMat);
                body.position.set(x, y + 0.35, z);
                group.add(body);

                const headGeo = new THREE.SphereGeometry(0.2, 6, 5);
                const headMat = new THREE.MeshStandardMaterial({
                    color: [0xf5d6b8, 0xd4a574, 0xc68642, 0x8d5524][Math.floor(Math.random() * 4)],
                    roughness: 0.8,
                });
                const head = new THREE.Mesh(headGeo, headMat);
                head.position.set(x, y + 0.9, z);
                group.add(head);
            }
        }
    }
}

function createScoreboard(group) {
    // Hanging scoreboard above center court
    const boardMat = new THREE.MeshStandardMaterial({ color: 0x111122, metalness: 0.5, roughness: 0.4 });

    // Main box
    const boardGeo = new THREE.BoxGeometry(8, 2.5, 5);
    const board = new THREE.Mesh(boardGeo, boardMat);
    board.position.set(0, 22, 0);
    group.add(board);

    // Glowing screen panels (4 sides)
    const screenMat = new THREE.MeshStandardMaterial({
        color: 0x111133,
        emissive: 0x223355,
        emissiveIntensity: 0.4,
    });
    // Front/back screens
    for (const zOff of [-2.51, 2.51]) {
        const screenGeo = new THREE.PlaneGeometry(7.5, 2);
        const screen = new THREE.Mesh(screenGeo, screenMat);
        screen.position.set(0, 22, zOff);
        if (zOff > 0) screen.rotation.y = Math.PI;
        group.add(screen);
    }
    // Side screens
    for (const xOff of [-4.01, 4.01]) {
        const screenGeo = new THREE.PlaneGeometry(4.5, 2);
        const screen = new THREE.Mesh(screenGeo, screenMat);
        screen.position.set(xOff, 22, 0);
        screen.rotation.y = xOff > 0 ? -Math.PI / 2 : Math.PI / 2;
        group.add(screen);
    }

    // Support cables (thin cylinders from ceiling)
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.6 });
    for (const [cx, cz] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) {
        const cableGeo = new THREE.CylinderGeometry(0.04, 0.04, 7, 4);
        const cable = new THREE.Mesh(cableGeo, cableMat);
        cable.position.set(cx, 26, cz);
        group.add(cable);
    }

    // Scoreboard light (illuminates from below)
    const boardLight = new THREE.PointLight(0x8899cc, 200, 15, 2);
    boardLight.position.set(0, 20, 0);
    group.add(boardLight);
}

function createCourtTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');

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

    // Draw wood planks - brighter wood
    ctx.fillStyle = '#c99344';
    ctx.fillRect(courtX, courtZ, courtW, courtH);

    // Wood grain
    for (let i = 0; i < 300; i++) {
        const x = courtX + Math.random() * courtW;
        const y = courtZ + Math.random() * courtH;
        const w = 2 + Math.random() * 80;
        ctx.strokeStyle = `rgba(${150 + Math.random() * 50}, ${110 + Math.random() * 30}, ${50 + Math.random() * 20}, ${0.12 + Math.random() * 0.12})`;
        ctx.lineWidth = 0.5 + Math.random();
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + w, y + (Math.random() - 0.5) * 3);
        ctx.stroke();
    }

    // Plank lines
    const plankWidth = courtH / 14;
    ctx.strokeStyle = 'rgba(80, 55, 20, 0.25)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 14; i++) {
        ctx.beginPath();
        ctx.moveTo(courtX, courtZ + i * plankWidth);
        ctx.lineTo(courtX + courtW, courtZ + i * plankWidth);
        ctx.stroke();
    }

    // Paint/key areas
    const centerX = canvas.width / 2;
    const centerZ = canvas.height / 2;
    const keyW = COURT.KEY_WIDTH * scaleZ;
    const keyL = COURT.KEY_LENGTH * scaleX;

    ctx.fillStyle = 'rgba(180, 50, 30, 0.15)';
    ctx.fillRect(courtX, centerZ - keyW / 2, keyL, keyW);
    ctx.fillRect(courtX + courtW - keyL, centerZ - keyW / 2, keyL, keyW);

    // Center circle area
    ctx.fillStyle = 'rgba(180, 50, 30, 0.10)';
    ctx.beginPath();
    ctx.arc(centerX, centerZ, COURT.CENTER_CIRCLE * scaleX, 0, Math.PI * 2);
    ctx.fill();

    // Center court logo text
    ctx.save();
    ctx.translate(centerX, centerZ);
    ctx.fillStyle = 'rgba(160, 60, 30, 0.12)';
    ctx.font = `bold ${32 * scaleX / 10}px Arial`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('COWGILL', 0, -10);
    ctx.font = `bold ${22 * scaleX / 10}px Arial`;
    ctx.fillText('BASKETBALL', 0, 15);
    ctx.restore();

    return canvas;
}

function createCourtLines() {
    const group = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color: 0xffffff });
    const paintMat = new THREE.LineBasicMaterial({ color: 0xffffff });

    const halfL = COURT.LENGTH / 2;
    const halfW = COURT.WIDTH / 2;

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

    // Keys (paint)
    const keyHW = COURT.KEY_WIDTH / 2;
    const keyL = COURT.KEY_LENGTH;
    line([[-halfL, -keyHW], [-halfL + keyL, -keyHW], [-halfL + keyL, keyHW], [-halfL, keyHW]]);
    line([[halfL, -keyHW], [halfL - keyL, -keyHW], [halfL - keyL, keyHW], [halfL, keyHW]]);

    // Free throw circles
    const ftPts = [];
    for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        ftPts.push([Math.cos(a) * 6, Math.sin(a) * 6]);
    }
    line(ftPts.map(p => [p[0] + (-halfL + keyL), p[1]]));
    line(ftPts.map(p => [p[0] + (halfL - keyL), p[1]]));

    // 3-point lines
    function threePointLine(side) {
        const dir = side === 'left' ? -1 : 1;
        const baseX = dir * halfL;
        const pts = [];
        const cornerZ = 22;
        pts.push([baseX, -cornerZ]);

        const arcCenter = baseX + dir * COURT.BACKBOARD_OFFSET;
        for (let i = 0; i <= 40; i++) {
            const frac = i / 40;
            const startAngle = side === 'left' ? -Math.PI / 2 + 0.38 : Math.PI / 2 + 0.38;
            const endAngle = side === 'left' ? Math.PI / 2 - 0.38 : -Math.PI / 2 - 0.38;
            const a = startAngle + (endAngle - startAngle) * frac;
            pts.push([arcCenter + Math.cos(a) * COURT.THREE_PT, Math.sin(a) * COURT.THREE_PT]);
        }
        pts.push([baseX, cornerZ]);
        line(pts, paintMat);
    }
    threePointLine('left');
    threePointLine('right');

    // Restricted area arcs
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
