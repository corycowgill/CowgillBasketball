// === AI PLAYER BEHAVIOR ===
import * as THREE from 'three';
import { COURT, dist2D, clamp } from './utils.js';

export class AI {
    constructor() {
        this.decisionTimer = {};
        this.targetPositions = {};
    }

    update(players, ball, gameState, dt) {
        const { possession, attackDir, offenseStrategy, defenseStrategy, pace } = gameState;

        for (const p of players) {
            if (p.isHuman) continue; // Skip human-controlled player

            const id = p.id;
            if (!this.decisionTimer[id]) this.decisionTimer[id] = 0;
            this.decisionTimer[id] -= dt;

            const isOnOffense = p.team === possession;
            const hasBall = p.hasBall;

            if (this.decisionTimer[id] <= 0) {
                this.decisionTimer[id] = 0.3 + Math.random() * 0.5; // Decide every 0.3-0.8s
                this._makeDecision(p, players, ball, gameState, isOnOffense, hasBall);
            }

            this._executeBehavior(p, ball, gameState, dt);
        }
    }

    _makeDecision(p, players, ball, gameState, isOnOffense, hasBall) {
        const { attackDir } = gameState;
        const halfL = COURT.LENGTH / 2;

        if (isOnOffense) {
            if (hasBall) {
                this._offenseBallHandler(p, players, gameState);
            } else {
                this._offenseOffBall(p, players, gameState);
            }
        } else {
            this._defenseBehavior(p, players, ball, gameState);
        }
    }

    _offenseBallHandler(p, players, gameState) {
        const { attackDir, offenseStrategy, shotClock } = gameState;
        const halfL = COURT.LENGTH / 2;
        const hoopX = attackDir * (halfL - COURT.BACKBOARD_OFFSET);
        const distToHoop = dist2D(p.x, p.z, hoopX, 0);

        // Decision: shoot, drive, or pass
        const shootSkill = p.stats.shooting / 100;
        const threeSkill = p.stats.three / 100;
        const isThreeRange = distToHoop > COURT.THREE_PT - 2 && distToHoop < COURT.THREE_PT + 5;
        const isMidRange = distToHoop > 8 && distToHoop <= COURT.THREE_PT - 2;
        const isClose = distToHoop <= 8;

        // Shot clock urgency: get more aggressive when shot clock is low
        const urgency = shotClock < 6 ? 2.5 : shotClock < 12 ? 1.4 : 1.0;

        // Check if defended (nearby opponent)
        const opponents = players.filter(t => t.team !== p.team);
        let defended = false;
        for (const opp of opponents) {
            if (dist2D(p.x, p.z, opp.x, opp.z) < 3) { defended = true; break; }
        }
        const openBonus = defended ? 0.7 : 1.3; // Open shots are more likely to be taken

        let shouldShoot = false;

        if (isClose && Math.random() < shootSkill * 0.6 * urgency * openBonus) {
            shouldShoot = true;
        } else if (isMidRange && Math.random() < shootSkill * 0.2 * urgency * openBonus) {
            shouldShoot = true;
        } else if (isThreeRange && offenseStrategy === 'outside' && Math.random() < threeSkill * 0.35 * urgency * openBonus) {
            shouldShoot = true;
        } else if (isThreeRange && Math.random() < threeSkill * 0.15 * urgency * openBonus) {
            shouldShoot = true;
        }

        // Must shoot if shot clock critical and have a reasonable look
        if (shotClock < 4 && distToHoop < 35) {
            shouldShoot = true;
        }

        if (shouldShoot) {
            p.aiAction = 'shoot';
            return;
        }

        // Pass to most open teammate (not random)
        const teammates = players.filter(t => t.team === p.team && t.id !== p.id);
        if (teammates.length > 0 && Math.random() < (p.stats.passing / 100) * 0.45) {
            // Score each teammate by openness (distance to nearest defender) and position
            const scored = teammates.map(t => {
                let minDefDist = 100;
                for (const opp of opponents) {
                    const d = dist2D(t.x, t.z, opp.x, opp.z);
                    if (d < minDefDist) minDefDist = d;
                }
                const tDist = dist2D(t.x, t.z, hoopX, 0);
                return { player: t, score: minDefDist * 2 + (tDist < 20 ? 5 : 0) };
            }).sort((a, b) => b.score - a.score);

            p.aiAction = 'pass';
            p.aiPassTarget = scored[0].player;
            return;
        }

        // Drive to basket
        p.aiAction = 'drive';
        const jitter = (Math.random() - 0.5) * 10;
        this.targetPositions[p.id] = {
            x: hoopX - attackDir * (offenseStrategy === 'inside' ? 5 : 12),
            z: jitter,
        };
    }

    _offenseOffBall(p, players, gameState) {
        const { attackDir, offenseStrategy } = gameState;
        const halfL = COURT.LENGTH / 2;
        const hoopX = attackDir * (halfL - COURT.BACKBOARD_OFFSET);

        p.aiAction = 'move';

        // Position based on strategy and role
        const posIndex = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(p.position);
        const offenseSpots = this._getOffenseSpots(attackDir, offenseStrategy);
        const spot = offenseSpots[posIndex % offenseSpots.length];

        // Add some randomness
        this.targetPositions[p.id] = {
            x: spot.x + (Math.random() - 0.5) * 4,
            z: spot.z + (Math.random() - 0.5) * 4,
        };
    }

    _getOffenseSpots(dir, strategy) {
        const halfL = COURT.LENGTH / 2;
        const hoopX = dir * (halfL - COURT.BACKBOARD_OFFSET);

        if (strategy === 'inside') {
            return [
                { x: hoopX - dir * 18, z: 0 },      // PG top of key
                { x: hoopX - dir * 12, z: -12 },     // SG wing
                { x: hoopX - dir * 12, z: 12 },      // SF wing
                { x: hoopX - dir * 5, z: -5 },       // PF low post
                { x: hoopX - dir * 4, z: 3 },        // C low post
            ];
        } else if (strategy === 'outside') {
            return [
                { x: hoopX - dir * 25, z: 0 },       // PG beyond arc
                { x: hoopX - dir * 22, z: -16 },     // SG corner 3
                { x: hoopX - dir * 22, z: 16 },      // SF corner 3
                { x: hoopX - dir * 20, z: -8 },      // PF wing 3
                { x: hoopX - dir * 8, z: 0 },        // C high post
            ];
        } else if (strategy === 'fastbreak') {
            return [
                { x: hoopX - dir * 15, z: 0 },
                { x: hoopX - dir * 8, z: -15 },
                { x: hoopX - dir * 8, z: 15 },
                { x: hoopX - dir * 5, z: -5 },
                { x: hoopX - dir * 5, z: 5 },
            ];
        }
        // balanced
        return [
            { x: hoopX - dir * 22, z: 0 },
            { x: hoopX - dir * 18, z: -14 },
            { x: hoopX - dir * 18, z: 14 },
            { x: hoopX - dir * 8, z: -6 },
            { x: hoopX - dir * 6, z: 4 },
        ];
    }

    _defenseBehavior(p, players, ball, gameState) {
        const { defenseStrategy, attackDir } = gameState;
        const halfL = COURT.LENGTH / 2;
        const defenseDir = -attackDir;
        const ourHoopX = defenseDir * (halfL - COURT.BACKBOARD_OFFSET);

        p.aiAction = 'defend';

        if (defenseStrategy === 'man') {
            // Find matching opponent
            const opponents = players.filter(t => t.team !== p.team);
            const posIndex = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(p.position);
            const matchup = opponents[posIndex % opponents.length] || opponents[0];

            if (matchup) {
                // Stay between matchup and our hoop
                const mx = matchup.x;
                const mz = matchup.z;
                this.targetPositions[p.id] = {
                    x: mx + (ourHoopX - mx) * 0.2,
                    z: mz * 0.9,
                };

                // Try to steal if very close (reduced from 3 to 2)
                const d = dist2D(p.x, p.z, mx, mz);
                if (d < 2 && matchup.hasBall && Math.random() < p.stats.defense / 1200) {
                    p.aiAction = 'steal';
                }
            }
        } else if (defenseStrategy === 'zone') {
            // Zone positions
            const zones = [
                { x: ourHoopX - defenseDir * 18, z: 0 },
                { x: ourHoopX - defenseDir * 12, z: -10 },
                { x: ourHoopX - defenseDir * 12, z: 10 },
                { x: ourHoopX - defenseDir * 5, z: -7 },
                { x: ourHoopX - defenseDir * 5, z: 7 },
            ];
            const posIndex = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(p.position);
            const zone = zones[posIndex % zones.length];

            // Shift zone toward ball
            const ballBias = 0.15;
            this.targetPositions[p.id] = {
                x: zone.x + (ball.position.x - zone.x) * ballBias,
                z: zone.z + (ball.position.z - zone.z) * ballBias,
            };
        } else {
            // Full court press - guard tightly
            const opponents = players.filter(t => t.team !== p.team);
            const posIndex = ['PG', 'SG', 'SF', 'PF', 'C'].indexOf(p.position);
            const matchup = opponents[posIndex % opponents.length] || opponents[0];
            if (matchup) {
                this.targetPositions[p.id] = { x: matchup.x, z: matchup.z };
                const d = dist2D(p.x, p.z, matchup.x, matchup.z);
                if (d < 2 && matchup.hasBall && Math.random() < p.stats.defense / 900) {
                    p.aiAction = 'steal';
                }
            }
        }
    }

    _executeBehavior(p, ball, gameState, dt) {
        const target = this.targetPositions[p.id];
        if (!target && p.aiAction !== 'shoot' && p.aiAction !== 'steal') return;

        const speedMult = (p.stats.speed / 100) * (gameState.pace === 'fast' ? 1.2 : gameState.pace === 'slow' ? 0.75 : 1.0);

        if (p.aiAction === 'shoot') {
            p.wantsShoot = true;
        } else if (p.aiAction === 'pass') {
            p.wantsPass = true;
        } else if (p.aiAction === 'steal') {
            p.wantsSteal = true;
            if (target) {
                this._moveToward(p, target, speedMult * 1.1, dt);
            }
        } else if (target) {
            this._moveToward(p, target, speedMult, dt);
        }
    }

    _moveToward(p, target, speedMult, dt) {
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist > 1) {
            const speed = 12 * speedMult;
            p.moveX = (dx / dist) * speed * dt;
            p.moveZ = (dz / dist) * speed * dt;
        } else {
            p.moveX = 0;
            p.moveZ = 0;
        }
    }
}
