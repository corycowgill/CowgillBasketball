// === 3D BASKETBALL HOOP ===
import * as THREE from 'three';
import { COURT } from './utils.js';

export function createHoop(scene, side) {
    // side: 'left' (-x) or 'right' (+x)
    const dir = side === 'left' ? -1 : 1;
    const group = new THREE.Group();

    const halfL = COURT.LENGTH / 2;
    const baseX = dir * (halfL - COURT.BACKBOARD_OFFSET);

    // --- Support pole ---
    const poleGeo = new THREE.CylinderGeometry(0.25, 0.3, COURT.RIM_HEIGHT + 2, 8);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.6, roughness: 0.3 });
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(dir * (halfL + 1.5), (COURT.RIM_HEIGHT + 2) / 2, 0);
    pole.castShadow = true;
    group.add(pole);

    // Horizontal arm
    const armLen = 3.5;
    const armGeo = new THREE.CylinderGeometry(0.15, 0.15, armLen, 8);
    const arm = new THREE.Mesh(armGeo, poleMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(dir * (halfL + 1.5 - armLen / 2), COURT.RIM_HEIGHT + 2, 0);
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
    backboard.position.set(baseX - dir * 0.5, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT / 2 - 1, 0);
    backboard.castShadow = true;
    group.add(backboard);

    // Backboard border (white frame)
    const borderMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const borderThick = 0.08;
    // Top
    const bt = new THREE.Mesh(new THREE.BoxGeometry(borderThick + 0.1, borderThick, COURT.BACKBOARD_WIDTH + borderThick * 2), borderMat);
    bt.position.set(baseX - dir * 0.5, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT - 1, 0);
    group.add(bt);
    // Bottom
    const bb = bt.clone();
    bb.position.y = COURT.RIM_HEIGHT - 1;
    group.add(bb);
    // Left
    const bl = new THREE.Mesh(new THREE.BoxGeometry(borderThick + 0.1, COURT.BACKBOARD_HEIGHT, borderThick), borderMat);
    bl.position.set(baseX - dir * 0.5, COURT.RIM_HEIGHT + COURT.BACKBOARD_HEIGHT / 2 - 1, -COURT.BACKBOARD_WIDTH / 2);
    group.add(bl);
    // Right
    const br = bl.clone();
    br.position.z = COURT.BACKBOARD_WIDTH / 2;
    group.add(br);

    // Backboard square (target box)
    const sqSize = 1.5;
    const sqMat = new THREE.LineBasicMaterial({ color: 0xff4444 });
    const sqPts = [
        new THREE.Vector3(baseX - dir * 0.42, COURT.RIM_HEIGHT, -sqSize / 2),
        new THREE.Vector3(baseX - dir * 0.42, COURT.RIM_HEIGHT, sqSize / 2),
        new THREE.Vector3(baseX - dir * 0.42, COURT.RIM_HEIGHT + sqSize, sqSize / 2),
        new THREE.Vector3(baseX - dir * 0.42, COURT.RIM_HEIGHT + sqSize, -sqSize / 2),
        new THREE.Vector3(baseX - dir * 0.42, COURT.RIM_HEIGHT, -sqSize / 2),
    ];
    const sqGeo = new THREE.BufferGeometry().setFromPoints(sqPts);
    group.add(new THREE.Line(sqGeo, sqMat));

    // --- Rim ---
    const rimGeo = new THREE.TorusGeometry(COURT.RIM_RADIUS, 0.04, 8, 24);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xff4400, metalness: 0.7, roughness: 0.3 });
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(baseX, COURT.RIM_HEIGHT, 0);
    rim.castShadow = true;
    group.add(rim);

    // Rim connector (connects rim to backboard)
    const connGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6);
    const conn = new THREE.Mesh(connGeo, rimMat);
    conn.rotation.z = Math.PI / 2;
    conn.position.set(baseX - dir * 0.35, COURT.RIM_HEIGHT, 0);
    group.add(conn);

    // --- Net ---
    createNet(group, baseX, COURT.RIM_HEIGHT, COURT.RIM_RADIUS);

    // Store hoop position for scoring
    group.userData = {
        rimCenter: new THREE.Vector3(baseX, COURT.RIM_HEIGHT, 0),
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
