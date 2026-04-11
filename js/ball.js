// === 3D BASKETBALL ===
import * as THREE from 'three';

export function createBall(scene) {
    const group = new THREE.Group();

    const radius = 0.39; // ~9.4 inches, regulation basketball

    // Ball body
    const ballGeo = new THREE.SphereGeometry(radius, 24, 24);
    const ballCanvas = createBallTexture();
    const ballTex = new THREE.CanvasTexture(ballCanvas);
    const ballMat = new THREE.MeshStandardMaterial({
        map: ballTex,
        roughness: 0.65,
        metalness: 0.05,
        bumpScale: 0.02,
    });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    ball.castShadow = true;
    ball.receiveShadow = true;
    group.add(ball);

    // Shadow on ground
    const shadowGeo = new THREE.CircleGeometry(radius * 1.2, 16);
    const shadowMat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.3,
    });
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;

    // Ball physics state
    group.userData = {
        velocity: new THREE.Vector3(0, 0, 0),
        angularVel: new THREE.Vector3(0, 0, 0),
        radius: radius,
        isHeld: false,
        holder: null,
        isShot: false,
        isFree: false,   // loose ball
        isOutOfBounds: false, // went out of bounds
        lastTouchedBy: null,  // team that last touched ball
        shadow: shadow,
        gravity: -32,     // ft/s^2 (realistic)
        bounciness: 0.65,
        friction: 0.97,
    };

    scene.add(shadow);
    scene.add(group);

    return group;
}

function createBallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Orange base
    const gradient = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, '#e67328');
    gradient.addColorStop(0.3, '#d4631c');
    gradient.addColorStop(0.7, '#c45518');
    gradient.addColorStop(1, '#a84410');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Leather texture (dots)
    for (let i = 0; i < 3000; i++) {
        const x = Math.random() * canvas.width;
        const y = Math.random() * canvas.height;
        ctx.fillStyle = `rgba(${180 + Math.random() * 40}, ${80 + Math.random() * 30}, ${20 + Math.random() * 15}, ${0.1 + Math.random() * 0.15})`;
        ctx.beginPath();
        ctx.arc(x, y, 0.5 + Math.random() * 1.5, 0, Math.PI * 2);
        ctx.fill();
    }

    // Seam lines (black channels)
    ctx.strokeStyle = '#1a0800';
    ctx.lineWidth = 3;

    // Horizontal seam
    ctx.beginPath();
    ctx.moveTo(0, canvas.height / 2);
    ctx.lineTo(canvas.width, canvas.height / 2);
    ctx.stroke();

    // Vertical seam
    ctx.beginPath();
    ctx.moveTo(canvas.width / 4, 0);
    ctx.lineTo(canvas.width / 4, canvas.height);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(canvas.width * 3 / 4, 0);
    ctx.lineTo(canvas.width * 3 / 4, canvas.height);
    ctx.stroke();

    // Curved seams
    ctx.beginPath();
    ctx.moveTo(canvas.width / 4, canvas.height / 2);
    ctx.quadraticCurveTo(canvas.width / 2, canvas.height / 2 - 40, canvas.width * 3 / 4, canvas.height / 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(canvas.width / 4, canvas.height / 2);
    ctx.quadraticCurveTo(canvas.width / 2, canvas.height / 2 + 40, canvas.width * 3 / 4, canvas.height / 2);
    ctx.stroke();

    return canvas;
}

export function updateBallPhysics(ball, dt, hoops) {
    const data = ball.userData;

    if (data.isHeld) return;

    // Apply gravity
    data.velocity.y += data.gravity * dt;

    // Update position
    ball.position.x += data.velocity.x * dt;
    ball.position.y += data.velocity.y * dt;
    ball.position.z += data.velocity.z * dt;

    // Spin the ball
    ball.rotation.x += data.angularVel.x * dt;
    ball.rotation.z += data.angularVel.z * dt;

    // Floor bounce
    if (ball.position.y - data.radius <= 0) {
        ball.position.y = data.radius;
        data.velocity.y = -data.velocity.y * data.bounciness;
        data.velocity.x *= data.friction;
        data.velocity.z *= data.friction;
        data.angularVel.multiplyScalar(0.9);

        if (Math.abs(data.velocity.y) < 0.5) {
            data.velocity.y = 0;
        }
    }

    // Court boundaries - flag out of bounds instead of bouncing back
    const halfL = COURT_HALF_L;
    const halfW = COURT_HALF_W;

    if (ball.position.y < 3) { // Only near ground level
        if (Math.abs(ball.position.x) > halfL || Math.abs(ball.position.z) > halfW) {
            data.isOutOfBounds = true;
        }
    }

    // Keep ball from going way off screen even when OOB
    ball.position.x = Math.max(-halfL - 5, Math.min(halfL + 5, ball.position.x));
    ball.position.z = Math.max(-halfW - 5, Math.min(halfW + 5, ball.position.z));

    // Backboard collision
    if (hoops) {
        for (const hoop of hoops) {
            const rimCenter = hoop.userData.rimCenter;
            // Backboard is 1 ft behind the rim (toward baseline)
            const bbX = rimCenter.x + Math.sign(rimCenter.x) * 1.0;

            // Backboard check — ball must be within the board's width and height
            if (Math.abs(ball.position.z) < 3.5 && ball.position.y > 9 && ball.position.y < 13.5) {
                const dx = ball.position.x - bbX;
                // Ball hit the front face of the backboard (coming from center court side)
                if (Math.abs(dx) < data.radius + 0.12 && Math.sign(dx) !== Math.sign(bbX)) {
                    data.velocity.x *= -0.55;
                    ball.position.x = bbX - Math.sign(bbX) * (data.radius + 0.15);
                    data.velocity.y *= 0.8;
                }
            }

            // Rim collision - only deflect if ball is NOT going through the center
            const distXZ = Math.sqrt(
                (ball.position.x - rimCenter.x) ** 2 +
                (ball.position.z - rimCenter.z) ** 2
            );
            const rimR = hoop.userData.rimRadius;

            if (Math.abs(ball.position.y - rimCenter.y) < 0.4) {
                // Ball is at rim level
                if (distXZ > rimR * 0.55 && distXZ < rimR + data.radius + 0.06) {
                    // Hitting the rim (not going through center)
                    const nx = (ball.position.x - rimCenter.x) / (distXZ || 1);
                    const nz = (ball.position.z - rimCenter.z) / (distXZ || 1);
                    const dot = data.velocity.x * nx + data.velocity.z * nz;

                    // Softer bounce - balls that graze the rim should still have a chance
                    data.velocity.x -= 1.2 * dot * nx;
                    data.velocity.z -= 1.2 * dot * nz;
                    data.velocity.y *= 0.65;
                    data.velocity.x *= 0.8;
                    data.velocity.z *= 0.8;
                }
            }
        }
    }

    // Update shadow
    data.shadow.position.x = ball.position.x;
    data.shadow.position.z = ball.position.z;
    data.shadow.position.y = 0.02;
    const shadowScale = Math.max(0.3, 1 - ball.position.y / 20);
    data.shadow.scale.set(shadowScale, shadowScale, 1);
    data.shadow.material.opacity = 0.3 * shadowScale;

    // Air friction
    data.velocity.multiplyScalar(0.999);

    return data;
}

// Court dimensions used by ball physics (avoids circular import)
const COURT_HALF_L = 47; // COURT.LENGTH / 2
const COURT_HALF_W = 25; // COURT.WIDTH / 2

export function checkScore(ball, hoops) {
    const data = ball.userData;
    if (!data.isShot) return null;

    for (const hoop of hoops) {
        const rimCenter = hoop.userData.rimCenter;
        const rimR = hoop.userData.rimRadius;

        // Ball must be going down and near rim height
        // More generous detection window: within 0.8 of rim height (was 0.6)
        if (data.velocity.y < 0 && Math.abs(ball.position.y - rimCenter.y) < 0.8) {
            const dist = Math.sqrt(
                (ball.position.x - rimCenter.x) ** 2 +
                (ball.position.z - rimCenter.z) ** 2
            );

            // SCORE if ball passes through the rim opening
            // Rim radius is 0.75, ball radius is 0.39
            // Real rim is 18" diameter, ball is 9.4" - ball fits with room to spare
            // Use full rim radius for detection (was rimR * 0.75 = too tight)
            if (dist < rimR) {
                data.isShot = false;
                data.isFree = true;
                // Let ball fall through
                data.velocity.x *= 0.3;
                data.velocity.z *= 0.3;
                return hoop.userData.side;
            }
        }
    }

    // Ball is on ground = no longer a shot
    if (ball.position.y <= data.radius + 0.5 && data.velocity.y <= 0) {
        data.isShot = false;
        data.isFree = true;
    }

    return null;
}
