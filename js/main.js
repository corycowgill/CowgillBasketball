// === MAIN ENTRY POINT - Cowgill Basketball ===
import { GameEngine } from './gameEngine.js';
import { UIManager } from './ui.js';
import { DraftSystem } from './draft.js';
import { SeasonMode } from './season.js';
import { TEAM_DATA } from './utils.js';

class App {
    constructor() {
        this.canvas = document.getElementById('game-canvas');
        this.engine = new GameEngine(this.canvas);
        this.ui = new UIManager();
        this.draft = new DraftSystem();
        this.season = new SeasonMode();
        this.mode = 'menu'; // 'menu', 'game', 'season'

        this._lastTime = 0;
        this._animFrame = null;

        this._init();
    }

    _init() {
        // Gamepad connection notification
        this.engine.controls.onGamepadChange = (connected, name) => {
            this.ui.showGamepadNotification(connected, name);
        };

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
            this.engine.update(dt);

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

            // Action hints – adapt to input method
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

        // HUD
        this.ui.showHUD(homeTeam.name, awayTeam.name);
        this.engine.controls.showTouchControls(this.engine.controls.isMobile);

        // Callbacks
        this.engine.onScoreCallback = (home, away, team, points) => {
            this.ui.updateScore(home, away);

            // Flash score
            const el = team === 'home' ? document.getElementById('hud-home-score') : document.getElementById('hud-away-score');
            el.style.transform = 'scale(1.5)';
            el.style.color = points === 3 ? '#ffd700' : '#4ade80';
            setTimeout(() => {
                el.style.transform = 'scale(1)';
                el.style.color = '#fff';
            }, 800);
        };

        this.engine.onClockCallback = (time, quarter, shotClock) => {
            this.ui.updateClock(time, quarter, shotClock);
        };

        this.engine.onQuarterEndCallback = (quarter, isOvertime) => {
            const gs = this.engine.gameState;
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
            this.ui.showOverlay(
                'GAME OVER',
                homeTeam.name, homeScore,
                awayTeam.name, awayScore,
                isWin ? 'VICTORY!' : 'DEFEAT',
                isWin,
                [
                    {
                        text: onComplete ? 'CONTINUE' : 'MAIN MENU',
                        primary: true,
                        onClick: () => {
                            this.ui.hideOverlay();
                            this.engine.stop();
                            this.mode = 'menu';
                            if (onComplete) {
                                onComplete(homeScore, awayScore);
                            } else {
                                this._showMainMenu();
                            }
                        }
                    }
                ]
            );
        };

        // Shot feedback popup
        this.engine.onShotFeedbackCallback = (type, timing, contest, quality) => {
            this.ui.showShotFeedback(type, timing, contest, quality);
        };
    }
}

// Boot
window.addEventListener('DOMContentLoaded', () => {
    new App();
});
