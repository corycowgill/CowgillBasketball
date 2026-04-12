// === UI MANAGER - All screen management and HUD ===
import { TEAM_DATA, POSITIONS, getStatColor } from './utils.js';

export class UIManager {
    constructor() {
        this.screens = {
            loading: document.getElementById('loading-screen'),
            mainMenu: document.getElementById('main-menu'),
            howToPlay: document.getElementById('how-to-play-screen'),
            teamSelect: document.getElementById('team-select-screen'),
            draft: document.getElementById('draft-screen'),
            coaching: document.getElementById('coaching-screen'),
            season: document.getElementById('season-screen'),
            hud: document.getElementById('game-hud'),
            overlay: document.getElementById('overlay-screen'),
            playoff: document.getElementById('playoff-screen'),
        };

        this.hudElements = {
            homeName: document.getElementById('hud-home-name'),
            homeScore: document.getElementById('hud-home-score'),
            awayName: document.getElementById('hud-away-name'),
            awayScore: document.getElementById('hud-away-score'),
            clock: document.getElementById('hud-clock'),
            quarter: document.getElementById('hud-quarter'),
            shotClock: document.getElementById('hud-shot-clock'),
            currentPlayer: document.getElementById('hud-current-player'),
            currentPos: document.getElementById('hud-current-pos'),
            shotMeterContainer: document.getElementById('shot-meter-container'),
            shotMeterFill: document.getElementById('shot-meter-fill'),
            actionHint: document.getElementById('action-hint'),
        };

        this._selectedHomeTeam = 0;
        this._selectedAwayTeam = 1;
        this._notifTimer = null;
    }

    // === GAMEPAD NOTIFICATION ===
    showGamepadNotification(connected, name) {
        let toast = document.getElementById('gamepad-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'gamepad-toast';
            toast.style.cssText = `
                position: fixed; bottom: 30px; left: 50%; transform: translateX(-50%) translateY(80px);
                background: rgba(20,20,40,0.95); border: 1px solid rgba(255,107,53,0.5);
                border-radius: 10px; padding: 12px 24px; z-index: 9999;
                display: flex; align-items: center; gap: 12px;
                font-size: 0.9rem; color: #fff; pointer-events: none;
                transition: transform 0.4s cubic-bezier(0.16,1,0.3,1), opacity 0.4s;
                opacity: 0;
            `;
            document.body.appendChild(toast);
        }

        const icon = connected ? '\uD83C\uDFAE' : '\u274C'; // gamepad / X emoji
        toast.innerHTML = `<span style="font-size:1.4rem;">${icon}</span>
            <span><strong>${connected ? name : 'Controller'}</strong> ${connected ? 'connected' : 'disconnected'}</span>`;

        // Slide in
        requestAnimationFrame(() => {
            toast.style.transform = 'translateX(-50%) translateY(0)';
            toast.style.opacity = '1';
        });

        // Slide out after 3s
        clearTimeout(this._notifTimer);
        this._notifTimer = setTimeout(() => {
            toast.style.transform = 'translateX(-50%) translateY(80px)';
            toast.style.opacity = '0';
        }, 3000);
    }

    hideAll() {
        Object.values(this.screens).forEach(s => {
            if (s) s.classList.add('hidden');
        });
    }

    show(screenName) {
        this.hideAll();
        if (this.screens[screenName]) {
            this.screens[screenName].classList.remove('hidden');
        }
    }

    showLoading() { this.show('loading'); }

    hideLoading() {
        this.screens.loading?.classList.add('hidden');
    }

    // === MAIN MENU ===
    showMainMenu(callbacks) {
        this.show('mainMenu');

        document.getElementById('btn-new-season').onclick = callbacks.onNewSeason;
        document.getElementById('btn-quick-game').onclick = callbacks.onQuickGame;
        document.getElementById('btn-how-to-play').onclick = callbacks.onHowToPlay;
    }

    // === HOW TO PLAY ===
    showHowToPlay(onBack) {
        this.show('howToPlay');
        document.getElementById('btn-back-howto').onclick = onBack;
    }

    // === TEAM SELECT ===
    showTeamSelect(onStart, onBack) {
        this.show('teamSelect');

        const homeList = document.getElementById('home-team-list');
        const awayList = document.getElementById('away-team-list');

        this._renderTeamCards(homeList, this._selectedHomeTeam, (idx) => {
            this._selectedHomeTeam = idx;
            this._renderTeamCards(homeList, idx);
        });
        this._renderTeamCards(awayList, this._selectedAwayTeam, (idx) => {
            this._selectedAwayTeam = idx;
            this._renderTeamCards(awayList, idx);
        });

        document.getElementById('btn-start-quickgame').onclick = () => {
            onStart(this._selectedHomeTeam, this._selectedAwayTeam);
        };
        document.getElementById('btn-back-teamselect').onclick = onBack;
    }

    _renderTeamCards(container, selectedIdx, onSelect) {
        container.innerHTML = '';
        TEAM_DATA.forEach((team, i) => {
            const card = document.createElement('div');
            card.className = `team-card ${i === selectedIdx ? 'selected' : ''}`;
            card.innerHTML = `
                <div class="team-color-swatch" style="background:${team.color1};"></div>
                <span class="team-card-name">${team.city} ${team.name}</span>
            `;
            card.onclick = () => {
                if (onSelect) onSelect(i);
            };
            container.appendChild(card);
        });
    }

    // === DRAFT ===
    showDraft(draftSystem, onDraft) {
        this.show('draft');

        const updateDraftUI = () => {
            document.getElementById('draft-round').textContent = `Round ${draftSystem.currentRound}`;
            document.getElementById('draft-pick').textContent = `Pick ${draftSystem.currentPick + 1}`;
            const teamIdx = draftSystem.getCurrentTeamIndex();
            const team = draftSystem.teams[teamIdx];
            document.getElementById('draft-team-name').textContent = `${team.city} ${team.name}`;

            draftSystem.renderPlayerPool(document.getElementById('draft-player-pool'));
            draftSystem.renderRoster(document.getElementById('draft-your-roster'));

            const btn = document.getElementById('btn-draft-player');
            btn.disabled = !draftSystem.selectedPlayer || !draftSystem.isHumanTurn;
        };

        document.getElementById('btn-draft-player').onclick = () => {
            if (draftSystem.isHumanTurn && draftSystem.selectedPlayer) {
                draftSystem.draftSelectedPlayer();
                if (draftSystem.isDraftOver) {
                    onDraft(draftSystem.teams);
                } else {
                    updateDraftUI();
                }
            }
        };

        // Enable/disable draft button when player selected
        const poolContainer = document.getElementById('draft-player-pool');
        poolContainer.addEventListener('click', () => {
            setTimeout(() => {
                const btn = document.getElementById('btn-draft-player');
                btn.disabled = !draftSystem.selectedPlayer || !draftSystem.isHumanTurn;
            }, 10);
        });

        updateDraftUI();
    }

    // === COACHING ===
    showCoaching(team, strategy, onStart, onBack) {
        this.show('coaching');

        const starters = team.starters || team.roster.slice(0, 5);
        const bench = team.roster.filter(p => !starters.find(s => s.id === p.id));
        const positions = ['PG', 'SG', 'SF', 'PF', 'C'];

        let activeSlot = null;
        let currentStarters = [...starters];

        const renderLineup = () => {
            positions.forEach((pos, i) => {
                const slotEl = document.getElementById(`slot-${pos.toLowerCase()}`);
                if (currentStarters[i]) {
                    slotEl.textContent = `${currentStarters[i].name} (${currentStarters[i].overall})`;
                } else {
                    slotEl.textContent = 'Empty';
                }
            });
        };

        const renderBench = () => {
            const benchEl = document.getElementById('bench-players');
            const currentBench = team.roster.filter(p => !currentStarters.find(s => s.id === p.id));
            benchEl.innerHTML = '';
            currentBench.forEach(p => {
                const el = document.createElement('div');
                el.className = 'bench-player';
                el.innerHTML = `<span style="color:#ffd700;font-weight:700;width:25px;">${p.position}</span><span>${p.name}</span><span style="margin-left:auto;color:#4ade80;">${p.overall}</span>`;
                el.onclick = () => {
                    if (activeSlot !== null) {
                        // Swap with starter
                        const old = currentStarters[activeSlot];
                        currentStarters[activeSlot] = p;
                        renderLineup();
                        renderBench();
                        activeSlot = null;
                        document.querySelectorAll('.lineup-slot').forEach(s => s.classList.remove('active'));
                    }
                };
                benchEl.appendChild(el);
            });
        };

        renderLineup();
        renderBench();

        // Click on lineup slot to swap
        document.querySelectorAll('.lineup-slot').forEach((slot, i) => {
            slot.onclick = () => {
                document.querySelectorAll('.lineup-slot').forEach(s => s.classList.remove('active'));
                slot.classList.add('active');
                activeSlot = i;
            };
        });

        // Strategy
        document.getElementById('offense-strategy').value = strategy.offense;
        document.getElementById('defense-strategy').value = strategy.defense;
        document.getElementById('pace-strategy').value = strategy.pace;

        document.getElementById('btn-start-game').onclick = () => {
            strategy.offense = document.getElementById('offense-strategy').value;
            strategy.defense = document.getElementById('defense-strategy').value;
            strategy.pace = document.getElementById('pace-strategy').value;
            team.starters = currentStarters;
            onStart(currentStarters, strategy);
        };

        document.getElementById('btn-back-coaching').onclick = onBack;
    }

    // === SEASON SCREEN ===
    showSeason(seasonMode, callbacks) {
        this.show('season');
        document.getElementById('season-year').textContent = seasonMode.seasonYear;

        // Tabs
        const tabs = document.querySelectorAll('.tab-btn');
        const contents = {
            schedule: document.getElementById('tab-schedule'),
            standings: document.getElementById('tab-standings'),
            roster: document.getElementById('tab-roster'),
        };

        tabs.forEach(tab => {
            tab.onclick = () => {
                tabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                Object.values(contents).forEach(c => c.classList.add('hidden'));
                contents[tab.dataset.tab].classList.remove('hidden');
            };
        });
        // Default to schedule
        tabs[0].click();

        // Schedule
        this._renderSchedule(seasonMode);

        // Standings
        this._renderStandings(seasonMode);

        // Roster
        this._renderSeasonRoster(seasonMode);

        // Buttons
        document.getElementById('btn-next-game').onclick = callbacks.onNextGame;
        document.getElementById('btn-season-coach').onclick = callbacks.onCoaching;
        document.getElementById('btn-season-menu').onclick = callbacks.onMainMenu;
    }

    _renderSchedule(seasonMode) {
        const container = document.getElementById('season-schedule');
        container.innerHTML = '';
        const schedule = seasonMode.getScheduleForDisplay();
        const humanIdx = seasonMode.humanTeamIndex;

        for (const g of schedule) {
            if (!g.isHuman) continue; // Only show human games
            const div = document.createElement('div');
            div.className = `schedule-game ${g.isNext ? 'next' : ''} ${g.played ? 'played' : ''}`;

            const isHome = g.home === humanIdx;
            const opponentName = isHome ? g.awayName : g.homeName;
            const location = isHome ? 'HOME' : 'AWAY';

            let resultStr = '';
            if (g.played) {
                const ourScore = isHome ? g.homeScore : g.awayScore;
                const theirScore = isHome ? g.awayScore : g.homeScore;
                const won = ourScore > theirScore;
                resultStr = `<span class="result ${won ? '' : 'loss'}">${won ? 'W' : 'L'} ${ourScore}-${theirScore}</span>`;
            } else if (g.isNext) {
                resultStr = '<span style="color:#ff6b35;">NEXT</span>';
            }

            div.innerHTML = `
                <span class="game-num">#${g.gameNum}</span>
                <span class="matchup">${location} vs ${opponentName}</span>
                ${resultStr}
            `;
            container.appendChild(div);
        }
    }

    _renderStandings(seasonMode) {
        const container = document.getElementById('season-standings');
        const standings = seasonMode.getStandings();
        const humanIdx = seasonMode.humanTeamIndex;

        container.innerHTML = `
            <table>
                <tr><th>#</th><th>TEAM</th><th>W</th><th>L</th><th>PCT</th><th>PF</th><th>PA</th></tr>
                ${standings.map((s, i) => `
                    <tr class="${s.teamIndex === humanIdx ? 'your-team' : ''}">
                        <td>${i + 1}</td>
                        <td>${s.team.city} ${s.team.name}</td>
                        <td>${s.wins}</td>
                        <td>${s.losses}</td>
                        <td>${s.pct}</td>
                        <td>${s.pointsFor}</td>
                        <td>${s.pointsAgainst}</td>
                    </tr>
                `).join('')}
            </table>
        `;
    }

    _renderSeasonRoster(seasonMode) {
        const container = document.getElementById('season-roster');
        const team = seasonMode.getHumanTeam();
        const starters = team.starters || team.roster.slice(0, 5);

        container.innerHTML = `
            <div class="roster-player-row header">
                <span></span><span>NAME</span><span>OVR</span>
                <span>SPD</span><span>SHT</span><span>3PT</span>
                <span>DEF</span><span>PAS</span><span>REB</span>
            </div>
            ${team.roster.map(p => {
                const isStarter = starters.find(s => s.id === p.id);
                return `
                    <div class="roster-player-row" style="${isStarter ? 'color:#ffd700;' : ''}">
                        <span>${p.position}</span>
                        <span>${p.name}${isStarter ? ' *' : ''}</span>
                        <span style="color:#4ade80;">${p.overall}</span>
                        <span>${p.stats.speed}</span>
                        <span>${p.stats.shooting}</span>
                        <span>${p.stats.three}</span>
                        <span>${p.stats.defense}</span>
                        <span>${p.stats.passing}</span>
                        <span>${p.stats.rebounding}</span>
                    </div>
                `;
            }).join('')}
        `;
    }

    // === GAME HUD ===
    showHUD(homeName, awayName) {
        this.hideAll();
        this.screens.hud.classList.remove('hidden');
        this.hudElements.homeName.textContent = homeName;
        this.hudElements.awayName.textContent = awayName;
        this.updateScore(0, 0);
    }

    updateScore(home, away) {
        this.hudElements.homeScore.textContent = home;
        this.hudElements.awayScore.textContent = away;
    }

    updateClock(time, quarter, shotClock) {
        this.hudElements.clock.textContent = time;
        this.hudElements.quarter.textContent = quarter;
        this.hudElements.shotClock.textContent = shotClock;

        // Flash shot clock when low
        if (shotClock <= 5) {
            this.hudElements.shotClock.style.color = '#ff0000';
            this.hudElements.shotClock.style.fontSize = '1.4rem';
        } else {
            this.hudElements.shotClock.style.color = '#ff4444';
            this.hudElements.shotClock.style.fontSize = '1.2rem';
        }
    }

    updatePlayerInfo(name, position) {
        this.hudElements.currentPlayer.textContent = name;
        this.hudElements.currentPos.textContent = position;
    }

    showShotMeter(show, charge) {
        this.hudElements.shotMeterContainer.classList.toggle('hidden', !show);
        if (show) {
            this.hudElements.shotMeterFill.style.width = `${charge * 100}%`;
        }
    }

    setActionHint(text) {
        this.hudElements.actionHint.textContent = text;
    }

    updateStamina(value) {
        let bar = document.getElementById('stamina-bar');
        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'stamina-bar';
            bar.style.cssText = 'position:fixed;bottom:50px;left:50%;transform:translateX(-50%);width:120px;height:6px;background:rgba(255,255,255,0.15);border-radius:3px;z-index:55;pointer-events:none;';
            const fill = document.createElement('div');
            fill.id = 'stamina-fill';
            fill.style.cssText = 'height:100%;border-radius:3px;transition:width 0.1s;';
            bar.appendChild(fill);
            document.body.appendChild(bar);
        }
        const fill = document.getElementById('stamina-fill');
        fill.style.width = value + '%';
        fill.style.background = value > 50 ? '#4ade80' : value > 20 ? '#fbbf24' : '#ef4444';
    }

    showShotFeedback(type, timing, contest, quality) {
        let el = document.getElementById('shot-feedback');
        if (!el) {
            el = document.createElement('div');
            el.id = 'shot-feedback';
            el.style.cssText = `
                position:fixed;top:35%;left:50%;transform:translate(-50%,-50%);
                text-align:center;z-index:55;pointer-events:none;
                font-weight:800;letter-spacing:2px;text-transform:uppercase;
                transition:opacity 0.5s;
            `;
            document.body.appendChild(el);
        }

        const timingColor = timing === 'Perfect' ? '#4ade80' : timing === 'Good' ? '#fbbf24' : '#ef4444';
        const contestColor = contest === 'Wide Open' ? '#4ade80' : contest === 'Open' ? '#a3e635' :
                             contest === 'Contested' ? '#fb923c' : '#ef4444';

        el.innerHTML = `
            <div style="font-size:1.6rem;color:${timingColor};text-shadow:0 2px 8px rgba(0,0,0,0.7);">${timing}</div>
            <div style="font-size:1rem;color:${contestColor};text-shadow:0 2px 8px rgba(0,0,0,0.7);margin-top:2px;">${contest} ${type}</div>
        `;
        el.style.opacity = '1';

        clearTimeout(this._shotFeedbackTimer);
        this._shotFeedbackTimer = setTimeout(() => {
            el.style.opacity = '0';
        }, 1200);
    }

    // === OVERLAY (HALFTIME / GAME OVER) ===
    showOverlay(title, homeTeam, homeScore, awayTeam, awayScore, message, isWin, buttons) {
        this.screens.overlay.classList.remove('hidden');

        document.getElementById('overlay-title').textContent = title;
        document.getElementById('overlay-scores').innerHTML = `
            <div class="score-team">
                <span class="name">${homeTeam}</span>
                ${homeScore}
            </div>
            <span class="score-vs">-</span>
            <div class="score-team">
                <span class="name">${awayTeam}</span>
                ${awayScore}
            </div>
        `;
        const msgEl = document.getElementById('overlay-message');
        msgEl.textContent = message;
        msgEl.className = `overlay-message ${isWin ? '' : 'loss'}`;

        const actionsEl = document.getElementById('overlay-actions');
        actionsEl.innerHTML = '';
        buttons.forEach(({ text, primary, onClick }) => {
            const btn = document.createElement('button');
            btn.className = `menu-btn ${primary ? 'primary' : ''}`;
            btn.textContent = text;
            btn.onclick = onClick;
            actionsEl.appendChild(btn);
        });
    }

    hideOverlay() {
        this.screens.overlay.classList.add('hidden');
    }

    // === PLAYOFFS ===
    showPlayoffs(seasonMode, callbacks) {
        this.show('playoff');
        const bracket = seasonMode.playoffBracket;
        if (!bracket) return;

        const container = document.getElementById('playoff-bracket');
        const humanIdx = seasonMode.humanTeamIndex;
        container.innerHTML = '';

        // Semis
        const semisDiv = document.createElement('div');
        semisDiv.className = 'bracket-round';
        semisDiv.innerHTML = '<h4>SEMIFINALS</h4>';
        for (const game of bracket.semis) {
            semisDiv.appendChild(this._renderBracketMatchup(game, seasonMode, humanIdx));
        }
        container.appendChild(semisDiv);

        // Finals
        if (bracket.finals) {
            const finalsDiv = document.createElement('div');
            finalsDiv.className = 'bracket-round';
            finalsDiv.innerHTML = '<h4>FINALS</h4>';
            finalsDiv.appendChild(this._renderBracketMatchup(bracket.finals, seasonMode, humanIdx));
            container.appendChild(finalsDiv);

            if (bracket.champion != null) {
                const champDiv = document.createElement('div');
                champDiv.className = 'bracket-round';
                champDiv.innerHTML = `<h4>CHAMPION</h4>
                    <div class="bracket-matchup" style="border-color:#ffd700;">
                        <div class="bracket-team winner ${bracket.champion === humanIdx ? 'your-team' : ''}">
                            ${seasonMode.teams[bracket.champion].city} ${seasonMode.teams[bracket.champion].name}
                        </div>
                    </div>`;
                container.appendChild(champDiv);
            }
        }

        const nextGame = seasonMode._getNextPlayoffGame();
        const btnNext = document.getElementById('btn-playoff-next');
        if (nextGame && !seasonMode.isPlayoffsOver()) {
            btnNext.classList.remove('hidden');
            btnNext.onclick = callbacks.onNextGame;
        } else {
            btnNext.classList.add('hidden');
        }
        document.getElementById('btn-playoff-menu').onclick = callbacks.onMainMenu;
    }

    _renderBracketMatchup(game, seasonMode, humanIdx) {
        const div = document.createElement('div');
        div.className = 'bracket-matchup';
        const homeTeam = seasonMode.teams[game.home];
        const awayTeam = seasonMode.teams[game.away];

        div.innerHTML = `
            <div class="bracket-team ${game.winner === game.home ? 'winner' : ''} ${game.home === humanIdx ? 'your-team' : ''}">
                <span>${homeTeam.city} ${homeTeam.name}</span>
                <span>${game.played ? game.homeScore : ''}</span>
            </div>
            <div class="bracket-divider"></div>
            <div class="bracket-team ${game.winner === game.away ? 'winner' : ''} ${game.away === humanIdx ? 'your-team' : ''}">
                <span>${awayTeam.city} ${awayTeam.name}</span>
                <span>${game.played ? game.awayScore : ''}</span>
            </div>
        `;
        return div;
    }

    // === PAUSE MENU ===
    showPauseMenu(callbacks) {
        let el = document.getElementById('pause-menu');
        if (!el) {
            el = document.createElement('div');
            el.id = 'pause-menu';
            el.className = 'screen';
            el.style.zIndex = '120';
            el.innerHTML = `
                <div class="modal-container" style="max-width:400px;text-align:center;">
                    <h2 style="font-size:2rem;color:#ff6b35;letter-spacing:4px;margin-bottom:20px;">PAUSED</h2>
                    <div class="menu-buttons">
                        <button class="menu-btn primary" id="btn-pause-resume">RESUME</button>
                        <button class="menu-btn" id="btn-pause-quit">QUIT TO MENU</button>
                    </div>
                </div>
            `;
            document.body.appendChild(el);
        }
        el.classList.remove('hidden');
        document.getElementById('btn-pause-resume').onclick = callbacks.onResume;
        document.getElementById('btn-pause-quit').onclick = callbacks.onQuit;
    }

    hidePauseMenu() {
        const el = document.getElementById('pause-menu');
        if (el) el.classList.add('hidden');
    }

    // === BOX SCORE ===
    showBoxScore(title, homeTeam, homeScore, awayTeam, awayScore, boxScore, mvp, isWin, onContinue) {
        let el = document.getElementById('box-score-screen');
        if (!el) {
            el = document.createElement('div');
            el.id = 'box-score-screen';
            el.className = 'screen';
            el.style.zIndex = '110';
            document.body.appendChild(el);
        }
        el.classList.remove('hidden');

        const homePlayers = boxScore.filter(p => p.team === 'home');
        const awayPlayers = boxScore.filter(p => p.team === 'away');

        const renderTeamBox = (teamName, players) => `
            <div style="flex:1;min-width:280px;">
                <h3 style="color:#ff6b35;font-size:0.85rem;letter-spacing:2px;margin-bottom:8px;">${teamName}</h3>
                <table style="width:100%;border-collapse:collapse;font-size:0.78rem;">
                    <tr style="color:#8892b0;">
                        <th style="text-align:left;padding:4px;">PLAYER</th>
                        <th style="padding:4px;">PTS</th>
                        <th style="padding:4px;">REB</th>
                        <th style="padding:4px;">AST</th>
                        <th style="padding:4px;">STL</th>
                        <th style="padding:4px;">BLK</th>
                        <th style="padding:4px;">FG</th>
                        <th style="padding:4px;">3PT</th>
                    </tr>
                    ${players.map(p => `
                        <tr style="border-top:1px solid rgba(255,255,255,0.06);${p.id === mvp?.id ? 'color:#ffd700;' : ''}">
                            <td style="padding:4px;text-align:left;">${p.position} ${p.name.split(' ')[1] || p.name}</td>
                            <td style="padding:4px;text-align:center;">${p.points}</td>
                            <td style="padding:4px;text-align:center;">${p.rebounds}</td>
                            <td style="padding:4px;text-align:center;">${p.assists}</td>
                            <td style="padding:4px;text-align:center;">${p.steals}</td>
                            <td style="padding:4px;text-align:center;">${p.blocks}</td>
                            <td style="padding:4px;text-align:center;">${p.fgMade}/${p.fgAttempted}</td>
                            <td style="padding:4px;text-align:center;">${p.threePtMade}/${p.threePtAttempted}</td>
                        </tr>
                    `).join('')}
                </table>
            </div>
        `;

        el.innerHTML = `
            <div class="modal-container wide" style="max-width:900px;">
                <h2 style="text-align:center;font-size:2rem;color:#ff6b35;letter-spacing:3px;">${title}</h2>
                <div style="text-align:center;font-size:2.5rem;font-weight:800;margin:15px 0;">
                    <span style="${isWin ? 'color:#4ade80;' : 'color:#ccc;'}">${homeTeam}: ${homeScore}</span>
                    <span style="color:#ff6b35;margin:0 15px;">-</span>
                    <span style="${!isWin ? 'color:#4ade80;' : 'color:#ccc;'}">${awayScore} :${awayTeam}</span>
                </div>
                ${mvp ? `<div style="text-align:center;color:#ffd700;font-size:1rem;letter-spacing:2px;margin-bottom:15px;">
                    \u2605 MVP: ${mvp.name} \u2014 ${mvp.gameStats.points} PTS, ${mvp.gameStats.rebounds} REB, ${mvp.gameStats.assists} AST \u2605
                </div>` : ''}
                <div style="display:flex;gap:20px;flex-wrap:wrap;margin:10px 0 20px;">
                    ${renderTeamBox(homeTeam, homePlayers)}
                    ${renderTeamBox(awayTeam, awayPlayers)}
                </div>
                <div style="text-align:center;">
                    <button class="menu-btn primary" id="btn-box-continue">CONTINUE</button>
                </div>
            </div>
        `;
        document.getElementById('btn-box-continue').onclick = () => {
            el.classList.add('hidden');
            onContinue();
        };
    }
}
