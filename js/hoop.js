// === 3D BASKETBALL HOOP ===
import * as THREE from 'three';
import { COURT } from './utils.js';

export function createHoop(scene, side) {
    // side: 'left' (-x) or 'right' (+x)
    const dir = side === 'left' ? -1 : 1;
    const group = new THREE.Group();

    const halfL = COURT.LENGTH / 2;

    // Key positions:
    //   baselineX  = edge of court
    //   bbX        = front face of backboard (BACKBOARD_OFFSET ft inward)
    //   rimX       = center of rim (extends ~1 ft in front of backboard toward center court)
    // "Toward center court" = -dir direction (left hoop center is +x, right is -x)

    const bbX = dir * (halfL - COURT.BACKBOARD_OFFSET);      // backboard face
    const rimX = bbX - dir * 1.0;                             // rim 1 ft in front of board

    // --- Support pole (behind the baseline) ---
    const poleGeo = new THREE.CylinderGeometry(0.25, 0.3, COURT.RIM_HEIGHT + 2, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.6, roughness: 0.3 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(dir * (halfL + 1.5), (COURT.RIM_HEIGHT + 2) / 2, 0);
    pole.castShadow = true;
    group.add(pole);

    // Horizontal arm (from pole to backboard)
    const armEndX = dir * (halfL + 1.5);
    const armLen = Math.abs(armEndX - bbX) + 0.3;
    const armGeo = new THREE.CylinderGeometry(0.15, 0.15, armLen, 8);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set((armEndX + bbX) / 2, COURT.RIM_HEIGHT + 2, 0);
    arm.castShadow = true;
    group.add(arm);

    // --- Backboard ---
    const bbGeo = new THREE.BoxGeometry(0.15, COURT.BACKBOARD_HEIGHT, COURT.BACKBOARD_WIDTH);
    const bbMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.4,
        roughness: 0.1,
        metalness: 0.1,
        transmission: 0.5,
    });
    const backboard = new THREE.Mesh(bbGeo, bbMat);
    backboard.position.set(bbX, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT / 2 - 1, 0);
    backboard.castShadow = true;
    group.add(backboard);

    // Backboard border (white frame)
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const borderThick = 0.08;
    // Top
    const bt = new THREE.Mesh(new THREE.BoxGeometry(borderThick + 0.1, borderThick, COURT.BACKBOARD_WIDTH + borderThick * 2), borderMat);
    bt.position.set(bbX, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT - 1, 0);
    group.add(bt);
    // Bottom
    const bborder = bt.clone();
    bborder.position.y = COURT.RIM_HEIGHT - 1;
    group.add(bborder);
    // Left side
    const bl = new THREE.Mesh(new THREE.BoxGeometry(borderThick + 0.1, COURT.BACKBOARD_HEIGHT, borderThick), borderMat);
    bl.position.set(bbX, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT / 2 - 1, -COURT.BACKBOARD_WIDTH / 2);
    group.add(bl);
    // Right side
    const br = bl.clone();
    br.position.z = COURT.BACKBOARD_WIDTH / 2;
    group.add(br);

    // Backboard target square (painted on front face, toward center court)
    const sqSize = 1.5;
    const sqMat = new THREE.LineBasicMaterial({ color: 0xff4444 });
    const sqFaceX = bbX - dir * 0.08; // just off the front face
    const sqPts = [
        new THREE.Vector3(sqFaceX, COURT.RIM_HEIGHT, -sqSize / 2),
        new THREE.Vector3(sqFaceX, COURT.RIM_HEIGHT, sqSize / 2),
        new THREE.Vector3(sqFaceX, COURT.RIM_HEIGHT + sqSize, sqSize / 2),
        new THREE.Vector3(sqFaceX, COURT.RIM_HEIGHT + sqSize, -sqSize / 2),
        new THREE.Vector3(sqFaceX, COURT.RIM_HEIGHT, -sqSize / 2),
    ];
    const sqGeo = new THREE.BufferGeometry().setFromPoints(sqPts);
    group.add(new THREE.Line(sqGeo, sqMat));

    // --- Rim (in front of the backboard, toward center court) ---
    const rimGeo = new THREE.TorusGeometry(COURT.RIM_RADIUS, 0.04, 8, 24);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xff4400, metalness: 0.7, roughness: 0.3 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(rimX, COURT.RIM_HEIGHT, 0);
    rim.castShadow = true;
    group.add(rim);

    // Rim connector bracket (connects front of backboard to rim)
    const connLen = Math.abs(rimX - bbX) + 0.1;
    const connGeo = new THREE.CylinderGeometry(0.04, 0.04, connLen, 6);
    const conn = new THREE.Mesh(connGeo, rimMat);
    conn.rotation.z = Math.PI / 2;
    conn.position.set((bbX + rimX) / 2, COURT.RIM_HEIGHT, 0);
    group.add(conn);

    // Small angled braces on each side of connector
    for (const zOff of [-0.25, 0.25]) {
        const braceGeo = new THREE.CylinderGeometry(0.025, 0.025, connLen * 0.8, 4);
        const brace = new THREE.Mesh(braceGeo, rimMat);
        brace.rotation.z = Math.PI / 2;
        brace.position.set((bbX + rimX) / 2, COURT.RIM_HEIGHT - 0.05, zOff);
        group.add(brace);
    }

    // --- Net (hangs from rim) ---
    createNet(group, rimX, COURT.RIM_HEIGHT, COURT.RIM_RADIUS);

    // Store hoop position for scoring — rimCenter is where the ball needs to pass through
    group.userData = {
        rimCenter: new THREE.Vector3(rimX, COURT.RIM_HEIGHT, 0),
        rimRadius: COURT.RIM_RADIUS,
        side: side,
    };

    scene.add(group);
    return group;
}

function createNet(group, x, y, radius) {
    const netMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.7,
        roughness: 1,
        side: THREE.DoubleSide,
    });

    const segments = 12;
    const rings = 6;
    const netHeight = 1.5;

    for (let ring = 0; ring < rings; ring++) {
        const t = ring / rings;
        const nextT = (ring + 1) / rings;
        const r1 = radius * (1 - t * 0.4);
        const r2 = radius * (1 - nextT * 0.4);
        const y1 = y - t * netHeight;
        const y2 = y - nextT * netHeight;

        for (let i = 0; i < segments; i++) {
            const a1 = (i / segments) * Math.PI * 2;
            const a2 = ((i + 1) / segments) * Math.PI * 2;

            // Vertical string
            const stringGeo = new THREE.CylinderGeometry(0.015, 0.015, netHeight / rings, 3);
            const string = new THREE.Mesh(stringGeo, netMat);
            string.position.set(
                x + Math.cos(a1) * r1,
                (y1 + y2) / 2,
                Math.sin(a1) * r1
            );
            group.add(string);

            // Horizontal ring
            if (ring > 0) {
                const pts = [];
                const subSegs = 4;
                for (let s = 0; s <= subSegs; s++) {
                    const a = a1 + (a2 - a1) * (s / subSegs);
                    pts.push(new THREE.Vector3(x + Math.cos(a) * r1, y1, Math.sin(a) * r1));
                }
                const ringGeo = new THREE.BufferGeometry().setFromPoints(pts);
                const ringLine = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0xcccccc, transparent: true, opacity: 0.5 }));
                group.add(ringLine);
            }
        }
    }
}
