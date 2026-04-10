// === MULTI-PLATFORM INPUT CONTROLS ===
// Supports: Keyboard, Xbox/Generic Gamepad, Touch (Mobile)

export class Controls {
    constructor() {
        this.keys = {};
        this.gamepad = null;
        this.gamepadState = {
            leftStick: { x: 0, y: 0 },
            rightStick: { x: 0, y: 0 },
            buttons: {},
        };
        this.touch = {
            joystick: { x: 0, y: 0, active: false },
            shoot: false,
            pass: false,
            switchPlayer: false,
            sprint: false,
        };

        // Unified input state
        this.move = { x: 0, z: 0 };
        this.actions = {
            shoot: false,
            shootHeld: false,
            pass: false,
            switchPlayer: false,
            sprint: false,
            steal: false,
            pause: false,
        };
        this._prevActions = {};

        this.isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
            (navigator.maxTouchPoints && navigator.maxTouchPoints > 2);

        this._setupKeyboard();
        this._setupGamepad();
        if (this.isMobile) {
            this._setupTouch();
        }
    }

    _setupKeyboard() {
        const gameKeys = new Set([
            'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyQ', 'KeyF',
            'Space', 'ShiftLeft', 'ShiftRight', 'ArrowUp', 'ArrowDown',
            'ArrowLeft', 'ArrowRight', 'Escape',
        ]);
        window.addEventListener('keydown', (e) => {
            this.keys[e.code] = true;
            // Only prevent default for game keys, not for UI interactions
            if (gameKeys.has(e.code) && !e.target.closest('select, input, textarea')) {
                e.preventDefault();
            }
        });
        window.addEventListener('keyup', (e) => {
            this.keys[e.code] = false;
        });
    }

    _setupGamepad() {
        window.addEventListener('gamepadconnected', (e) => {
            this.gamepad = e.gamepad;
        });
        window.addEventListener('gamepaddisconnected', () => {
            this.gamepad = null;
        });
    }

    _setupTouch() {
        document.getElementById('touch-controls')?.classList.remove('hidden');

        const joystickBase = document.getElementById('joystick-base');
        const joystickThumb = document.getElementById('joystick-thumb');

        if (!joystickBase) return;

        const baseRect = { x: 0, y: 0, size: 120 };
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
                if (t.identifier === touchId) {
                    updateJoystick(t.clientX, t.clientY);
                }
            }
        });

        const resetJoystick = (e) => {
            for (const t of e.changedTouches) {
                if (t.identifier === touchId) {
                    joystickThumb.style.transform = 'translate(0, 0)';
                    this.touch.joystick.x = 0;
                    this.touch.joystick.y = 0;
                    this.touch.joystick.active = false;
                    touchId = null;
                }
            }
        };
        joystickBase.addEventListener('touchend', resetJoystick);
        joystickBase.addEventListener('touchcancel', resetJoystick);

        // Action buttons
        this._touchButton('touch-shoot', 'shoot');
        this._touchButton('touch-pass', 'pass');
        this._touchButton('touch-switch', 'switchPlayer');
        this._touchButton('touch-sprint', 'sprint');
    }

    _touchButton(id, prop) {
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.addEventListener('touchstart', (e) => { e.preventDefault(); this.touch[prop] = true; });
        btn.addEventListener('touchend', (e) => { e.preventDefault(); this.touch[prop] = false; });
        btn.addEventListener('touchcancel', (e) => { e.preventDefault(); this.touch[prop] = false; });
    }

    update() {
        // Save previous frame actions for edge detection
        this._prevActions = { ...this.actions };

        // Reset
        this.move.x = 0;
        this.move.z = 0;
        this.actions.shoot = false;
        this.actions.shootHeld = false;
        this.actions.pass = false;
        this.actions.switchPlayer = false;
        this.actions.sprint = false;
        this.actions.steal = false;
        this.actions.pause = false;

        // --- Keyboard ---
        if (this.keys['KeyW'] || this.keys['ArrowUp']) this.move.z -= 1;
        if (this.keys['KeyS'] || this.keys['ArrowDown']) this.move.z += 1;
        if (this.keys['KeyA'] || this.keys['ArrowLeft']) this.move.x -= 1;
        if (this.keys['KeyD'] || this.keys['ArrowRight']) this.move.x += 1;

        if (this.keys['Space']) this.actions.shootHeld = true;
        if (this.keys['KeyE']) this.actions.pass = true;
        if (this.keys['KeyQ']) this.actions.switchPlayer = true;
        if (this.keys['ShiftLeft'] || this.keys['ShiftRight']) this.actions.sprint = true;
        if (this.keys['KeyF']) this.actions.steal = true;
        if (this.keys['Escape']) this.actions.pause = true;

        // --- Gamepad ---
        const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
        let gp = null;
        for (const g of gamepads) {
            if (g) { gp = g; break; }
        }

        if (gp) {
            // Left stick
            const deadzone = 0.15;
            const lx = Math.abs(gp.axes[0]) > deadzone ? gp.axes[0] : 0;
            const ly = Math.abs(gp.axes[1]) > deadzone ? gp.axes[1] : 0;
            this.move.x += lx;
            this.move.z += ly;

            // Buttons (Xbox layout)
            // A=0 shoot, B=1 pass, X=2 switch, Y=3 steal
            if (gp.buttons[0]?.pressed) this.actions.shootHeld = true;
            if (gp.buttons[1]?.pressed) this.actions.pass = true;
            if (gp.buttons[2]?.pressed) this.actions.switchPlayer = true;
            if (gp.buttons[3]?.pressed) this.actions.steal = true;

            // Right trigger = sprint
            if (gp.buttons[7]?.value > 0.3) this.actions.sprint = true;

            // Start = pause
            if (gp.buttons[9]?.pressed) this.actions.pause = true;
        }

        // --- Touch ---
        if (this.touch.joystick.active) {
            this.move.x += this.touch.joystick.x;
            this.move.z += this.touch.joystick.y;
        }
        if (this.touch.shoot) this.actions.shootHeld = true;
        if (this.touch.pass) this.actions.pass = true;
        if (this.touch.switchPlayer) this.actions.switchPlayer = true;
        if (this.touch.sprint) this.actions.sprint = true;

        // Normalize movement
        const mag = Math.sqrt(this.move.x ** 2 + this.move.z ** 2);
        if (mag > 1) {
            this.move.x /= mag;
            this.move.z /= mag;
        }

        // Detect edges (just pressed)
        this.actions.shoot = this.actions.shootHeld && !this._prevActions.shootHeld;
        // pass and switch should be edge triggered
        if (this._prevActions.pass) this.actions.pass = false;
        if (this._prevActions.switchPlayer) this.actions.switchPlayer = false;
        if (this._prevActions.steal) this.actions.steal = false;
        if (this._prevActions.pause) this.actions.pause = false;
    }

    showTouchControls(show) {
        const el = document.getElementById('touch-controls');
        if (el) {
            el.classList.toggle('hidden', !show);
        }
    }

    destroy() {
        // Clean up if needed
    }
}
