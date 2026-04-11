// === 3D PROCEDURAL PLAYER MODEL (Articulated Skeleton) ===
import * as THREE from 'three';

const SKIN_TONES = [0xf5d6b8, 0xd4a574, 0xc68642, 0x8d5524, 0x6b3a24, 0x4a2511];
const SHOE_COLORS = [0xeeeeee, 0x111111, 0xcc2222, 0x2244bb, 0xffcc00];

export function createPlayerModel(playerData, teamColor1, teamColor2) {
    const group = new THREE.Group();

    const baseHeight = 6.0;
    const heightScale = (playerData.height / 72) * baseHeight;
    const bulk = playerData.position === 'C' ? 1.15 : playerData.position === 'PF' ? 1.05 : 0.9;

    const skinColor = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
    const shoeColor = SHOE_COLORS[Math.floor(Math.random() * SHOE_COLORS.length)];
    const skinMat  = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
    const jerseyMat = new THREE.MeshStandardMaterial({ color: teamColor1, roughness: 0.55 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: teamColor2 || teamColor1, roughness: 0.55 });
    const shoeMat  = new THREE.MeshStandardMaterial({ color: shoeColor, roughness: 0.45 });
    const sockMat  = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const hairMat  = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });
    const jointMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.7 }); // elbow/knee

    // Proportions
    const torsoH = heightScale * 0.28;
    const torsoW = bulk * 0.75;
    const torsoD = bulk * 0.4;
    const thighLen = heightScale * 0.22;
    const shinLen  = heightScale * 0.21;
    const upperArmLen = heightScale * 0.16;
    const forearmLen  = heightScale * 0.15;
    const headR = 0.38;
    const limbR = 0.1 * bulk;
    const hipY = thighLen + shinLen + 0.25; // hip joint height above ground
    const shoulderY = torsoH * 0.9;

    // === ROOT PIVOT (at ground level, center of player) ===
    // Everything hangs from the hip group
    const hipGroup = new THREE.Group();
    hipGroup.position.y = hipY;
    group.add(hipGroup);

    // === TORSO ===
    const torsoGeo = new THREE.BoxGeometry(torsoW, torsoH, torsoD);
    torsoGeo.translate(0, torsoH / 2, 0); // pivot at bottom (waist)
    const torso = new THREE.Mesh(torsoGeo, jerseyMat);
    torso.castShadow = true;
    hipGroup.add(torso);

    // Shoulders (slight widening at top of torso)
    const shoulderGeo = new THREE.BoxGeometry(torsoW * 1.15, torsoH * 0.15, torsoD * 1.05);
    const shoulders = new THREE.Mesh(shoulderGeo, jerseyMat);
    shoulders.position.y = torsoH * 0.92;
    hipGroup.add(shoulders);

    // Jersey number (front)
    const numCanvas = createNumberTexture(playerData.number, teamColor2 || '#ffffff');
    const numTex = new THREE.CanvasTexture(numCanvas);
    const numMat = new THREE.MeshBasicMaterial({ map: numTex, transparent: true });
    const numGeo = new THREE.PlaneGeometry(torsoW * 0.65, torsoH * 0.45);
    const numFront = new THREE.Mesh(numGeo, numMat);
    numFront.position.set(0, torsoH * 0.55, torsoD / 2 + 0.01);
    hipGroup.add(numFront);
    const numBack = new THREE.Mesh(numGeo, numMat);
    numBack.position.set(0, torsoH * 0.55, -torsoD / 2 - 0.01);
    numBack.rotation.y = Math.PI;
    hipGroup.add(numBack);

    // === NECK + HEAD ===
    const neckGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.2, 8);
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.position.y = torsoH + 0.1;
    hipGroup.add(neck);

    const headGeo = new THREE.SphereGeometry(headR, 14, 12);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = torsoH + 0.2 + headR * 0.85;
    head.castShadow = true;
    hipGroup.add(head);

    // Face features
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const mouthMat = new THREE.MeshBasicMaterial({ color: 0x442222 });
    for (const sx of [-1, 1]) {
        // Eye white
        const eyeGeo = new THREE.SphereGeometry(0.06, 6, 6);
        const eye = new THREE.Mesh(eyeGeo, eyeMat);
        eye.position.set(sx * 0.12, head.position.y + 0.05, headR * 0.82);
        hipGroup.add(eye);
        // Pupil
        const pupGeo = new THREE.SphereGeometry(0.035, 5, 5);
        const pup = new THREE.Mesh(pupGeo, pupilMat);
        pup.position.set(sx * 0.12, head.position.y + 0.05, headR * 0.88);
        hipGroup.add(pup);
    }
    // Mouth
    const mouthGeo = new THREE.BoxGeometry(0.12, 0.03, 0.02);
    const mouth = new THREE.Mesh(mouthGeo, mouthMat);
    mouth.position.set(0, head.position.y - 0.12, headR * 0.85);
    hipGroup.add(mouth);

    // Hair
    const hairStyle = Math.floor(Math.random() * 5);
    const headTopY = head.position.y;
    if (hairStyle === 0) {
        const g = new THREE.BoxGeometry(headR * 1.6, headR * 0.35, headR * 1.5);
        const h = new THREE.Mesh(g, hairMat);
        h.position.y = headTopY + headR * 0.65;
        hipGroup.add(h);
    } else if (hairStyle === 1) {
        const g = new THREE.BoxGeometry(headR * 0.25, headR * 0.55, headR * 1.4);
        const h = new THREE.Mesh(g, hairMat);
        h.position.y = headTopY + headR * 0.55;
        hipGroup.add(h);
    } else if (hairStyle === 2) {
        const g = new THREE.SphereGeometry(headR * 1.08, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
        const h = new THREE.Mesh(g, hairMat);
        h.position.y = headTopY + headR * 0.08;
        hipGroup.add(h);
    } else if (hairStyle === 3) {
        // Headband
        const g = new THREE.TorusGeometry(headR * 0.92, 0.04, 6, 16);
        const hb = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: teamColor1, roughness: 0.5 }));
        hb.position.y = headTopY + headR * 0.25;
        hb.rotation.x = Math.PI / 2;
        hipGroup.add(hb);
    }
    // style 4 = bald

    // === ARMS (hierarchical: shoulder → upper arm → elbow → forearm → hand) ===
    const arms = {};
    for (const side of [-1, 1]) {
        const label = side === -1 ? 'left' : 'right';
        const sx = side * (torsoW / 2 + limbR * 1.2);

        // Shoulder joint (pivot point)
        const shoulderJoint = new THREE.Group();
        shoulderJoint.position.set(sx, shoulderY, 0);
        hipGroup.add(shoulderJoint);

        // Upper arm
        const uaGeo = new THREE.CylinderGeometry(limbR * 1.1, limbR, upperArmLen, 8);
        uaGeo.translate(0, -upperArmLen / 2, 0); // hang downward from pivot
        const upperArm = new THREE.Mesh(uaGeo, jerseyMat);
        upperArm.castShadow = true;
        shoulderJoint.add(upperArm);

        // Elbow joint (at bottom of upper arm)
        const elbowJoint = new THREE.Group();
        elbowJoint.position.y = -upperArmLen;
        shoulderJoint.add(elbowJoint);

        // Elbow sphere (visible joint)
        const elbowGeo = new THREE.SphereGeometry(limbR * 1.0, 6, 6);
        const elbow = new THREE.Mesh(elbowGeo, jointMat);
        elbowJoint.add(elbow);

        // Forearm
        const faGeo = new THREE.CylinderGeometry(limbR * 0.9, limbR * 0.75, forearmLen, 8);
        faGeo.translate(0, -forearmLen / 2, 0);
        const forearm = new THREE.Mesh(faGeo, skinMat);
        forearm.castShadow = true;
        elbowJoint.add(forearm);

        // Hand
        const handGeo = new THREE.SphereGeometry(limbR * 1.1, 7, 6);
        const hand = new THREE.Mesh(handGeo, skinMat);
        hand.position.y = -forearmLen;
        elbowJoint.add(hand);

        arms[label] = { shoulderJoint, elbowJoint, hand };
    }

    // === LEGS (hierarchical: hip joint → thigh → knee → shin → ankle → shoe) ===
    const legs = {};
    for (const side of [-1, 1]) {
        const label = side === -1 ? 'left' : 'right';
        const sx = side * torsoW * 0.28;

        // Hip joint (pivot at waist level)
        const hipJoint = new THREE.Group();
        hipJoint.position.set(sx, 0, 0);
        hipGroup.add(hipJoint);

        // Thigh (shorts)
        const thGeo = new THREE.CylinderGeometry(limbR * 1.4, limbR * 1.15, thighLen, 8);
        thGeo.translate(0, -thighLen / 2, 0);
        const thigh = new THREE.Mesh(thGeo, shortsMat);
        thigh.castShadow = true;
        hipJoint.add(thigh);

        // Knee joint
        const kneeJoint = new THREE.Group();
        kneeJoint.position.y = -thighLen;
        hipJoint.add(kneeJoint);

        // Knee sphere
        const kneeGeo = new THREE.SphereGeometry(limbR * 1.15, 6, 6);
        const knee = new THREE.Mesh(kneeGeo, skinMat);
        kneeJoint.add(knee);

        // Shin
        const shGeo = new THREE.CylinderGeometry(limbR * 1.1, limbR * 0.85, shinLen, 8);
        shGeo.translate(0, -shinLen / 2, 0);
        const shin = new THREE.Mesh(shGeo, skinMat);
        shin.castShadow = true;
        kneeJoint.add(shin);

        // Sock (top of shoe area)
        const sockGeo = new THREE.CylinderGeometry(limbR * 0.95, limbR * 1.0, shinLen * 0.15, 8);
        const sock = new THREE.Mesh(sockGeo, sockMat);
        sock.position.y = -shinLen * 0.85;
        kneeJoint.add(sock);

        // Ankle / shoe pivot
        const ankleJoint = new THREE.Group();
        ankleJoint.position.y = -shinLen;
        kneeJoint.add(ankleJoint);

        // Shoe (more detailed than a plain box)
        const shoeGroup = new THREE.Group();
        // Sole
        const soleGeo = new THREE.BoxGeometry(limbR * 2.6, 0.1, limbR * 3.8);
        const sole = new THREE.Mesh(soleGeo, new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.8 }));
        sole.position.y = -0.08;
        sole.position.z = 0.08;
        shoeGroup.add(sole);
        // Upper shoe
        const shoeTopGeo = new THREE.BoxGeometry(limbR * 2.4, 0.2, limbR * 3.4);
        const shoeTop = new THREE.Mesh(shoeTopGeo, shoeMat);
        shoeTop.position.y = 0.02;
        shoeTop.position.z = 0.08;
        shoeGroup.add(shoeTop);
        // Toe cap
        const toeCap = new THREE.Mesh(
            new THREE.SphereGeometry(limbR * 1.1, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2),
            shoeMat
        );
        toeCap.rotation.x = Math.PI / 2;
        toeCap.position.set(0, 0.02, limbR * 1.7 + 0.08);
        shoeGroup.add(toeCap);

        ankleJoint.add(shoeGroup);

        legs[label] = { hipJoint, kneeJoint, ankleJoint };
    }

    // === SELECTION RING ===
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 24);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    group.add(ring);

    // === NAME TAG ===
    const nameSprite = createTextSprite(playerData.name.split(' ')[1] || playerData.name, teamColor1);
    nameSprite.position.y = hipY + torsoH + headR * 2 + 0.8;
    nameSprite.scale.set(2.5, 0.7, 1);
    group.add(nameSprite);

    // === STORE SKELETON FOR ANIMATION ===
    group.userData = {
        arms,    // { left: { shoulderJoint, elbowJoint, hand }, right: ... }
        legs,    // { left: { hipJoint, kneeJoint, ankleJoint }, right: ... }
        hipGroup,
        head,
        torso,
        ring,
        heightScale,
        hipY,
        torsoH,
        shoulderY,
        upperArmLen,
        forearmLen,
        thighLen,
        shinLen,
        baseY: 0,
        animTime: Math.random() * 100,
        isJumping: false,
        jumpVelocity: 0,
        playerData: playerData,
    };

    return group;
}

// ── Textures ──

function createNumberTexture(number, color) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = typeof color === 'number' ? `#${color.toString(16).padStart(6, '0')}` : color;
    ctx.font = 'bold 72px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(number.toString(), 64, 64);
    return canvas;
}

function createTextSprite(text, bgColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const colorHex = typeof bgColor === 'number' ? `#${bgColor.toString(16).padStart(6, '0')}` : bgColor;
    ctx.fillStyle = colorHex;
    ctx.globalAlpha = 0.7;
    ctx.fillRect(0, 0, 256, 64);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Arial';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    return new THREE.Sprite(mat);
}

// ── Animation ──

export function animatePlayer(model, state, dt) {
    const d = model.userData;
    if (!d.arms) return; // safety check
    d.animTime += dt;

    const speed = state.speed || 0;
    const isRunning = speed > 0.5;
    const isDribbling = state.hasBall && !state.isShooting;
    const isShooting = state.isShooting;
    const charge = state.shootCharge || 0;

    const { arms, legs } = d;
    const lL = legs.left, lR = legs.right;
    const aL = arms.left, aR = arms.right;

    // --- RUNNING ---
    if (isRunning) {
        const freq = 10 * Math.min(speed / 10, 1.5);
        const amp = 0.75 * Math.min(speed / 8, 1.0); // big visible strides
        const t = d.animTime * freq;

        // Hip joints swing forward/back (rotation around X axis)
        // Positive rotation.x = thigh swings forward (+Z direction)
        const hipSwing = Math.sin(t) * amp;
        lL.hipJoint.rotation.x = hipSwing;
        lR.hipJoint.rotation.x = -hipSwing;

        // Knees bend when leg is behind (back-swing) - visible knee bend
        const lKnee = Math.max(0, -Math.sin(t)) * amp * 1.6;
        const rKnee = Math.max(0, Math.sin(t)) * amp * 1.6;
        lL.kneeJoint.rotation.x = lKnee;
        lR.kneeJoint.rotation.x = rKnee;

        // Ankles counter-rotate to keep feet roughly flat on ground
        lL.ankleJoint.rotation.x = -hipSwing * 0.4 - lKnee * 0.35;
        lR.ankleJoint.rotation.x = hipSwing * 0.4 - rKnee * 0.35;

        // Arms swing opposite to legs (pumping motion)
        if (!isDribbling && !isShooting) {
            aL.shoulderJoint.rotation.x = -hipSwing * 1.0;
            aR.shoulderJoint.rotation.x = hipSwing * 1.0;
            // Elbows bend when arm swings back — visible elbow pump
            aL.elbowJoint.rotation.x = 0.3 + Math.max(0, hipSwing) * 0.9;
            aR.elbowJoint.rotation.x = 0.3 + Math.max(0, -hipSwing) * 0.9;
            // Reset side rotation
            aL.shoulderJoint.rotation.z = 0;
            aR.shoulderJoint.rotation.z = 0;
        }

        // Body bob (visible bounce as they run)
        model.position.y = d.baseY + Math.abs(Math.sin(t)) * 0.12;

        // Lean forward while running
        d.hipGroup.rotation.x = 0.08;
    } else {
        // --- IDLE ---
        const breath = Math.sin(d.animTime * 2);

        // Athletic stance: slight knee bend
        lL.hipJoint.rotation.x = 0.05;
        lR.hipJoint.rotation.x = 0.05;
        lL.kneeJoint.rotation.x = 0.1;
        lR.kneeJoint.rotation.x = 0.1;
        lL.ankleJoint.rotation.x = -0.05;
        lR.ankleJoint.rotation.x = -0.05;

        if (!isDribbling && !isShooting) {
            aL.shoulderJoint.rotation.x = 0.08;
            aR.shoulderJoint.rotation.x = 0.08;
            aL.shoulderJoint.rotation.z = -0.15; // arms slightly out
            aR.shoulderJoint.rotation.z = 0.15;
            aL.elbowJoint.rotation.x = 0.15;
            aR.elbowJoint.rotation.x = 0.15;
        }

        model.position.y = d.baseY + breath * 0.02;
        d.hipGroup.rotation.x = 0.03;
    }

    // --- DRIBBLING ---
    if (isDribbling) {
        const dFreq = 7;
        const dribPhase = Math.sin(d.animTime * dFreq);

        // Right arm dribbles
        aR.shoulderJoint.rotation.x = 0.3 + dribPhase * 0.2;
        aR.shoulderJoint.rotation.z = 0.15;
        aR.elbowJoint.rotation.x = 0.6 + dribPhase * 0.4;

        // Left arm guards/shields
        aL.shoulderJoint.rotation.x = 0.2;
        aL.shoulderJoint.rotation.z = -0.4;
        aL.elbowJoint.rotation.x = 0.8;
    }

    // --- SHOOTING ---
    if (isShooting) {
        const r = charge; // 0→1

        // Shooting arm (right) rises up
        aR.shoulderJoint.rotation.x = -1.2 * r; // raise backward (over head)
        aR.shoulderJoint.rotation.z = 0.1 * r;
        aR.elbowJoint.rotation.x = 0.5 + r * 1.0; // elbow bends then extends

        // Guide hand (left)
        aL.shoulderJoint.rotation.x = -0.8 * r;
        aL.shoulderJoint.rotation.z = -0.2 * r;
        aL.elbowJoint.rotation.x = 0.4 + r * 0.5;

        // Legs coil then extend
        const coil = Math.min(r * 2, 1); // coil in first half
        lL.hipJoint.rotation.x = 0.15 * coil;
        lR.hipJoint.rotation.x = 0.15 * coil;
        lL.kneeJoint.rotation.x = 0.4 * coil;
        lR.kneeJoint.rotation.x = 0.4 * coil;

        d.hipGroup.rotation.x = 0.05;
    } else if (!isDribbling && !isRunning) {
        // Smooth reset of arms/legs handled by idle pose above
    }

    // --- JUMPING ---
    if (d.isJumping) {
        d.jumpVelocity -= 30 * dt;
        d.baseY += d.jumpVelocity * dt;
        if (d.baseY <= 0) {
            d.baseY = 0;
            d.isJumping = false;
            d.jumpVelocity = 0;
        }
        // Tuck legs slightly in air
        if (d.baseY > 0.5) {
            lL.kneeJoint.rotation.x = Math.min(lL.kneeJoint.rotation.x + 0.3, 0.8);
            lR.kneeJoint.rotation.x = Math.min(lR.kneeJoint.rotation.x + 0.3, 0.8);
        }
    }
}

export function playerJump(model, power) {
    const data = model.userData;
    if (!data.isJumping) {
        data.isJumping = true;
        data.jumpVelocity = power || 12;
    }
}

export function setPlayerSelected(model, selected) {
    if (model.userData.ring) model.userData.ring.visible = selected;
}
