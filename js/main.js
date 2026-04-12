// === MAIN ENTRY POINT - Cowgill Basketball ===
import { GameEngine } from './gameEngine.js';
import { UIManager } from './ui.js';
import { DraftSystem } from './draft.js';
import { SeasonMode } from './season.js';
import { AudioEngine } from './audio.js';
import { EffectsManager } from './effects.js';
import { EVENTS } from './events.js';
import { TEAM_DATA } from './utils.js';

class App {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.engine = new GameEngine(this.canvas);
        this.ui = new UIManager();
        this.draft = new DraftSystem();
        this.season = new SeasonMode();
        this.audio = new AudioEngine();
        this.effects = null; // created when game starts (needs scene)
        this.mode = 'menu';

        this._lastTime = 0;
        this._animFrame = null;
        this._squeakTimer = 0;

        this._init();
    }

    _init() {
        // Gamepad connection notification
        this.engine.controls.onGamepadChange = (connected, name) => {
            this.ui.showGamepadNotification(connected, name);
        };

        // Unlock audio on first interaction
        const unlockAudio = () => {
            this.audio.init();
            window.removeEventListener('click', unlockAudio);
            window.removeEventListener('keydown', unlockAudio);
            window.removeEventListener('touchstart', unlockAudio);
        };
        window.addEventListener('click', unlockAudio);
        window.addEventListener('keydown', unlockAudio);
        window.addEventListener('touchstart', unlockAudio);

        // Start the render loop
        this._loop(0);

        // Hide loading, show menu after a brief delay
        setTimeout(() => {
            this.ui.hideLoading();
            this._showMainMenu();
        }, 1500);
    }

    _loop(time) {
        this._animFrame = requestAnimationFrame((t) => this._loop(t));

        const dt = Math.min((time - this._lastTime) / 1000, 0.1);
        this._lastTime = time;

        if (this.mode === 'game') {
            // Handle pause toggle (ESC or Start button)
            if (!this._pauseLatched && this.engine.controls.actions.pause) {
                this._pauseLatched = true;
                if (!this.engine.isPaused) this._showPauseMenu();
            }
            if (!this.engine.controls.actions.pause) this._pauseLatched = false;

            this.engine.update(dt);

            // Update effects (including ball trail)
            if (this.effects) {
                this.effects.update(dt, this.engine.ball?.position);

                // Start/stop ball trail based on shot state
                if (this.engine.ball?.userData.isShot) {
                    if (!this.effects.trailActive) this.effects.startBallTrail();
                } else if (this.effects.trailActive) {
                    this.effects.stopBallTrail();
                }
            }

            // Auto-switch to nearest defender when opponent has the ball
            this._autoSwitchTimer = (this._autoSwitchTimer || 0) - dt;
            if (this._autoSwitchTimer <= 0) {
                this._autoSwitchTimer = 0.5;
                this._autoSwitchDefense();
            }

            // Sneaker squeaks
            this._squeakTimer -= dt;
            if (this._squeakTimer <= 0) {
                this._squeakTimer = 0.3;
                const active = this.engine.getActivePlayer();
                if (active && (active.lastSpeed || 0) > 5) {
                    this.audio.squeak();
                }
            }

            // Ball bounce sound
            const ball = this.engine.ball;
            if (ball && ball.position.y < ball.userData.radius + 0.2 &&
                ball.userData.velocity.y < -2 && !ball.userData.isHeld) {
                this.audio.bounce(Math.abs(ball.userData.velocity.y) / 20);
            }

            // Update HUD
            const activePlayer = this.engine.getActivePlayer();
            if (activePlayer) {
                this.ui.updatePlayerInfo(activePlayer.name, activePlayer.position);
            }

            // Shot meter
            if (this.engine.isShooting) {
                this.ui.showShotMeter(true, this.engine.shotCharge);
            } else {
                this.ui.showShotMeter(false, 0);
            }

            // Action hints
            if (activePlayer) {
                const ctrl = this.engine.controls;
                const gp = ctrl.gamepadConnected;
                const mobile = ctrl.isMobile;
                if (activePlayer.hasBall) {
                    this.ui.setActionHint(
                        mobile  ? 'SHOOT / PASS / LOB' :
                        gp      ? 'A: Shoot | B: Pass | RB: Lob | R3: Cross' :
                                  'SPACE: Shoot | E: Pass | R: Lob | C: Cross'
                    );
                } else {
                    this.ui.setActionHint(
                        mobile  ? 'SWITCH / STEAL' :
                        gp      ? 'LT: Def Stance | Y: Steal | X: Switch' :
                                  'X: Def Stance | F: Steal | Q: Switch'
                    );
                }
                // Stamina bar
                this.ui.updateStamina(activePlayer.stamina || 100);
            }
        } else {
            // Poll controls even in menus so gamepad can navigate
            this.engine.controls.update();
            this._handleMenuGamepad();

            // Render idle background
            this.engine.renderIdle();
        }
    }

    // ── Pause menu ──
    _showPauseMenu() {
        this.engine.pause();
        this.ui.showPauseMenu({
            onResume: () => {
                this.ui.hidePauseMenu();
                this.engine.resume();
            },
            onQuit: () => {
                this.ui.hidePauseMenu();
                this.engine.stop();
                this.mode = 'menu';
                this.audio.stopAmbience();
                this._showMainMenu();
            },
        });
    }

    /**
     * Auto-switch to the home player nearest the ball when opponent has possession.
     * Only switches if currently controlled player is far from action.
     */
    _autoSwitchDefense() {
        const gs = this.engine.gameState;
        if (!gs || gs.possession === 'home' || gs.justScored || gs.inbound) return;

        const ball = this.engine.ball?.position;
        if (!ball) return;

        const active = this.engine.getActivePlayer();
        if (!active) return;

        // Only auto-switch if current player is > 8 units from ball
        const activeDist = Math.sqrt((active.x - ball.x) ** 2 + (active.z - ball.z) ** 2);
        if (activeDist < 8) return;

        // Find nearest home player to the ball
        const home = this.engine.players.filter(p => p.team === 'home');
        let nearest = home[0], nearestDist = 999;
        for (const p of home) {
            const d = Math.sqrt((p.x - ball.x) ** 2 + (p.z - ball.z) ** 2);
            if (d < nearestDist) { nearestDist = d; nearest = p; }
        }

        if (nearest && nearest.id !== active.id) {
            active.isControlled = false;
            active.isHuman = false;
            nearest.isControlled = true;
            nearest.isHuman = true;
        }
    }

    /**
     * Let the gamepad navigate menus: confirm (A), cancel (B), and
     * d-pad / stick to move focus between buttons.
     */
    _handleMenuGamepad() {
        const ctrl = this.engine.controls;
        if (!ctrl.gamepadConnected) return;

        // Confirm = click the focused / primary button
        if (ctrl.actions.confirm) {
            const focused = document.activeElement;
            if (focused && (focused.tagName === 'BUTTON' || focused.tagName === 'SELECT')) {
                focused.click();
                return;
            }
            // Fallback: click the visible primary button
            const primary = document.querySelector('.screen:not(.hidden) .menu-btn.primary:not([disabled])');
            if (primary) { primary.click(); return; }
            const first = document.querySelector('.screen:not(.hidden) .menu-btn:not([disabled])');
            if (first) { first.click(); return; }
        }

        // Cancel = click visible Back button
        if (ctrl.actions.cancel) {
            const back = document.querySelector('.screen:not(.hidden) [id*="back"]');
            if (back) { back.click(); return; }
        }

        // D-pad / stick navigation among buttons within current screen
        if (ctrl.actions.menuDown || ctrl.actions.menuUp) {
            const screen = document.querySelector('.screen:not(.hidden)');
            if (!screen) return;
            const btns = [...screen.querySelectorAll('button:not([disabled]), .team-card, .player-card, select')];
            if (btns.length === 0) return;

            const active = document.activeElement;
            let idx = btns.indexOf(active);
            if (idx < 0) idx = 0;
            else idx += ctrl.actions.menuDown ? 1 : -1;
            idx = ((idx % btns.length) + btns.length) % btns.length;
            btns[idx].focus();
        }
    }

    _showMainMenu() {
        this.mode = 'menu';
        this.engine.stop();
        this.ui.showMainMenu({
            onNewSeason: () => this._startNewSeason(),
            onQuickGame: () => this._showTeamSelect(),
            onHowToPlay: () => this._showHowToPlay(),
        });
    }

    _showHowToPlay() {
        this.ui.showHowToPlay(() => this._showMainMenu());
    }

    // === QUICK GAME ===
    _showTeamSelect() {
        this.ui.showTeamSelect(
            (homeIdx, awayIdx) => {
                const { home, away } = this.season.initializeQuick(homeIdx, awayIdx);
                this._startGame(home, away, { offense: 'balanced', defense: 'man', pace: 'normal' });
            },
            () => this._showMainMenu()
        );
    }

    // === NEW SEASON ===
    _startNewSeason() {
        this.draft = new DraftSystem();
        this.draft.initialize(8);

        this.ui.showDraft(this.draft, (teams) => {
            // Draft complete
            this.season = new SeasonMode();
            this.season.initializeWithDraft(teams);
            this._showSeasonScreen();
        });
    }

    _showSeasonScreen() {
        if (this.season.isSeasonOver() && !this.season.inPlayoffs) {
            this.season.startPlayoffs();
            this._showPlayoffScreen();
            return;
        }

        if (this.season.inPlayoffs) {
            this._showPlayoffScreen();
            return;
        }

        this.mode = 'menu';
        this.engine.stop();

        this.ui.showSeason(this.season, {
            onNextGame: () => this._playNextSeasonGame(),
            onCoaching: () => this._showCoaching(),
            onMainMenu: () => this._showMainMenu(),
        });
    }

    _showCoaching() {
        const team = this.season.getHumanTeam();
        this.ui.showCoaching(
            team,
            this.season.strategy,
            (starters, strategy) => {
                this.season.setStarters(starters);
                this.season.strategy = strategy;
                this._showSeasonScreen();
            },
            () => this._showSeasonScreen()
        );
    }

    _playNextSeasonGame() {
        const game = this.season.advanceToNextHumanGame();

        if (!game) {
            if (!this.season.inPlayoffs) {
                this.season.startPlayoffs();
                this._showPlayoffScreen();
            } else {
                this._showPlayoffScreen();
            }
            return;
        }

        const homeTeam = this.season.teams[game.home];
        const awayTeam = this.season.teams[game.away];

        this._startGame(homeTeam, awayTeam, this.season.strategy, (homeScore, awayScore) => {
            this.season.playGame(game, homeScore, awayScore);
            this._showSeasonScreen();
        });
    }

    // === PLAYOFFS ===
    _showPlayoffScreen() {
        this.mode = 'menu';
        this.engine.stop();

        this.ui.showPlayoffs(this.season, {
            onNextGame: () => this._playNextPlayoffGame(),
            onMainMenu: () => this._showMainMenu(),
        });
    }

    _playNextPlayoffGame() {
        const game = this.season._getNextPlayoffGame();
        if (!game) {
            this._showPlayoffScreen();
            return;
        }

        if (!this.season.isHumanGame(game)) {
            this.season.simulatePlayoffGame(game);
            this._showPlayoffScreen();
            return;
        }

        const homeTeam = this.season.teams[game.home];
        const awayTeam = this.season.teams[game.away];

        this._startGame(homeTeam, awayTeam, this.season.strategy, (homeScore, awayScore) => {
            this.season.playPlayoffGame(game, homeScore, awayScore);
            this._showPlayoffScreen();
        });
    }

    // === GAME ===
    _startGame(homeTeam, awayTeam, strategy, onComplete) {
        this.mode = 'game';
        this.engine.startGame(homeTeam, awayTeam, strategy);

        // Create effects manager (needs the scene)
        this.effects = new EffectsManager(this.engine.scene);

        // HUD
        this.ui.showHUD(homeTeam.name, awayTeam.name);
        this.engine.controls.showTouchControls(this.engine.controls.isMobile);

        // Start crowd ambience
        this.audio.startAmbience();

        // --- Wire game events via EventBus ---
        const bus = this.engine.events;
        bus.clear(); // clear old listeners from previous game

        // Score event → UI update + audio + visual effects
        bus.on(EVENTS.SCORE, ({ homeScore, awayScore, team, points }) => {
            this.ui.updateScore(homeScore, awayScore);

            // Flash scoreboard number
            const el = team === 'home' ? document.getElementById('hud-home-score') : document.getElementById('hud-away-score');
            if (el) {
                el.style.transform = 'scale(1.5)';
                el.style.color = points === 3 ? '#ffd700' : '#4ade80';
                setTimeout(() => { el.style.transform = 'scale(1)'; el.style.color = '#fff'; }, 800);
            }

            // Audio
            this.audio.swish();
            this.audio.crowdCheer(points === 3 ? 3.0 : 2.0);

            // Visual effects at the hoop
            const gs = this.engine.gameState;
            const hoopX = gs.attackDir * (47 - 4) - gs.attackDir * 1;
            this.effects.scoreEffect(hoopX, 10, 0, points);

            // Big announcement
            if (points === 3) {
                this.effects.scoreAnnouncement('THREE POINTER!', '#ffd700');
            }
        });

        // Shot feedback → UI popup + rim sound
        bus.on(EVENTS.SHOT_FEEDBACK, ({ type, timing, contest, quality }) => {
            this.ui.showShotFeedback(type, timing, contest, quality);
            if (type === 'DUNK') {
                this.audio.dunkSlam();
                this.effects.dunkEffect(this.engine.ball.position.x, 10, this.engine.ball.position.z);
                this.effects.scoreAnnouncement('SLAM DUNK!', '#ff4400');
            }
        });

        // Steal → sound
        bus.on(EVENTS.STEAL, () => {
            this.audio.whistle();
        });

        // Block → sound + flash
        bus.on(EVENTS.BLOCK, () => {
            this.audio.rimHit();
            this.effects.screenFlash(0x4488ff, 0.1);
        });

        // Foul → whistle
        bus.on(EVENTS.FOUL, () => {
            this.audio.whistle();
        });

        // --- Legacy callbacks (for systems not yet on EventBus) ---
        this.engine.onClockCallback = (time, quarter, shotClock) => {
            this.ui.updateClock(time, quarter, shotClock);
        };

        this.engine.onQuarterEndCallback = (quarter, isOvertime) => {
            const gs = this.engine.gameState;
            this.audio.buzzer();
            this.ui.showOverlay(
                isOvertime ? 'OVERTIME' : quarter === 3 ? 'HALFTIME' : `END OF Q${quarter - 1}`,
                homeTeam.name, gs.homeScore,
                awayTeam.name, gs.awayScore,
                isOvertime ? 'Tied game! Going to overtime!' : `Quarter ${quarter} starting...`,
                true,
                [{ text: 'CONTINUE', primary: true, onClick: () => {
                    this.ui.hideOverlay();
                    this.ui.screens.hud.classList.remove('hidden');
                    this.engine.resume();
                }}]
            );
            this.engine.pause();
        };

        this.engine.onGameOverCallback = (homeScore, awayScore) => {
            const isWin = homeScore > awayScore;
            this.audio.buzzer();
            this.audio.stopAmbience();
            if (isWin) this.audio.crowdCheer(4);

            const boxScore = this.engine.getBoxScore();
            const mvp = this.engine.getMVP();

            this.ui.showBoxScore(
                isWin ? 'VICTORY!' : 'GAME OVER',
                homeTeam.name, homeScore,
                awayTeam.name, awayScore,
                boxScore, mvp, isWin,
                () => {
                    this.engine.stop();
                    this.mode = 'menu';
                    if (onComplete) onComplete(homeScore, awayScore);
                    else this._showMainMenu();
                }
            );
        };
    }
}

// Boot
window.addEventListener('DOMContentLoaded', () => {
    new App();
});
