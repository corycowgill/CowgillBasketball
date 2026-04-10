// === 3D PROCEDURAL PLAYER MODEL ===
import * as THREE from 'three';

const SKIN_TONES = [0xf5d6b8, 0xd4a574, 0xc68642, 0x8d5524, 0x6b3a24, 0x4a2511];

export function createPlayerModel(playerData, teamColor1, teamColor2) {
    const group = new THREE.Group();

    // Scale based on height (inches -> game units)
    const baseHeight = 6.0; // 6 feet = base
    const heightScale = (playerData.height / 72) * baseHeight;
    const bulkScale = 0.85 + (playerData.position === 'C' ? 0.25 : playerData.position === 'PF' ? 0.15 : 0);

    const skinColor = SKIN_TONES[Math.floor(Math.random() * SKIN_TONES.length)];
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.7 });
    const jerseyMat = new THREE.MeshStandardMaterial({ color: teamColor1, roughness: 0.6 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: teamColor2 || teamColor1, roughness: 0.6 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 });

    // Body proportions
    const torsoH = heightScale * 0.3;
    const torsoW = bulkScale * 0.8;
    const torsoD = bulkScale * 0.45;
    const legH = heightScale * 0.35;
    const armH = heightScale * 0.28;
    const headR = 0.4;
    const limbW = 0.15 * bulkScale;

    // --- Torso (Jersey) ---
    const torsoGeo = new THREE.BoxGeometry(torsoW, torsoH, torsoD);
    const torso = new THREE.Mesh(torsoGeo, jerseyMat);
    torso.position.y = legH + torsoH / 2;
    torso.castShadow = true;
    group.add(torso);

    // Jersey number
    const numberCanvas = createNumberTexture(playerData.number, teamColor2 || '#ffffff');
    const numberTex = new THREE.CanvasTexture(numberCanvas);
    const numberMat = new THREE.MeshBasicMaterial({ map: numberTex, transparent: true });
    const numberGeo = new THREE.PlaneGeometry(torsoW * 0.7, torsoH * 0.5);
    const numberMesh = new THREE.Mesh(numberGeo, numberMat);
    numberMesh.position.set(0, legH + torsoH / 2 + 0.05, torsoD / 2 + 0.01);
    group.add(numberMesh);
    // Back number
    const numberBack = new THREE.Mesh(numberGeo, numberMat);
    numberBack.position.set(0, legH + torsoH / 2 + 0.05, -torsoD / 2 - 0.01);
    numberBack.rotation.y = Math.PI;
    group.add(numberBack);

    // --- Head ---
    const headGeo = new THREE.SphereGeometry(headR, 12, 10);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = legH + torsoH + headR * 0.8;
    head.castShadow = true;
    group.add(head);

    // Hair (random style)
    const hairStyle = Math.floor(Math.random() * 4);
    if (hairStyle === 0) {
        // Short flat top
        const hairGeo = new THREE.BoxGeometry(headR * 1.6, headR * 0.4, headR * 1.6);
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = head.position.y + headR * 0.7;
        group.add(hair);
    } else if (hairStyle === 1) {
        // Mohawk
        const hairGeo = new THREE.BoxGeometry(headR * 0.3, headR * 0.6, headR * 1.5);
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = head.position.y + headR * 0.6;
        group.add(hair);
    } else if (hairStyle === 2) {
        // Full hair
        const hairGeo = new THREE.SphereGeometry(headR * 1.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2);
        const hair = new THREE.Mesh(hairGeo, hairMat);
        hair.position.y = head.position.y + headR * 0.1;
        group.add(hair);
    }
    // Style 3 = bald

    // Eyes (simple dots)
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const eyeGeo = new THREE.SphereGeometry(0.05, 6, 6);
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-0.12, head.position.y + 0.05, headR * 0.85);
    group.add(eyeL);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    group.add(eyeR);

    // --- Arms ---
    const armParts = { left: [], right: [] };
    for (const side of [-1, 1]) {
        const label = side === -1 ? 'left' : 'right';

        // Upper arm (jersey color)
        const upperGeo = new THREE.CylinderGeometry(limbW, limbW * 0.9, armH * 0.5, 8);
        const upper = new THREE.Mesh(upperGeo, jerseyMat);
        upper.position.set(side * (torsoW / 2 + limbW * 0.5), legH + torsoH - armH * 0.25, 0);
        upper.castShadow = true;
        group.add(upper);

        // Lower arm (skin)
        const lowerGeo = new THREE.CylinderGeometry(limbW * 0.85, limbW * 0.75, armH * 0.5, 8);
        const lower = new THREE.Mesh(lowerGeo, skinMat);
        lower.position.set(side * (torsoW / 2 + limbW * 0.5), legH + torsoH - armH * 0.75, 0);
        lower.castShadow = true;
        group.add(lower);

        // Hand
        const handGeo = new THREE.SphereGeometry(limbW * 0.9, 6, 6);
        const hand = new THREE.Mesh(handGeo, skinMat);
        hand.position.set(side * (torsoW / 2 + limbW * 0.5), legH + torsoH - armH, 0);
        group.add(hand);

        armParts[label] = { upper, lower, hand };
    }

    // --- Legs ---
    const legParts = { left: [], right: [] };
    for (const side of [-1, 1]) {
        const label = side === -1 ? 'left' : 'right';

        // Upper leg (shorts)
        const upperGeo = new THREE.CylinderGeometry(limbW * 1.3, limbW * 1.1, legH * 0.45, 8);
        const upper = new THREE.Mesh(upperGeo, shortsMat);
        upper.position.set(side * torsoW * 0.25, legH * 0.75, 0);
        upper.castShadow = true;
        group.add(upper);

        // Lower leg (skin)
        const lowerGeo = new THREE.CylinderGeometry(limbW * 1.0, limbW * 0.85, legH * 0.45, 8);
        const lower = new THREE.Mesh(lowerGeo, skinMat);
        lower.position.set(side * torsoW * 0.25, legH * 0.3, 0);
        lower.castShadow = true;
        group.add(lower);

        // Shoe
        const shoeGeo = new THREE.BoxGeometry(limbW * 2.2, 0.2, limbW * 3.2);
        const shoe = new THREE.Mesh(shoeGeo, shoeMat);
        shoe.position.set(side * torsoW * 0.25, 0.1, 0.15);
        shoe.castShadow = true;
        group.add(shoe);

        legParts[label] = { upper, lower, shoe };
    }

    // --- Selection ring (shown for active player) ---
    const ringGeo = new THREE.RingGeometry(0.8, 1.0, 24);
    const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd700,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    ring.visible = false;
    group.add(ring);

    // Store references for animation
    group.userData = {
        armParts,
        legParts,
        head,
        torso,
        ring,
        heightScale,
        baseY: 0,
        animTime: Math.random() * 100,
        isJumping: false,
        jumpVelocity: 0,
        playerData: playerData,
    };

    // Position tag (floating name)
    const nameSprite = createTextSprite(playerData.name.split(' ')[1] || playerData.name, teamColor1);
    nameSprite.position.y = legH + torsoH + headR * 2 + 0.5;
    nameSprite.scale.set(2.5, 0.7, 1);
    group.add(nameSprite);

    return group;
}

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

export function animatePlayer(model, state, dt) {
    const data = model.userData;
    data.animTime += dt;

    const { armParts, legParts } = data;
    const speed = state.speed || 0;
    const isRunning = speed > 0.5;
    const isDribbling = state.hasBall && !state.isShooting;
    const isShooting = state.isShooting;

    // Running animation
    if (isRunning) {
        const freq = 8 * Math.min(speed / 10, 1.5);
        const amp = 0.3 * Math.min(speed / 8, 1);

        // Leg swing
        const legSwing = Math.sin(data.animTime * freq) * amp;
        legParts.left.upper.position.z = 0 + legSwing * 1.5;
        legParts.right.upper.position.z = 0 - legSwing * 1.5;
        legParts.left.lower.position.z = 0 + legSwing * 1.0;
        legParts.right.lower.position.z = 0 - legSwing * 1.0;
        legParts.left.shoe.position.z = 0.15 + legSwing * 0.8;
        legParts.right.shoe.position.z = 0.15 - legSwing * 0.8;

        // Arm swing (opposite to legs)
        if (!isDribbling && !isShooting) {
            armParts.left.upper.position.z = 0 - legSwing * 1.2;
            armParts.left.lower.position.z = 0 - legSwing * 0.8;
            armParts.left.hand.position.z = 0 - legSwing * 0.6;
            armParts.right.upper.position.z = 0 + legSwing * 1.2;
            armParts.right.lower.position.z = 0 + legSwing * 0.8;
            armParts.right.hand.position.z = 0 + legSwing * 0.6;
        }

        // Subtle body bob
        model.position.y = data.baseY + Math.abs(Math.sin(data.animTime * freq)) * 0.1;
    } else {
        // Idle - reset legs
        legParts.left.upper.position.z = 0;
        legParts.right.upper.position.z = 0;
        legParts.left.lower.position.z = 0;
        legParts.right.lower.position.z = 0;
        legParts.left.shoe.position.z = 0.15;
        legParts.right.shoe.position.z = 0.15;

        // Idle breathing
        const breath = Math.sin(data.animTime * 2) * 0.03;
        model.position.y = data.baseY + breath;
    }

    // Dribbling arm animation
    if (isDribbling) {
        const dribFreq = 6;
        const dribble = Math.sin(data.animTime * dribFreq) * 0.5;
        // Right hand dribbles
        armParts.right.upper.position.z = 0.3;
        armParts.right.lower.position.z = 0.3;
        armParts.right.hand.position.y = data.heightScale * 0.35 + dribble * 0.5;
        armParts.right.hand.position.z = 0.5;

        // Left arm natural
        armParts.left.upper.position.z = 0;
        armParts.left.lower.position.z = 0;
    }

    // Shooting animation
    if (isShooting) {
        const shootPhase = state.shootCharge || 0; // 0-1
        // Raise arms up
        const raise = shootPhase;
        armParts.right.upper.position.y = data.heightScale * 0.62 + raise * 1.5;
        armParts.right.upper.position.z = raise * 0.8;
        armParts.right.lower.position.y = data.heightScale * 0.62 + raise * 2.2;
        armParts.right.lower.position.z = raise * 0.4;
        armParts.right.hand.position.y = data.heightScale * 0.62 + raise * 2.8;
        armParts.right.hand.position.z = raise * 0.2;

        armParts.left.upper.position.y = data.heightScale * 0.62 + raise * 1.0;
        armParts.left.upper.position.z = raise * 0.5;
        armParts.left.lower.position.y = data.heightScale * 0.62 + raise * 1.5;
        armParts.left.lower.position.z = raise * 0.3;
    } else if (!isDribbling) {
        // Reset arms
        const resetSpeed = 5 * dt;
        for (const side of ['left', 'right']) {
            const baseY = data.heightScale * 0.62;
            armParts[side].upper.position.y += (baseY - armParts[side].upper.position.y) * resetSpeed;
            armParts[side].lower.position.y += (baseY - 0.3 - armParts[side].lower.position.y) * resetSpeed;
            armParts[side].hand.position.y += (baseY - 0.6 - armParts[side].hand.position.y) * resetSpeed;
        }
    }

    // Jumping
    if (data.isJumping) {
        data.jumpVelocity -= 30 * dt;
        data.baseY += data.jumpVelocity * dt;
        if (data.baseY <= 0) {
            data.baseY = 0;
            data.isJumping = false;
            data.jumpVelocity = 0;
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
    model.userData.ring.visible = selected;
}
