// === MULTI-PLATFORM INPUT CONTROLS ===
// Supports: Keyboard, Xbox/Generic Gamepad (with vibration, D-pad, all buttons), Touch (Mobile)

export class Controls {
    constructor() {
        this.keys = {};

        // Gamepad state
        this.gamepadIndex = -1;      // index into navigator.getGamepads()
        this.gamepadConnected = false;
        this.gamepadName = '';
        this._gpPrev = {};           // previous frame button states for edge detection

        // Touch state
        this.touch = {
            joystick: { x: 0, y: 0, active: false },
            shoot: false,
            pass: false,
            switchPlayer: false,
            sprint: false,
        };

        // Unified input state (consumed by game engine)
        this.move = { x: 0, z: 0 };
        this.aim = { x: 0, z: 0 };  // right stick for shot aiming
        this.actions = {
            shoot: false,        // just pressed
            shootHeld: false,    // held down
            shootReleased: false,// just released
            pass: false,
            lobPass: false,      // lob / alley-oop pass
            switchPlayer: false,
            sprint: false,
            steal: false,
            crossover: false,    // dribble move / crossover
            defStance: false,    // defensive stance (held)
            pause: false,
            confirm: false,      // A / Enter – for menus
            cancel: false,       // B / Escape – for menus
            menuUp: false,
            menuDown: false,
            menuLeft: false,
            menuRight: false,
        };
        this._prevActions = {};
        this._prevShootHeld = false;
        this._shootPressTime = 0;  // tracks how long shoot was held (for pump fake detection)

        // Vibration queue
        this._vibrationQueue = [];

        // Connection notification callback
        this.onGamepadChange = null;

        this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
            (navigator.maxTouchPoints && navigator.maxTouchPoints > 2);

        this._setupKeyboard();
        this._setupGamepad();
        if (this.isMobile) {
            this._setupTouch();
        }
    }

    // ── Keyboard ──────────────────────────────────────────────

    _setupKeyboard() {
        const gameKeys = new Set([
            'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyF',
            'KeyR', 'KeyC', 'KeyX',
            'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown',
            'ArrowLeft', 'ArrowRight', 'Escape', 'Enter',
        ]);
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            if (gameKeys.has(e.code) && !e.target.closest('select, input, textarea')) {
                e.preventDefault();
            }
        });
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
    }

    // ── Gamepad ───────────────────────────────────────────────

    _setupGamepad() {
        window.addEventListener('gamepadconnected', (e) => {
            this.gamepadIndex = e.gamepad.index;
            this.gamepadConnected = true;
            this.gamepadName = e.gamepad.id;
            this._gpPrev = {};
            if (this.onGamepadChange) {
                this.onGamepadChange(true, this._friendlyName(e.gamepad.id));
            }
        });

        window.addEventListener('gamepaddisconnected', (e) => {
            if (e.gamepad.index === this.gamepadIndex) {
                this.gamepadIndex = -1;
                this.gamepadConnected = false;
                this.gamepadName = '';
                this._gpPrev = {};
                if (this.onGamepadChange) {
                    this.onGamepadChange(false, '');
                }
            }
        });
    }

    _friendlyName(rawId) {
        const id = rawId.toLowerCase();
        if (id.includes('xbox'))       return 'Xbox Controller';
        if (id.includes('xinput'))     return 'Xbox Controller';
        if (id.includes('045e'))       return 'Xbox Controller';  // Microsoft vendor ID
        if (id.includes('dualshock'))  return 'PlayStation Controller';
        if (id.includes('dualsense'))  return 'DualSense Controller';
        if (id.includes('054c'))       return 'PlayStation Controller'; // Sony vendor ID
        if (id.includes('pro controller')) return 'Pro Controller';
        if (id.includes('057e'))       return 'Nintendo Controller'; // Nintendo vendor ID
        return 'Gamepad';
    }

    /**
     * Read the live gamepad snapshot. The Gamepad API requires polling;
     * the object from the 'gamepadconnected' event goes stale.
     */
    _getGamepad() {
        if (this.gamepadIndex < 0) return null;
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        return pads[this.gamepadIndex] || null;
    }

    // Standard Gamepad button indices (W3C "standard" mapping)
    // https://w3c.github.io/gamepad/#remapping
    static GP = {
        A: 0,           // Bottom face button   (Xbox A / PS Cross)
        B: 1,           // Right face button     (Xbox B / PS Circle)
        X: 2,           // Left face button      (Xbox X / PS Square)
        Y: 3,           // Top face button       (Xbox Y / PS Triangle)
        LB: 4,          // Left bumper
        RB: 5,          // Right bumper
        LT: 6,          // Left trigger  (analog)
        RT: 7,          // Right trigger  (analog)
        BACK: 8,        // Back / Select / Share
        START: 9,       // Start / Menu / Options
        L3: 10,         // Left stick click
        R3: 11,         // Right stick click
        DPAD_UP: 12,
        DPAD_DOWN: 13,
        DPAD_LEFT: 14,
        DPAD_RIGHT: 15,
        HOME: 16,       // Xbox / PS button
    };

    /** True if button is currently pressed (analog triggers use threshold). */
    _gpPressed(gp, idx) {
        const btn = gp.buttons[idx];
        if (!btn) return false;
        // Analog triggers: treat > 0.3 as pressed
        if (idx === Controls.GP.LT || idx === Controls.GP.RT) {
            return btn.value > 0.3;
        }
        return btn.pressed;
    }

    /** True only on the frame the button transitions from up → down. */
    _gpJustPressed(gp, idx) {
        return this._gpPressed(gp, idx) && !this._gpPrev[idx];
    }

    /**
     * Apply a response curve to stick input so small movements are more
     * precise and full deflection still reaches 1.0.
     */
    _applyStickCurve(raw, deadzone) {
        const abs = Math.abs(raw);
        if (abs < deadzone) return 0;
        // Remap [deadzone..1] → [0..1], then apply a gentle quadratic curve
        const sign = Math.sign(raw);
        const normalized = (abs - deadzone) / (1 - deadzone);
        return sign * (normalized * normalized);  // quadratic feels natural
    }

    // ── Touch ─────────────────────────────────────────────────

    _setupTouch() {
        document.getElementById('touch-controls')?.classList.remove('hidden');

        const joystickBase = document.getElementById('joystick-base');
        const joystickThumb = document.getElementById('joystick-thumb');
        if (!joystickBase) return;

        let touchId = null;

        const updateJoystick = (clientX, clientY) => {
            const rect = joystickBase.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const maxDist = rect.width / 2 - 25;

            let dx = clientX - centerX;
            let dy = clientY - centerY;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > maxDist) {
                dx = (dx / dist) * maxDist;
                dy = (dy / dist) * maxDist;
            }

            joystickThumb.style.transform = `translate(${dx}px, ${dy}px)`;
            this.touch.joystick.x = dx / maxDist;
            this.touch.joystick.y = dy / maxDist;
            this.touch.joystick.active = true;
        };

        joystickBase.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const t = e.changedTouches[0];
            touchId = t.identifier;
            updateJoystick(t.clientX, t.clientY);
        });
        joystickBase.addEventListener('touchmove', (e) => {
            e.preventDefault();
            for (const t of e.changedTouches) {
                if (t.identifier === touchId) updateJoystick(t.clientX, t.clientY);
            }
        });
        const resetJoystick = (e) => {
            for (const t of e.changedTouches) {
                if (t.identifier === touchId) {
                    joystickThumb.style.transform = 'translate(0, 0)';
                    this.touch.joystick = { x: 0, y: 0, active: false };
                    touchId = null;
                }
            }
        };
        joystickBase.addEventListener('touchend', resetJoystick);
        joystickBase.addEventListener('touchcancel', resetJoystick);

        this._touchButton('touch-shoot', 'shoot');
        this._touchButton('touch-pass', 'pass');
        this._touchButton('touch-switch', 'switchPlayer');
        this._touchButton('touch-sprint', 'sprint');
    }

    _touchButton(id, prop) {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.addEventListener('touchstart', (e) => { e.preventDefault(); this.touch[prop] = true; });
        btn.addEventListener('touchend',   (e) => { e.preventDefault(); this.touch[prop] = false; });
        btn.addEventListener('touchcancel',(e) => { e.preventDefault(); this.touch[prop] = false; });
    }

    // ── Per-frame update ──────────────────────────────────────

    update() {
        this._prevActions = { ...this.actions };
        this._prevShootHeld = this._prevActions.shootHeld;

        // Reset every action to false; sources below set them to true
        for (const key of Object.keys(this.actions)) {
            this.actions[key] = false;
        }
        this.move.x = 0;
        this.move.z = 0;
        this.aim.x = 0;
        this.aim.z = 0;

        this._readKeyboard();
        this._readGamepad();
        this._readTouch();
        this._normalizeMove();
        this._edgeDetect();
        this._processVibration();
    }

    _readKeyboard() {
        if (this.keys['KeyW'] || this.keys['ArrowUp'])    this.move.z -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown'])  this.move.z += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft'])  this.move.x -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) this.move.x += 1;

        if (this.keys['Space'])                           this.actions.shootHeld = true;
        if (this.keys['KeyE'])                            this.actions.pass = true;
        if (this.keys['KeyR'])                            this.actions.lobPass = true;
        if (this.keys['KeyQ'])                            this.actions.switchPlayer = true;
        if (this.keys['ShiftLeft'] || this.keys['ShiftRight']) this.actions.sprint = true;
        if (this.keys['KeyF'])                            this.actions.steal = true;
        if (this.keys['KeyC'])                            this.actions.crossover = true;
        if (this.keys['KeyX'])                            this.actions.defStance = true;
        if (this.keys['Escape'])                          { this.actions.pause = true; this.actions.cancel = true; }
        if (this.keys['Enter'])                           this.actions.confirm = true;

        // Menu navigation (arrows double as menu nav)
        if (this.keys['ArrowUp'])    this.actions.menuUp = true;
        if (this.keys['ArrowDown'])  this.actions.menuDown = true;
        if (this.keys['ArrowLeft'])  this.actions.menuLeft = true;
        if (this.keys['ArrowRight']) this.actions.menuRight = true;
    }

    _readGamepad() {
        const gp = this._getGamepad();
        if (!gp) return;

        const DEADZONE = 0.12;

        // ── Left stick → movement ──
        this.move.x += this._applyStickCurve(gp.axes[0], DEADZONE);
        this.move.z += this._applyStickCurve(gp.axes[1], DEADZONE);

        // ── Right stick → aim (for directing shots / passes) ──
        if (gp.axes.length >= 4) {
            this.aim.x = this._applyStickCurve(gp.axes[2], DEADZONE);
            this.aim.z = this._applyStickCurve(gp.axes[3], DEADZONE);
        }

        // ── Face buttons (standard mapping) ──
        if (this._gpPressed(gp, Controls.GP.A))  this.actions.shootHeld = true;   // A = Shoot / Jump / Block
        if (this._gpPressed(gp, Controls.GP.B))  this.actions.pass = true;        // B = Pass
        if (this._gpPressed(gp, Controls.GP.X))  this.actions.switchPlayer = true;// X = Switch player
        if (this._gpPressed(gp, Controls.GP.Y))  this.actions.steal = true;       // Y = Steal

        // ── Bumpers ──
        if (this._gpPressed(gp, Controls.GP.LB)) this.actions.switchPlayer = true;// LB = switch
        if (this._gpPressed(gp, Controls.GP.RB)) this.actions.lobPass = true;     // RB = lob/alley-oop pass

        // ── Triggers ──
        if (this._gpPressed(gp, Controls.GP.RT)) this.actions.sprint = true;      // RT = Sprint
        if (this._gpPressed(gp, Controls.GP.LT)) this.actions.defStance = true;   // LT = Defensive stance

        // ── Stick clicks ──
        if (this._gpPressed(gp, Controls.GP.R3)) this.actions.crossover = true;   // R3 = Crossover

        // ── D-pad → movement + menu navigation ──
        if (this._gpPressed(gp, Controls.GP.DPAD_UP))    { this.move.z -= 1; this.actions.menuUp = true; }
        if (this._gpPressed(gp, Controls.GP.DPAD_DOWN))  { this.move.z += 1; this.actions.menuDown = true; }
        if (this._gpPressed(gp, Controls.GP.DPAD_LEFT))  { this.move.x -= 1; this.actions.menuLeft = true; }
        if (this._gpPressed(gp, Controls.GP.DPAD_RIGHT)) { this.move.x += 1; this.actions.menuRight = true; }

        // ── Start / Back ──
        if (this._gpPressed(gp, Controls.GP.START)) this.actions.pause = true;
        if (this._gpPressed(gp, Controls.GP.BACK))  this.actions.cancel = true;

        // ── Menu confirm / cancel (A and B also serve as confirm/cancel) ──
        if (this._gpJustPressed(gp, Controls.GP.A)) this.actions.confirm = true;
        if (this._gpJustPressed(gp, Controls.GP.B)) this.actions.cancel = true;

        // Save button states for next-frame edge detection
        for (let i = 0; i < gp.buttons.length; i++) {
            this._gpPrev[i] = this._gpPressed(gp, i);
        }
    }

    _readTouch() {
        if (this.touch.joystick.active) {
            this.move.x += this.touch.joystick.x;
            this.move.z += this.touch.joystick.y;
        }
        if (this.touch.shoot)        this.actions.shootHeld = true;
        if (this.touch.pass)         this.actions.pass = true;
        if (this.touch.switchPlayer) this.actions.switchPlayer = true;
        if (this.touch.sprint)       this.actions.sprint = true;
    }

    _normalizeMove() {
        const mag = Math.sqrt(this.move.x ** 2 + this.move.z ** 2);
        if (mag > 1) {
            this.move.x /= mag;
            this.move.z /= mag;
        }
    }

    _edgeDetect() {
        // shoot = just pressed this frame
        this.actions.shoot = this.actions.shootHeld && !this._prevShootHeld;
        // shootReleased = just let go this frame
        this.actions.shootReleased = !this.actions.shootHeld && this._prevShootHeld;

        // Track how long shoot has been held (for pump fake: very short press)
        if (this.actions.shootHeld) {
            this._shootPressTime += 0.016; // ~1 frame at 60fps
        } else {
            this._shootPressTime = 0;
        }

        // One-shot actions: suppress if already held last frame
        if (this._prevActions.pass)         this.actions.pass = false;
        if (this._prevActions.lobPass)      this.actions.lobPass = false;
        if (this._prevActions.switchPlayer) this.actions.switchPlayer = false;
        if (this._prevActions.steal)        this.actions.steal = false;
        if (this._prevActions.crossover)    this.actions.crossover = false;
        if (this._prevActions.pause)        this.actions.pause = false;
        if (this._prevActions.confirm)      this.actions.confirm = false;
        if (this._prevActions.cancel)       this.actions.cancel = false;
        if (this._prevActions.menuUp)       this.actions.menuUp = false;
        if (this._prevActions.menuDown)     this.actions.menuDown = false;
        if (this._prevActions.menuLeft)     this.actions.menuLeft = false;
        if (this._prevActions.menuRight)    this.actions.menuRight = false;
    }

    // ── Vibration / Haptics ───────────────────────────────────

    /**
     * Queue a rumble effect on the gamepad.
     * @param {number} strongMag  – heavy motor 0-1
     * @param {number} weakMag    – light motor 0-1
     * @param {number} durationMs – length in milliseconds
     */
    vibrate(strongMag, weakMag, durationMs) {
        this._vibrationQueue.push({ strongMag, weakMag, durationMs });
    }

    /** Convenience presets */
    vibrateScore()  { this.vibrate(0.6, 0.8, 300); }
    vibrateBlock()  { this.vibrate(1.0, 0.5, 200); }
    vibrateSteal()  { this.vibrate(0.4, 0.6, 150); }
    vibrateBounce() { this.vibrate(0.15, 0.3, 80); }

    _processVibration() {
        if (this._vibrationQueue.length === 0) return;
        const gp = this._getGamepad();
        if (!gp || !gp.vibrationActuator) return;

        // Play the first queued effect (browser only allows one at a time)
        const fx = this._vibrationQueue.shift();
        try {
            gp.vibrationActuator.playEffect('dual-rumble', {
                startDelay: 0,
                duration: fx.durationMs,
                weakMagnitude: fx.weakMag,
                strongMagnitude: fx.strongMag,
            });
        } catch (_) {
            // Not all browsers support vibrationActuator.playEffect
        }
        // Drain the rest so we don't stack up
        this._vibrationQueue.length = 0;
    }

    // ── Helpers ───────────────────────────────────────────────

    showTouchControls(show) {
        const el = document.getElementById('touch-controls');
        if (el) el.classList.toggle('hidden', !show);
    }

    /** True if any gamepad has a non-zero input this frame. */
    get gamepadActive() {
        return this.gamepadConnected && (
            Math.abs(this.move.x) > 0.05 ||
            Math.abs(this.move.z) > 0.05 ||
            this.actions.shootHeld ||
            this.actions.confirm
        );
    }

    destroy() {
        // nothing persistent to clean up
    }
}
