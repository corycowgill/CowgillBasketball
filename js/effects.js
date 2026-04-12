// === VISUAL EFFECTS SYSTEM ===
// Particle bursts, screen flash, score popups — all using Three.js

import * as THREE from 'three';

export class EffectsManager {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
        this.flashOverlay = null;
        this.ballTrail = null;   // trail object that follows the ball
        this.trailPoints = [];
    }

    update(dt, ballPos) {
        // Update all active particle systems
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const ps = this.particles[i];
            ps.age += dt;
            if (ps.age > ps.lifetime) {
                this.scene.remove(ps.group);
                this.particles.splice(i, 1);
                continue;
            }
            const t = ps.age / ps.lifetime;
            for (const p of ps.items) {
                p.mesh.position.add(p.vel.clone().multiplyScalar(dt));
                p.vel.y -= 15 * dt;
                p.mesh.material.opacity = 1 - t;
                p.mesh.scale.multiplyScalar(0.98);
            }
        }

        // Update ball trail
        if (this.trailActive && ballPos) {
            this.trailPoints.push(ballPos.clone());
            if (this.trailPoints.length > 20) this.trailPoints.shift();
            this._rebuildTrail();
        }
    }

    startBallTrail() {
        this.trailActive = true;
        this.trailPoints = [];
        if (!this.ballTrail) {
            const geo = new THREE.BufferGeometry();
            geo.setFromPoints([]);
            const mat = new THREE.LineBasicMaterial({ color: 0xffaa33, transparent: true, opacity: 0.6, linewidth: 3 });
            this.ballTrail = new THREE.Line(geo, mat);
            this.scene.add(this.ballTrail);
        }
    }

    stopBallTrail() {
        this.trailActive = false;
        if (this.ballTrail) {
            this.ballTrail.geometry.setFromPoints([]);
        }
    }

    _rebuildTrail() {
        if (this.ballTrail && this.trailPoints.length >= 2) {
            this.ballTrail.geometry.setFromPoints(this.trailPoints);
            this.ballTrail.geometry.attributes.position.needsUpdate = true;
        }
    }

    /** Burst of colored particles at a world position */
    particleBurst(x, y, z, color, count) {
        const group = new THREE.Group();
        const items = [];

        for (let i = 0; i < (count || 20); i++) {
            const size = 0.1 + Math.random() * 0.2;
            const geo = new THREE.BoxGeometry(size, size, size);
            const mat = new THREE.MeshBasicMaterial({
                color: color || 0xffd700,
                transparent: true,
                opacity: 1,
            });
            const mesh = new THREE.Mesh(geo, mat);
            mesh.position.set(x, y, z);

            const speed = 5 + Math.random() * 10;
            const angle = Math.random() * Math.PI * 2;
            const elev = Math.random() * Math.PI * 0.6;
            const vel = new THREE.Vector3(
                Math.cos(angle) * Math.sin(elev) * speed,
                Math.cos(elev) * speed + 5,
                Math.sin(angle) * Math.sin(elev) * speed
            );

            group.add(mesh);
            items.push({ mesh, vel });
        }

        this.scene.add(group);
        this.particles.push({ group, items, age: 0, lifetime: 1.5 });
    }

    /** Score celebration — particles at the hoop */
    scoreEffect(hoopX, hoopY, hoopZ, points) {
        const color = points === 3 ? 0xffd700 : 0x4ade80;
        const count = points === 3 ? 35 : 20;
        this.particleBurst(hoopX, hoopY, hoopZ, color, count);

        // Extra sparkle for 3-pointers
        if (points === 3) {
            setTimeout(() => this.particleBurst(hoopX, hoopY + 1, hoopZ, 0xff6b35, 15), 150);
        }
    }

    /** Dunk impact — ground particles + flash */
    dunkEffect(x, y, z) {
        this.particleBurst(x, y, z, 0xff4400, 25);
        this.screenFlash(0xff4400, 0.15);
    }

    /** Brief screen-edge flash (CSS overlay) */
    screenFlash(color, duration) {
        let el = document.getElementById('screen-flash');
        if (!el) {
            el = document.createElement('div');
            el.id = 'screen-flash';
            el.style.cssText = `
                position:fixed;top:0;left:0;width:100%;height:100%;
                pointer-events:none;z-index:45;opacity:0;
                transition:opacity 0.05s;
            `;
            document.body.appendChild(el);
        }
        const hex = typeof color === 'number' ? '#' + color.toString(16).padStart(6, '0') : color;
        el.style.background = `radial-gradient(ellipse at center, ${hex}33 0%, transparent 70%)`;
        el.style.opacity = '1';
        setTimeout(() => { el.style.opacity = '0'; }, (duration || 0.15) * 1000);
    }

    /** Big score announcement text (fades in then out) */
    scoreAnnouncement(text, color) {
        let el = document.getElementById('score-announcement');
        if (!el) {
            el = document.createElement('div');
            el.id = 'score-announcement';
            el.style.cssText = `
                position:fixed;top:22%;left:50%;transform:translate(-50%,-50%) scale(0.5);
                font-size:3rem;font-weight:900;letter-spacing:6px;
                text-transform:uppercase;pointer-events:none;z-index:55;
                opacity:0;transition:all 0.3s cubic-bezier(0.16,1,0.3,1);
                text-shadow:0 4px 20px rgba(0,0,0,0.8);
            `;
            document.body.appendChild(el);
        }
        el.textContent = text;
        el.style.color = color || '#ffd700';
        el.style.opacity = '1';
        el.style.transform = 'translate(-50%,-50%) scale(1)';

        clearTimeout(this._announceTimer);
        this._announceTimer = setTimeout(() => {
            el.style.opacity = '0';
            el.style.transform = 'translate(-50%,-50%) scale(1.3)';
        }, 1500);
    }

    cleanup() {
        for (const ps of this.particles) {
            this.scene.remove(ps.group);
        }
        this.particles = [];
        if (this.ballTrail) {
            this.scene.remove(this.ballTrail);
            this.ballTrail = null;
        }
        this.trailPoints = [];
        this.trailActive = false;
    }
}
