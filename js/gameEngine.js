// === GAME ENGINE - Core basketball game orchestrator ===
import * as THREE from 'three';
import { COURT, dist2D, clamp, formatTime } from './utils.js';
import { CONFIG } from './config.js';
import { EventBus, EVENTS } from './events.js';
import { createCourt } from './court.js';
import { createHoop } from './hoop.js';
import { createBall, updateBallPhysics, checkScore } from './ball.js';
import { createPlayerModel, animatePlayer, playerJump, setPlayerSelected } from './player.js';
import { Controls } from './controls.js';
import { AI } from './ai.js';

export class GameEngine {
    constructor(canvas) {
        this.canvas = canvas;
        this.events = new EventBus();
        this.controls = new Controls();
        this.ai = new AI();

        // Rendering
        this.scene = null;
        this.camera = null;
        this.renderer = null;

        // Game objects
        this.players = [];
        this.ball = null;
        this.hoops = [];

        // Game state
        this.isRunning = false;
        this.isPaused = false;
        this.gameState = null;

        // Shot state
        this.shotCharge = 0;
        this.isShooting = false;
        this.shotReleased = false;
        this._lastShotDist = 0;
        this._lastShooterTeam = null;

        // Legacy callback bridge — main.js can still set these, EventBus also works
        this.onScoreCallback = null;
        this.onClockCallback = null;
        this.onGameOverCallback = null;
        this.onQuarterEndCallback = null;
        this.onShotClockCallback = null;
        this.onShotMeterCallback = null;
        this.onShotFeedbackCallback = null;

        this._initThree();
    }

    _initThree() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0a1a);
        this.scene.fog = new THREE.Fog(0x0a0a1a, 60, 110);

        this.camera = new THREE.PerspectiveCamera(CONFIG.CAM_FOV, window.innerWidth / window.innerHeight, 0.1, 200);
        this.camera.position.set(0, CONFIG.CAM_HEIGHT_BASE, CONFIG.CAM_DEPTH);
        this.camera.lookAt(0, CONFIG.CAM_LOOK_Y, 0);

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: true,
            powerPreference: 'high-performance',
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;

        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });
    }

    startGame(homeTeam, awayTeam, strategy) {
        // Clear old scene objects
        this._clearScene();

        this.gameState = {
            homeTeam, awayTeam,
            homeScore: 0, awayScore: 0,
            quarter: 1,
            maxQuarters: CONFIG.QUARTERS,
            quarterTime: CONFIG.QUARTER_LENGTH,
            clock: CONFIG.QUARTER_LENGTH,
            shotClock: CONFIG.SHOT_CLOCK,
            possession: 'home',
            attackDir: 1,
            isPlaying: true,
            lastScorer: null,
            offenseStrategy: strategy?.offense || 'balanced',
            defenseStrategy: strategy?.defense || 'man',
            pace: strategy?.pace || 'normal',
            inbound: true,
            inboundTimer: CONFIG.INBOUND_DELAY,
            justScored: false,
            justScoredTimer: 0,
            homeFouls: 0, awayFouls: 0,
            homeQuarterFouls: 0, awayQuarterFouls: 0,
            ballCrossedHalf: false,
            fastBreakTimer: 0,
        };

        // Build court
        createCourt(this.scene);

        // Build hoops
        this.hoops = [
            createHoop(this.scene, 'left'),
            createHoop(this.scene, 'right'),
        ];

        // Build ball
        this.ball = createBall(this.scene);
        this.ball.position.set(0, 3, 0);

        // Build players
        this._createPlayers(homeTeam, awayTeam);

        // Set initial possession
        this._setupPossession('home', 1);

        // Show touch controls on mobile
        this.controls.showTouchControls(this.controls.isMobile);

        // Start
        this.isRunning = true;
        this.isPaused = false;
        this.shotCharge = 0;
        this.isShooting = false;
    }

    _clearScene() {
        const dispose = (obj) => {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
                else obj.material.dispose();
            }
            if (obj.children) {
                [...obj.children].forEach(dispose);
            }
        };
        while (this.scene.children.length > 0) {
            const child = this.scene.children[0];
            dispose(child);
            this.scene.remove(child);
        }
        this.players = [];
        this.playerModels = [];
        this.hoops = [];
    }

    _createPlayers(homeTeam, awayTeam) {
        const homeColor1 = parseInt(homeTeam.color1.replace('#', ''), 16);
        const homeColor2 = parseInt(homeTeam.color2.replace('#', ''), 16);
        const awayColor1 = parseInt(awayTeam.color1.replace('#', ''), 16);
        const awayColor2 = parseInt(awayTeam.color2.replace('#', ''), 16);

        const starters = ['PG', 'SG', 'SF', 'PF', 'C'];

        // Home team (human controlled)
        for (let i = 0; i < 5; i++) {
            const pd = homeTeam.starters?.[i] || homeTeam.roster[i];
            const model = createPlayerModel(pd, homeColor1, homeColor2);
            this.scene.add(model);
            this.playerModels.push(model);

            this.players.push({
                id: pd.id,
                name: pd.name,
                position: pd.position || starters[i],
                team: 'home',
                stats: pd.stats,
                model: model,
                x: 0, z: 0,
                moveX: 0, moveZ: 0,
                hasBall: false,
                isHuman: i === 0,
                isControlled: i === 0,
                aiAction: 'idle',
                aiPassTarget: null,
                wantsShoot: false,
                wantsPass: false,
                wantsSteal: false,
                facing: 1,
                // Game stats tracking
                gameStats: {
                    points: 0,
                    fgMade: 0, fgAttempted: 0,
                    threePtMade: 0, threePtAttempted: 0,
                    rebounds: 0,
                    assists: 0,
                    steals: 0,
                    blocks: 0,
                    turnovers: 0,
                },
                lastPassBy: null, // for assist tracking
                stamina: CONFIG.STAMINA_MAX,
            });
        }

        // Away team (AI)
        for (let i = 0; i < 5; i++) {
            const pd = awayTeam.starters?.[i] || awayTeam.roster[i];
            const model = createPlayerModel(pd, awayColor1, awayColor2);
            this.scene.add(model);
            this.playerModels.push(model);

            this.players.push({
                id: pd.id,
                name: pd.name,
                position: pd.position || starters[i],
                team: 'away',
                stats: pd.stats,
                model: model,
                x: 0, z: 0,
                moveX: 0, moveZ: 0,
                hasBall: false,
                isHuman: false,
                isControlled: false,
                aiAction: 'idle',
                aiPassTarget: null,
                wantsShoot: false,
                wantsPass: false,
                wantsSteal: false,
                facing: -1,
                gameStats: {
                    points: 0,
                    fgMade: 0, fgAttempted: 0,
                    threePtMade: 0, threePtAttempted: 0,
                    rebounds: 0,
                    assists: 0,
                    steals: 0,
                    blocks: 0,
                    turnovers: 0,
                },
                lastPassBy: null,
                stamina: CONFIG.STAMINA_MAX,
            });
        }

        // Initial positions
        this._positionPlayersForTipoff();
    }

    _positionPlayersForTipoff() {
        const positions = [
            { x: -8, z: -8 }, { x: -8, z: 8 }, { x: -15, z: 0 }, { x: -5, z: -14 }, { x: -2, z: 2 },
            { x: 8, z: -8 }, { x: 8, z: 8 }, { x: 15, z: 0 }, { x: 5, z: -14 }, { x: 2, z: -2 },
        ];
        for (let i = 0; i < this.players.length; i++) {
            const p = this.players[i];
            const pos = positions[i];
            p.x = pos.x;
            p.z = pos.z;
            p.model.position.set(p.x, 0, p.z);
        }
    }

    _setupPossession(team, attackDir) {
        this.gameState.possession = team;
        this.gameState.attackDir = attackDir;
        this.gameState.shotClock = CONFIG.SHOT_CLOCK;
        this.gameState.inbound = true;
        this.gameState.inboundTimer = CONFIG.INBOUND_DELAY;
        this.gameState.ballCrossedHalf = false;

        // Give ball to point guard of possessing team
        const pg = this.players.find(p => p.team === team && p.position === 'PG')
            || this.players.find(p => p.team === team);
        if (pg) {
            this._giveBall(pg);
        }

        // Position teams for inbound from the baseline
        this._positionForInbound(team, attackDir);
    }

    /**
     * After a made basket the inbounder stands behind the baseline of the
     * basket that was scored on.  After out-of-bounds / violations the
     * inbounder stands at the nearest sideline spot.  For simplicity we
     * always use a baseline inbound from the offensive end.
     */
    _positionForInbound(team, attackDir) {
        const dir = attackDir;
        const halfL = COURT.LENGTH / 2;
        const halfW = COURT.WIDTH / 2;

        // Inbounder at the baseline of the OFFENSIVE end
        const baselineX = -dir * halfL; // behind their own baseline

        const offensePlayers = this.players.filter(p => p.team === team);
        const defensePlayers = this.players.filter(p => p.team !== team);

        // Inbounder (player with ball) at baseline
        offensePlayers.forEach((p, idx) => {
            if (p.hasBall) {
                // Inbounder stands just behind the baseline, centred
                p.x = baselineX;
                p.z = 0;
            } else {
                // Teammates spread across the near half
                const spots = [
                    { x: -dir * 15, z: -8 },
                    { x: -dir * 10, z: 8 },
                    { x: -dir * 20, z: 0 },
                    { x: -dir * 8, z: -15 },
                ];
                const spot = spots[idx % spots.length];
                p.x = spot.x;
                p.z = spot.z;
            }
            p.model.position.set(p.x, 0, p.z);
        });

        // Defence positions relative to offence
        defensePlayers.forEach((p, idx) => {
            const spots = [
                { x: dir * 8, z: -6 },
                { x: dir * 8, z: 6 },
                { x: dir * 15, z: 0 },
                { x: dir * 5, z: -14 },
                { x: dir * 12, z: 12 },
            ];
            const spot = spots[idx % spots.length];
            p.x = spot.x;
            p.z = spot.z;
            p.model.position.set(p.x, 0, p.z);
        });
    }

    _giveBall(player) {
        // Remove ball from everyone
        this.players.forEach(p => p.hasBall = false);
        player.hasBall = true;
        this.ball.userData.isHeld = true;
        this.ball.userData.holder = player;
        this.ball.userData.isShot = false;
        this.ball.userData.isFree = false;
        this.ball.userData.isOutOfBounds = false;
        this.ball.userData.lastTouchedBy = player.team;
        this.ball.userData.velocity.set(0, 0, 0);
    }

    update(dt) {
        if (!this.isRunning || this.isPaused) return;

        const gs = this.gameState;
        if (!gs || !gs.isPlaying) return;

        // Cap dt
        dt = Math.min(dt, 0.05);

        // Update controls
        this.controls.update();

        // Inbound delay
        if (gs.inbound) {
            gs.inboundTimer -= dt;
            if (gs.inboundTimer <= 0) {
                gs.inbound = false;
            }
            this._updateBallPosition();
            this._updateCamera(dt);
            this.renderer.render(this.scene, this.camera);
            return;
        }

        // Just scored celebration delay
        if (gs.justScored) {
            gs.justScoredTimer -= dt;
            if (gs.justScoredTimer <= 0) {
                gs.justScored = false;
                // Switch possession
                const newTeam = gs.lastScorer === 'home' ? 'away' : 'home';
                const newDir = newTeam === 'home' ? 1 : -1;
                this._setupPossession(newTeam, newDir);
            }
            this._updateBallPosition();
            this._updateModels(dt);
            this._updateCamera(dt);
            this.renderer.render(this.scene, this.camera);
            return;
        }

        // Game clock
        gs.clock -= dt;
        if (gs.clock <= 0) {
            gs.clock = 0;
            this._endQuarter();
            return;
        }

        // Shot clock
        gs.shotClock -= dt;
        if (gs.shotClock <= 0) {
            gs.shotClock = 0;
            this._shotClockViolation();
            return;
        }

        // Fast break timer
        if (gs.fastBreakTimer > 0) gs.fastBreakTimer -= dt;

        // --- Human input ---
        this._handleHumanInput(dt);

        // --- AI ---
        this.ai.update(this.players, this.ball, {
            possession: gs.possession,
            attackDir: gs.attackDir,
            offenseStrategy: gs.fastBreakTimer > 0 ? 'fastbreak' : gs.offenseStrategy,
            defenseStrategy: gs.defenseStrategy,
            pace: gs.fastBreakTimer > 0 ? 'fast' : gs.pace,
            shotClock: gs.shotClock,
        }, dt);

        // --- Process AI actions ---
        this._processAIActions(dt);

        // --- Move players ---
        this._movePlayers(dt);

        // --- Ball physics ---
        this._updateBallPosition();
        if (!this.ball.userData.isHeld) {
            updateBallPhysics(this.ball, dt, this.hoops);
        }

        // --- Shot charge ---
        if (this.isShooting) {
            this.shotCharge += dt * CONFIG.SHOT_CHARGE_RATE;
            if (this.shotCharge > 1) this.shotCharge = 1;
        }

        // --- Check scoring ---
        const scoredSide = checkScore(this.ball, this.hoops);
        if (scoredSide) {
            this._handleScore(scoredSide);
        }

        // --- Out of bounds check (before pickup so OOB ball isn't grabbed) ---
        this._checkOutOfBounds();

        // --- Loose ball pickup ---
        if (this.ball.userData.isFree && !this.ball.userData.isShot && !this.ball.userData.isOutOfBounds) {
            this._checkBallPickup();
        }

        // --- Backcourt violation check ---
        this._checkBackcourt();

        // --- Update visuals ---
        this._updateModels(dt);
        this._updateSelectionRings();
        this._updateCamera(dt);

        // --- Callbacks ---
        if (this.onClockCallback) {
            this.onClockCallback(formatTime(gs.clock), `Q${gs.quarter}`, Math.ceil(gs.shotClock));
        }
        if (this.onShotClockCallback) {
            this.onShotClockCallback(Math.ceil(gs.shotClock));
        }

        // Render
        this.renderer.render(this.scene, this.camera);
    }

    _handleHumanInput(dt) {
        const ctrl = this.controls;
        const activePlayer = this.players.find(p => p.isControlled);
        if (!activePlayer) return;

        // --- Stamina ---
        if (!activePlayer.stamina && activePlayer.stamina !== 0) activePlayer.stamina = CONFIG.STAMINA_MAX;
        const isSprinting = ctrl.actions.sprint && activePlayer.stamina > 5;
        if (isSprinting) {
            activePlayer.stamina = Math.max(0, activePlayer.stamina - CONFIG.STAMINA_DRAIN_SPRINT * dt);
        } else {
            const isMoving = Math.abs(ctrl.move.x) > 0.1 || Math.abs(ctrl.move.z) > 0.1;
            activePlayer.stamina = Math.min(CONFIG.STAMINA_MAX,
                activePlayer.stamina + (isMoving ? CONFIG.STAMINA_RECOVER_MOVING : CONFIG.STAMINA_RECOVER_IDLE) * dt);
        }

        // --- Movement ---
        const baseSpeed = isSprinting ? CONFIG.SPRINT_SPEED : CONFIG.BASE_SPEED;
        const staminaMult = activePlayer.stamina < CONFIG.LOW_STAMINA_THRESHOLD ? CONFIG.LOW_STAMINA_PENALTY : 1.0;
        const speedMult = (activePlayer.stats.speed / CONFIG.SPEED_STAT_DIVISOR) * staminaMult;

        // Defensive stance: slower forward, better lateral
        const onDefense = activePlayer.team !== this.gameState.possession;
        if (ctrl.actions.defStance && onDefense) {
            activePlayer.inDefStance = true;
            activePlayer.moveX = ctrl.move.x * baseSpeed * CONFIG.DEF_STANCE_SPEED_MULT * speedMult * dt;
            activePlayer.moveZ = ctrl.move.z * baseSpeed * CONFIG.DEF_STANCE_SPEED_MULT * speedMult * dt;
        } else {
            activePlayer.inDefStance = false;
            activePlayer.moveX = ctrl.move.x * baseSpeed * speedMult * dt;
            activePlayer.moveZ = ctrl.move.z * baseSpeed * speedMult * dt;
        }

        // Crossover speed burst
        if (activePlayer._crossoverTimer > 0) {
            activePlayer.moveX *= CONFIG.CROSSOVER_SPEED_MULT;
            activePlayer.moveZ *= CONFIG.CROSSOVER_SPEED_MULT;
            activePlayer._crossoverTimer -= dt;
        }

        // Facing direction
        if (ctrl.move.x !== 0 || ctrl.move.z !== 0) {
            activePlayer.facing = ctrl.move.x > 0 ? 1 : ctrl.move.x < 0 ? -1 : activePlayer.facing;
        }

        // --- Crossover / dribble move ---
        if (ctrl.actions.crossover && activePlayer.hasBall && !activePlayer._crossoverCooldown) {
            activePlayer._crossoverTimer = CONFIG.CROSSOVER_DURATION;
            activePlayer._crossoverCooldown = true;
            setTimeout(() => { activePlayer._crossoverCooldown = false; }, CONFIG.CROSSOVER_COOLDOWN);
        }

        // --- Shoot (hold to charge, release to fire) ---
        if (ctrl.actions.shootHeld && activePlayer.hasBall && !this.isShooting) {
            this.isShooting = true;
            this.shotCharge = 0;
            this.shotReleased = false;
        }
        if (this.isShooting && ctrl.actions.shootReleased && !this.shotReleased) {
            this.shotReleased = true;
            // Pump fake: if released very quickly, fake the shot
            if (ctrl._shootPressTime < CONFIG.PUMP_FAKE_THRESHOLD && ctrl._shootPressTime > 0) {
                this.isShooting = false;
                this._pumpFake(activePlayer);
            } else {
                this._releaseShot(activePlayer, this.shotCharge);
                this.isShooting = false;
            }
        }

        // Shoot button for non-ball holders = jump/block
        if (ctrl.actions.shoot && !activePlayer.hasBall) {
            playerJump(activePlayer.model, 14);
            this._tryBlock(activePlayer);
        }

        // --- Passing ---
        if (ctrl.actions.pass && activePlayer.hasBall) {
            this._directedPass(activePlayer, ctrl);
        }
        // Lob / alley-oop pass
        if (ctrl.actions.lobPass && activePlayer.hasBall) {
            this._lobPass(activePlayer);
        }

        // --- Switch player (nearest to ball, not sequential) ---
        if (ctrl.actions.switchPlayer) {
            this._switchPlayer();
        }

        // --- Steal (enhanced in def stance) ---
        if (ctrl.actions.steal && !activePlayer.hasBall) {
            this._trySteal(activePlayer);
        }
    }

    _pumpFake(player) {
        playerJump(player.model, 3);
        const defenders = this.players.filter(p => p.team !== player.team);
        for (const def of defenders) {
            const d = dist2D(player.x, player.z, def.x, def.z);
            if (d < 5) {
                const biteChance = CONFIG.PUMP_FAKE_BITE_CHANCE - (def.stats.defense / 1000);
                if (Math.random() < biteChance) {
                    playerJump(def.model, 10);
                }
            }
        }
    }

    _directedPass(fromPlayer, ctrl) {
        const teammates = this.players.filter(p => p.team === fromPlayer.team && p.id !== fromPlayer.id);
        if (teammates.length === 0) return;

        // If aiming with right stick or movement keys, pass in that direction
        const aimX = ctrl.aim.x || ctrl.move.x;
        const aimZ = ctrl.aim.z || ctrl.move.z;
        const hasAim = Math.abs(aimX) > 0.2 || Math.abs(aimZ) > 0.2;

        let target;
        if (hasAim) {
            // Pass to the teammate closest to the aim direction
            target = teammates.reduce((best, t) => {
                const dx = t.x - fromPlayer.x;
                const dz = t.z - fromPlayer.z;
                const dist = Math.sqrt(dx * dx + dz * dz) || 1;
                // Dot product with aim direction (higher = more aligned)
                const dot = (dx / dist) * aimX + (dz / dist) * aimZ;
                return dot > (best.dot || -2) ? { player: t, dot } : best;
            }, { player: teammates[0], dot: -2 });
            this._passTo(fromPlayer, target.player);
        } else {
            // No aim: nearest teammate
            this._pass(fromPlayer);
        }
    }

    _lobPass(fromPlayer) {
        const gs = this.gameState;
        const halfL = COURT.LENGTH / 2;
        const hoopX = gs.attackDir * (halfL - COURT.BACKBOARD_OFFSET) - gs.attackDir * 1;

        // Find teammate nearest to the basket (for alley-oop)
        const teammates = this.players.filter(p => p.team === fromPlayer.team && p.id !== fromPlayer.id);
        if (teammates.length === 0) return;

        const target = teammates.reduce((best, t) => {
            const d = dist2D(t.x, t.z, hoopX, 0);
            return d < best.dist ? { player: t, dist: d } : best;
        }, { player: teammates[0], dist: 999 });

        const t = target.player;
        const dx = t.x - fromPlayer.x;
        const dz = t.z - fromPlayer.z;
        const dist = Math.sqrt(dx * dx + dz * dz) || 1;
        const lobSpeed = CONFIG.LOB_PASS_SPEED;

        fromPlayer.hasBall = false;
        this.ball.userData.isHeld = false;
        this.ball.userData.holder = null;
        this.ball.userData.isFree = true;
        this.ball.userData.isShot = false;
        this.ball.userData.lastTouchedBy = fromPlayer.team;

        this.ball.position.set(fromPlayer.x, 5, fromPlayer.z);
        this.ball.userData.velocity.set(
            (dx / dist) * lobSpeed,
            CONFIG.LOB_PASS_ARC,
            (dz / dist) * lobSpeed
        );

        if (target.dist < CONFIG.ALLEY_OOP_RANGE) {
            setTimeout(() => playerJump(t.model, 14), 300);
        }
    }

    _processAIActions(dt) {
        for (const p of this.players) {
            if (p.isControlled) continue;

            if (p.wantsShoot && p.hasBall) {
                // AI shoots with variable quality
                const quality = 0.3 + (p.stats.shooting / 100) * 0.5 + Math.random() * 0.2;
                this._releaseShot(p, clamp(quality, 0.2, 0.95));
                p.wantsShoot = false;
            }

            if (p.wantsPass && p.hasBall) {
                if (p.aiPassTarget) {
                    this._passTo(p, p.aiPassTarget);
                }
                p.wantsPass = false;
                p.aiPassTarget = null;
            }

            if (p.wantsSteal) {
                this._trySteal(p);
                p.wantsSteal = false;
            }
        }
    }

    _releaseShot(player, charge) {
        const gs = this.gameState;
        const halfL = COURT.LENGTH / 2;
        const hoopX = gs.attackDir * (halfL - COURT.BACKBOARD_OFFSET) - gs.attackDir * 1;
        const hoopY = COURT.RIM_HEIGHT;

        const dx = hoopX - player.x;
        const dz = 0 - player.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        // --- Shot type based on distance ---
        const isLayup = dist < CONFIG.LAYUP_RANGE;
        const isDunk = dist < CONFIG.DUNK_RANGE && player.stats.speed > CONFIG.DUNK_MIN_SPEED
                       && (player.stats.rebounding > 60 || player.stats.shooting > 70);
        const isThree = dist > COURT.THREE_PT;
        const isMidRange = !isLayup && !isThree;

        // --- Shot quality ---
        const sweetDist = Math.abs(charge - 0.5);
        const timing = clamp(1 - sweetDist * 2.5, 0, 1);

        const skillFactor = isThree
            ? player.stats.three / 100
            : player.stats.shooting / 100;

        const typeBonus = isDunk ? CONFIG.DUNK_BONUS : isLayup ? CONFIG.LAYUP_BONUS : 0;
        const distPenalty = isLayup ? 0 : Math.max(0, (dist - CONFIG.DISTANCE_PENALTY_START) * CONFIG.DISTANCE_PENALTY_RATE);

        // Defender contest
        const defenders = this.players.filter(p => p.team !== player.team);
        let contested = 0;
        let closestDefDist = 99;
        for (const d of defenders) {
            const defDist = dist2D(player.x, player.z, d.x, d.z);
            if (defDist < closestDefDist) closestDefDist = defDist;
            if (defDist < CONFIG.CONTEST_RADIUS) contested = Math.max(contested, 1 - defDist / CONFIG.CONTEST_RADIUS);
        }
        const contestPenalty = isDunk ? contested * CONFIG.CONTEST_PENALTY_DUNK : contested * CONFIG.CONTEST_PENALTY_NORMAL;

        const finalQuality = clamp(
            timing * CONFIG.TIMING_WEIGHT + skillFactor * CONFIG.SKILL_WEIGHT + typeBonus + CONFIG.BASE_ACCURACY - distPenalty - contestPenalty,
            0.05, 1
        );

        // --- Trajectory ---
        const releaseH = player.model.userData.heightScale * 0.85;
        let arcHeight, flightTime, vx, vz, vy, missAmount;

        if (isDunk) {
            flightTime = CONFIG.DUNK_FLIGHT_TIME;
            arcHeight = 2;
            vx = dx / flightTime;
            vz = dz / flightTime;
            vy = (hoopY + 1 - releaseH) / flightTime + 8;
            missAmount = (1 - finalQuality) * CONFIG.DUNK_MISS;
        } else if (isLayup) {
            flightTime = CONFIG.LAYUP_FLIGHT_TIME;
            arcHeight = 3;
            vx = dx / flightTime;
            vz = dz / flightTime;
            vy = (hoopY - releaseH + 2) / flightTime + 5;
            missAmount = (1 - finalQuality) * CONFIG.LAYUP_MISS;
        } else {
            arcHeight = 4 + dist * 0.18;
            flightTime = CONFIG.JUMPSHOT_BASE_FLIGHT + dist * CONFIG.JUMPSHOT_FLIGHT_PER_FT;
            vx = dx / flightTime;
            vz = dz / flightTime;
            vy = (hoopY - releaseH + 0.5 * 32 * (flightTime * flightTime / 4)) / (flightTime / 2)
                       + arcHeight / flightTime;
            missAmount = (1 - finalQuality) * CONFIG.JUMPSHOT_MISS;
        }

        this.ball.userData.isHeld = false;
        this.ball.userData.holder = null;
        this.ball.userData.isShot = true;
        this.ball.userData.isFree = false;
        this.ball.userData.velocity.set(
            vx + (Math.random() - 0.5) * missAmount,
            vy,
            vz + (Math.random() - 0.5) * missAmount
        );

        player.hasBall = false;
        this.ball.position.set(player.x, releaseH, player.z);
        this.ball.userData.lastTouchedBy = player.team;
        this.ball.userData._wasShot = true;

        this._lastShotDist = dist;
        this._lastShooterTeam = player.team;
        this._lastShooter = player;

        // Track shot attempt
        player.gameStats.fgAttempted++;
        if (isThree) player.gameStats.threePtAttempted++;

        const jumpPower = isDunk ? CONFIG.DUNK_JUMP : isLayup ? CONFIG.LAYUP_JUMP
            : (CONFIG.JUMPSHOT_JUMP_BASE + charge * CONFIG.JUMPSHOT_JUMP_PER_CHARGE);
        playerJump(player.model, jumpPower);

        // --- Shot feedback (emitted via both EventBus and legacy callback) ---
        const shotTypeStr = isDunk ? 'DUNK' : isLayup ? 'LAYUP' : isThree ? '3PT' : 'MID-RANGE';
        const timingStr = timing > 0.85 ? 'Perfect' : timing > 0.6 ? 'Good' : timing > 0.35 ? 'Late' : 'Bad';
        const contestStr = closestDefDist > 6 ? 'Wide Open' : closestDefDist > 4 ? 'Open' :
                           closestDefDist > 2 ? 'Contested' : 'Smothered';
        const feedback = { type: shotTypeStr, timing: timingStr, contest: contestStr, quality: finalQuality };
        this.events.emit(EVENTS.SHOT_FEEDBACK, feedback);
        if (this.onShotFeedbackCallback) {
            this.onShotFeedbackCallback(shotTypeStr, timingStr, contestStr, finalQuality);
        }

        // Update shot meter callback
        if (this.onShotMeterCallback) {
            this.onShotMeterCallback(charge, accuracy);
        }
    }

    _pass(fromPlayer) {
        // Find nearest teammate in facing direction
        const teammates = this.players.filter(p => p.team === fromPlayer.team && p.id !== fromPlayer.id);
        if (teammates.length === 0) return;

        // Sort by distance weighted by facing direction
        teammates.sort((a, b) => {
            const da = dist2D(fromPlayer.x, fromPlayer.z, a.x, a.z);
            const db = dist2D(fromPlayer.x, fromPlayer.z, b.x, b.z);
            return da - db;
        });

        this._passTo(fromPlayer, teammates[0]);
    }

    _passTo(fromPlayer, toPlayer) {
        const dx = toPlayer.x - fromPlayer.x;
        const dz = toPlayer.z - fromPlayer.z;
        const dist = Math.sqrt(dx * dx + dz * dz);
        const passSpeed = CONFIG.PASS_SPEED_MIN + (fromPlayer.stats.passing / 100) * (CONFIG.PASS_SPEED_MAX - CONFIG.PASS_SPEED_MIN);

        // Check if a defender is in the passing lane (can intercept)
        const defenders = this.players.filter(p => p.team !== fromPlayer.team);
        let intercepted = false;
        for (const def of defenders) {
            // Project defender position onto pass line
            const pdx = def.x - fromPlayer.x;
            const pdz = def.z - fromPlayer.z;
            const t = clamp((pdx * dx + pdz * dz) / (dist * dist), 0.1, 0.9);
            const closestX = fromPlayer.x + dx * t;
            const closestZ = fromPlayer.z + dz * t;
            const dToDef = dist2D(def.x, def.z, closestX, closestZ);

            if (dToDef < CONFIG.INTERCEPT_LANE_RADIUS) {
                const interceptChance = (def.stats.defense / 100) * CONFIG.INTERCEPT_CHANCE * (1 - fromPlayer.stats.passing / 150);
                if (Math.random() < interceptChance) {
                    intercepted = true;
                    fromPlayer.hasBall = false;
                    fromPlayer.gameStats.turnovers++;
                    def.gameStats.steals++;
                    this._giveBall(def);
                    const gs = this.gameState;
                    gs.possession = def.team;
                    gs.attackDir = def.team === 'home' ? 1 : -1;
                    gs.shotClock = CONFIG.SHOT_CLOCK;
                    gs.ballCrossedHalf = false;
                    break;
                }
            }
        }

        if (!intercepted) {
            fromPlayer.hasBall = false;
            this.ball.userData.isHeld = false;
            this.ball.userData.holder = null;
            this.ball.userData.isFree = true;
            this.ball.userData.isShot = false;
            this.ball.userData._passer = fromPlayer; // for assist tracking
            this.ball.userData._wasShot = false;

            const passError = (1 - fromPlayer.stats.passing / 100) * CONFIG.PASS_ERROR_FACTOR;

            this.ball.position.set(fromPlayer.x, 4, fromPlayer.z);
            this.ball.userData.velocity.set(
                (dx / dist) * passSpeed + (Math.random() - 0.5) * passError,
                2,
                (dz / dist) * passSpeed + (Math.random() - 0.5) * passError
            );
        }
    }

    _trySteal(defender) {
        const opponents = this.players.filter(p => p.team !== defender.team && p.hasBall);
        for (const opp of opponents) {
            const d = dist2D(defender.x, defender.z, opp.x, opp.z);
            if (d < CONFIG.STEAL_RANGE) {
                const stealChance = (defender.stats.defense / 100) * CONFIG.STEAL_CHANCE;
                if (Math.random() < stealChance) {
                    opp.hasBall = false;
                    this._giveBall(defender);
                    this.controls.vibrateSteal();
                    const gs = this.gameState;
                    gs.possession = defender.team;
                    gs.attackDir = defender.team === 'home' ? 1 : -1;
                    gs.shotClock = CONFIG.SHOT_CLOCK;
                    gs.ballCrossedHalf = false;
                    gs.fastBreakTimer = CONFIG.FAST_BREAK_DURATION;
                    defender.gameStats.steals++;
                    opp.gameStats.turnovers++;
                    this.events.emit(EVENTS.STEAL, { defender, from: opp });
                } else if (Math.random() < CONFIG.STEAL_FOUL_CHANCE) {
                    // Failed steal attempt = reaching foul
                    this._callFoul(defender);
                }
            }
        }
    }

    _tryBlock(blocker) {
        if (!this.ball.userData.isShot) return;
        const d = dist2D(blocker.x, blocker.z, this.ball.position.x, this.ball.position.z);
        // Must be close and ball must be in reachable height
        const heightDiff = Math.abs(this.ball.position.y - (blocker.model.userData.heightScale + (blocker.model.userData.baseY || 0)));
        if (d < CONFIG.BLOCK_RANGE && this.ball.position.y < 12 && heightDiff < CONFIG.BLOCK_HEIGHT_RANGE) {
            const blockChance = (blocker.stats.defense / 100) * CONFIG.BLOCK_CHANCE;
            if (Math.random() < blockChance) {
                this.ball.userData.velocity.set(
                    (Math.random() - 0.5) * 15,
                    -5,
                    (Math.random() - 0.5) * 15
                );
                this.ball.userData.isShot = false;
                this.ball.userData.isFree = true;
                this.controls.vibrateBlock();
                blocker.gameStats.blocks++;
                this.events.emit(EVENTS.BLOCK, { blocker });
            }
        }
    }

    _callFoul(foulingPlayer) {
        const gs = this.gameState;
        if (foulingPlayer.team === 'home') {
            gs.homeFouls++;
            gs.homeQuarterFouls++;
        } else {
            gs.awayFouls++;
            gs.awayQuarterFouls++;
        }
        // In bonus (5+ team fouls in quarter): give ball and reset shot clock
        // For simplicity, fouls just reset possession with fresh shot clock
        const fouledTeam = foulingPlayer.team === 'home' ? 'away' : 'home';
        gs.shotClock = CONFIG.SHOT_CLOCK;
        this.events.emit(EVENTS.FOUL, { player: foulingPlayer, team: foulingPlayer.team });
        const pg = this.players.find(p => p.team === fouledTeam && p.position === 'PG');
        if (pg) this._giveBall(pg);
    }

    _switchPlayer() {
        const currentActive = this.players.find(p => p.isControlled);
        if (!currentActive) return;

        const ballPos = this.ball.position;
        const homeTeamPlayers = this.players.filter(p => p.team === 'home' && p.id !== currentActive.id);
        if (homeTeamPlayers.length === 0) return;

        // Pick the player nearest to the ball (smart switching like 2K)
        homeTeamPlayers.sort((a, b) => {
            const da = dist2D(a.x, a.z, ballPos.x, ballPos.z);
            const db = dist2D(b.x, b.z, ballPos.x, ballPos.z);
            return da - db;
        });

        currentActive.isControlled = false;
        currentActive.isHuman = false;
        homeTeamPlayers[0].isControlled = true;
        homeTeamPlayers[0].isHuman = true;
    }

    _checkBallPickup() {
        const ballPos = this.ball.position;
        if (ballPos.y > CONFIG.BALL_TOO_HIGH) return;

        const candidates = this.players.map(p => {
            const d = dist2D(p.x, p.z, ballPos.x, ballPos.z);
            const rebBonus = (p.stats.rebounding || 60) / 100;
            const effectiveRange = CONFIG.PICKUP_BASE_RANGE + rebBonus * CONFIG.PICKUP_REBOUND_BONUS;
            return { player: p, dist: d, range: effectiveRange };
        }).filter(c => c.dist < c.range).sort((a, b) => {
            // Within range, higher rebounding stat wins ties
            const aDiff = a.dist - a.range;
            const bDiff = b.dist - b.range;
            return aDiff - bDiff;
        });

        if (candidates.length > 0) {
            const p = candidates[0].player;
            const gs = this.gameState;
            const prevTeam = gs.possession;
            const wasShot = this.ball.userData._wasShot;
            const passer = this.ball.userData._passer;

            // Credit assist candidate if this was a pass (not a shot rebound)
            if (passer && !wasShot && passer.team === p.team && passer.id !== p.id) {
                p.lastPassBy = passer;
                // Expire after 4 seconds
                setTimeout(() => { if (p.lastPassBy === passer) p.lastPassBy = null; }, 4000);
            }
            this.ball.userData._passer = null;

            this._giveBall(p);

            if (p.team !== prevTeam) {
                gs.possession = p.team;
                gs.attackDir = p.team === 'home' ? 1 : -1;
                gs.shotClock = CONFIG.SHOT_CLOCK;
                gs.ballCrossedHalf = false;
                // Defensive rebound
                if (wasShot) p.gameStats.rebounds++;
            } else {
                gs.shotClock = Math.max(gs.shotClock, CONFIG.SHOT_CLOCK_OFFENSIVE_REB);
                // Offensive rebound
                if (wasShot) p.gameStats.rebounds++;
            }
            this.ball.userData._wasShot = false;
        }
    }

    _movePlayers(dt) {
        const halfL = COURT.LENGTH / 2 - CONFIG.PLAYER_BOUNDARY_MARGIN;
        const halfW = COURT.WIDTH / 2 - CONFIG.PLAYER_BOUNDARY_MARGIN;

        for (const p of this.players) {
            p.x += p.moveX;
            p.z += p.moveZ;

            // Clamp to court
            p.x = clamp(p.x, -halfL, halfL);
            p.z = clamp(p.z, -halfW, halfW);

            // Player collision + passive turnover when dribbling into defenders
            for (const other of this.players) {
                if (other.id === p.id) continue;
                const d = dist2D(p.x, p.z, other.x, other.z);
                if (d < CONFIG.PLAYER_COLLISION_RADIUS && d > 0.01) {
                    const push = (CONFIG.PLAYER_COLLISION_RADIUS - d) / 2;
                    const nx = (p.x - other.x) / d;
                    const nz = (p.z - other.z) / d;
                    p.x += nx * push;
                    p.z += nz * push;
                    other.x -= nx * push;
                    other.z -= nz * push;

                    // Passive strip: ball handler runs into a defender
                    if (p.hasBall && other.team !== p.team && d < CONFIG.PASSIVE_STRIP_RANGE) {
                        const inDefStance = other.inDefStance;
                        const stripChance = (other.stats.defense / 100) * (inDefStance ? CONFIG.PASSIVE_STRIP_DEF_STANCE : CONFIG.PASSIVE_STRIP_CHANCE);
                        if (Math.random() < stripChance) {
                            p.hasBall = false;
                            this.ball.userData.isHeld = false;
                            this.ball.userData.holder = null;
                            this.ball.userData.isFree = true;
                            this.ball.userData.lastTouchedBy = p.team;
                            this.ball.userData.velocity.set(
                                (Math.random() - 0.5) * 8,
                                3,
                                (Math.random() - 0.5) * 8
                            );
                        }
                    }
                }
            }

            // Update model position
            p.model.position.x = p.x;
            p.model.position.z = p.z;

            // Face direction: smooth rotation toward movement direction
            if (Math.abs(p.moveX) > 0.01 || Math.abs(p.moveZ) > 0.01) {
                const targetAngle = Math.atan2(p.moveX, p.moveZ);
                p._targetFacing = targetAngle;
                p.lastSpeed = Math.sqrt(p.moveX * p.moveX + p.moveZ * p.moveZ) / dt;
            } else {
                p.lastSpeed = 0;
                // Idle: face toward the ball (makes players look engaged)
                const bx = this.ball.position.x - p.x;
                const bz = this.ball.position.z - p.z;
                if (Math.abs(bx) > 1 || Math.abs(bz) > 1) {
                    p._targetFacing = Math.atan2(bx, bz);
                }
            }

            // Smooth rotation lerp (avoids instant snapping)
            if (p._targetFacing !== undefined) {
                let current = p.model.rotation.y;
                let target = p._targetFacing;
                // Handle angle wrapping (-π to π)
                let diff = target - current;
                while (diff > Math.PI) diff -= Math.PI * 2;
                while (diff < -Math.PI) diff += Math.PI * 2;
                // Fast turn when running, slower when idle
                const turnSpeed = p.lastSpeed > 1 ? 12 : 5;
                p.model.rotation.y += diff * Math.min(1, turnSpeed * dt);
            }

            // Reset move
            p.moveX = 0;
            p.moveZ = 0;
        }
    }

    _updateBallPosition() {
        const data = this.ball.userData;
        if (data.isHeld && data.holder) {
            const h = data.holder;
            const offset = h.model.userData.heightScale * 0.55;
            // Ball in front of player at hand height
            const angle = h.model.rotation.y;
            this.ball.position.set(
                h.x + Math.sin(angle) * 0.8,
                offset + Math.sin(Date.now() * 0.008) * 0.3, // Dribble bounce
                h.z + Math.cos(angle) * 0.8
            );
            // Update shadow
            data.shadow.position.set(h.x, 0.02, h.z);
        }
    }

    _updateModels(dt) {
        for (const p of this.players) {
            animatePlayer(p.model, {
                speed: p.lastSpeed || 0,
                hasBall: p.hasBall,
                isShooting: this.isShooting && p.isControlled,
                shootCharge: this.shotCharge,
            }, dt);
        }
    }

    _updateSelectionRings() {
        for (const p of this.players) {
            setPlayerSelected(p.model, p.isControlled);
        }
    }

    _updateCamera(dt) {
        // Broadcast-style camera: follows the play from one sideline,
        // smoothly panning left/right and gently adjusting height.

        const ball = this.ball.position;
        const active = this.players.find(p => p.isControlled);

        // Focus point = weighted average of ball and active player
        const focusX = active
            ? ball.x * 0.55 + active.x * 0.45
            : ball.x;
        const focusZ = active
            ? ball.z * 0.2
            : 0;

        // Camera sits on the sideline (positive Z), looking across the court
        const camHeight = CONFIG.CAM_HEIGHT_BASE + Math.abs(focusX) * CONFIG.CAM_HEIGHT_PER_X;
        const camDepth = CONFIG.CAM_DEPTH;

        const goalX = focusX * CONFIG.CAM_PAN_FACTOR;
        const goalY = camHeight;
        const goalZ = camDepth;

        // Smooth follow (higher = snappier)
        const smooth = CONFIG.CAM_SMOOTH * dt;
        const cx = this.camera.position.x + (goalX - this.camera.position.x) * smooth;
        const cy = this.camera.position.y + (goalY - this.camera.position.y) * smooth;
        const cz = this.camera.position.z + (goalZ - this.camera.position.z) * smooth;

        this.camera.position.set(cx, cy, cz);

        // Look at the action, slightly above the floor
        const lookX = focusX * 0.7;
        const lookY = CONFIG.CAM_LOOK_Y;
        const lookZ = focusZ * 0.3;
        this.camera.lookAt(lookX, lookY, lookZ);
    }

    _handleScore(side) {
        const gs = this.gameState;

        // Validate: the ball must go through the CORRECT basket
        // Home attacks right when attackDir=1, away attacks right when attackDir=-1
        const shooterTeam = this._lastShooterTeam || gs.possession;
        const expectedSide = (shooterTeam === 'home')
            ? (gs.attackDir === 1 ? 'right' : 'left')
            : (gs.attackDir === 1 ? 'left' : 'right');

        // If scored on wrong basket, give points to the other team
        let scoringTeam;
        if (side === expectedSide) {
            scoringTeam = shooterTeam;
        } else {
            scoringTeam = shooterTeam === 'home' ? 'away' : 'home';
        }

        // Use last shot distance to determine 2 or 3 pointer
        const points = (side !== expectedSide) ? 2 : // Own-basket always 2
            (this._lastShotDist > COURT.THREE_PT ? 3 : 2);
        this._lastShotDist = 0;

        if (scoringTeam === 'home') {
            gs.homeScore += points;
        } else {
            gs.awayScore += points;
        }

        gs.lastScorer = scoringTeam;
        gs.justScored = true;
        gs.justScoredTimer = CONFIG.SCORE_CELEBRATION;
        gs.ballCrossedHalf = false;
        this.controls.vibrateScore();

        // Credit shot stats to the shooter
        if (this._lastShooter && side === expectedSide) {
            this._lastShooter.gameStats.points += points;
            this._lastShooter.gameStats.fgMade++;
            if (points === 3) this._lastShooter.gameStats.threePtMade++;

            // Credit assist to the last passer (if within 3 seconds)
            const passer = this._lastShooter.lastPassBy;
            if (passer && passer.team === this._lastShooter.team && passer.id !== this._lastShooter.id) {
                passer.gameStats.assists++;
            }
            this._lastShooter.lastPassBy = null;
        }

        const scoreData = { homeScore: gs.homeScore, awayScore: gs.awayScore, team: scoringTeam, points };
        this.events.emit(EVENTS.SCORE, scoreData);
        if (this.onScoreCallback) {
            this.onScoreCallback(gs.homeScore, gs.awayScore, scoringTeam, points);
        }
    }

    _shotClockViolation() {
        const gs = this.gameState;
        const newTeam = gs.possession === 'home' ? 'away' : 'home';
        const newDir = newTeam === 'home' ? 1 : -1;
        this._setupPossession(newTeam, newDir);
    }

    _checkOutOfBounds() {
        const gs = this.gameState;
        const halfL = COURT.LENGTH / 2;
        const halfW = COURT.WIDTH / 2;

        // 1) Player carrying the ball stepped out of bounds
        const holder = this.players.find(p => p.hasBall);
        if (holder) {
            if (Math.abs(holder.x) > halfL || Math.abs(holder.z) > halfW) {
                const otherTeam = holder.team === 'home' ? 'away' : 'home';
                const newDir = otherTeam === 'home' ? 1 : -1;
                this._setupPossession(otherTeam, newDir);
                return;
            }
        }

        // 2) Loose ball went out of bounds (flagged by ball physics)
        const data = this.ball.userData;
        if (data.isOutOfBounds && !data.isHeld) {
            data.isOutOfBounds = false;
            data.isShot = false;
            data.isFree = false;

            // Possession goes to the team that did NOT last touch the ball
            const lastTeam = data.lastTouchedBy || gs.possession;
            const otherTeam = lastTeam === 'home' ? 'away' : 'home';
            const newDir = otherTeam === 'home' ? 1 : -1;
            this._setupPossession(otherTeam, newDir);
        }
    }

    _checkBackcourt() {
        const gs = this.gameState;
        const holder = this.players.find(p => p.hasBall);
        if (!holder || holder.team !== gs.possession) return;

        const halfCourt = 0;
        const dir = gs.attackDir;

        // Check if ball has crossed halfcourt
        if (dir === 1 && holder.x > halfCourt) {
            gs.ballCrossedHalf = true;
        } else if (dir === -1 && holder.x < halfCourt) {
            gs.ballCrossedHalf = true;
        }

        // Backcourt violation: crossed halfcourt then went back
        if (gs.ballCrossedHalf) {
            const inBackcourt = (dir === 1 && holder.x < halfCourt - CONFIG.BACKCOURT_TOLERANCE) ||
                                (dir === -1 && holder.x > halfCourt + CONFIG.BACKCOURT_TOLERANCE);
            if (inBackcourt) {
                // Turnover
                const otherTeam = gs.possession === 'home' ? 'away' : 'home';
                const newDir = otherTeam === 'home' ? 1 : -1;
                this._setupPossession(otherTeam, newDir);
            }
        }
    }

    _endQuarter() {
        const gs = this.gameState;
        // Reset quarter fouls
        gs.homeQuarterFouls = 0;
        gs.awayQuarterFouls = 0;

        if (gs.quarter >= gs.maxQuarters) {
            // Check for tie -> overtime
            if (gs.homeScore === gs.awayScore) {
                gs.maxQuarters++;
                gs.clock = CONFIG.OVERTIME_LENGTH;
                gs.quarter++;
                gs.shotClock = CONFIG.SHOT_CLOCK;
                // Alternate OT possession: team that didn't start previous period
                const otTeam = gs.quarter % 2 === 0 ? 'away' : 'home';
                const otDir = otTeam === 'home' ? 1 : -1;
                this._setupPossession(otTeam, otDir);
                if (this.onQuarterEndCallback) {
                    this.onQuarterEndCallback(gs.quarter, true);
                }
            } else {
                gs.isPlaying = false;
                if (this.onGameOverCallback) {
                    this.onGameOverCallback(gs.homeScore, gs.awayScore);
                }
            }
        } else {
            gs.quarter++;
            gs.clock = gs.quarterTime;
            gs.shotClock = CONFIG.SHOT_CLOCK;
            // Alternate possession each quarter
            const team = gs.quarter % 2 === 0 ? 'away' : 'home';
            const dir = team === 'home' ? 1 : -1;
            this._setupPossession(team, dir);

            if (this.onQuarterEndCallback) {
                this.onQuarterEndCallback(gs.quarter, false);
            }
        }
    }

    pause() {
        this.isPaused = true;
    }

    resume() {
        this.isPaused = false;
    }

    stop() {
        this.isRunning = false;
        this.controls.showTouchControls(false);
    }

    getActivePlayer() {
        return this.players.find(p => p.isControlled);
    }

    getScores() {
        if (!this.gameState) return { home: 0, away: 0 };
        return { home: this.gameState.homeScore, away: this.gameState.awayScore };
    }

    /** Get per-player box score for both teams. */
    getBoxScore() {
        return this.players.map(p => ({
            id: p.id,
            name: p.name,
            position: p.position,
            team: p.team,
            ...p.gameStats,
        }));
    }

    /** Find the game's MVP: the player with highest "game score" stat. */
    getMVP() {
        let best = null;
        let bestScore = -1;
        for (const p of this.players) {
            const s = p.gameStats;
            // Basic Game Score formula (simplified)
            const score = s.points + s.rebounds * 1.2 + s.assists * 1.5 + s.steals * 2 + s.blocks * 2 - s.turnovers;
            if (score > bestScore) {
                bestScore = score;
                best = p;
            }
        }
        return best;
    }

    renderIdle() {
        // Render a slowly orbiting court view for menus
        if (!this.scene.children.length) {
            createCourt(this.scene);
            createHoop(this.scene, 'left');
            createHoop(this.scene, 'right');
        }
        const t = Date.now() * 0.00025;
        this.camera.position.set(Math.cos(t) * 42, 18, Math.sin(t) * 42);
        this.camera.lookAt(0, 2, 0);
        this.renderer.render(this.scene, this.camera);
    }
}
