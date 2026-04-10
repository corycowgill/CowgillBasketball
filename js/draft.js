// === PLAYER DRAFT SYSTEM ===
import { generatePlayer, POSITIONS, TEAM_DATA, getStatColor } from './utils.js';

export class DraftSystem {
    constructor() {
        this.playerPool = [];
        this.teams = [];
        this.currentPick = 0;
        this.currentRound = 0;
        this.totalRounds = 3; // 3 rounds = 15 players per team
        this.humanTeamIndex = 0;
        this.selectedPlayer = null;
        this.onDraftComplete = null;
        this.onPickMade = null;
    }

    initialize(numTeams = 8) {
        // Generate player pool (much larger than needed)
        this.playerPool = [];
        const playersPerPosition = numTeams * 2; // ~16 players per position
        for (const pos of POSITIONS) {
            for (let i = 0; i < playersPerPosition; i++) {
                this.playerPool.push(generatePlayer(pos));
            }
        }
        // Sort by overall
        this.playerPool.sort((a, b) => b.overall - a.overall);

        // Initialize teams
        this.teams = [];
        for (let i = 0; i < numTeams; i++) {
            this.teams.push({
                ...TEAM_DATA[i],
                roster: [],
                index: i,
            });
        }

        this.currentRound = 1;
        this.currentPick = 0;
        this.humanTeamIndex = 0; // Player is first team
    }

    get isHumanTurn() {
        return this.getCurrentTeamIndex() === this.humanTeamIndex;
    }

    getCurrentTeamIndex() {
        // Snake draft: round 1 goes 0-7, round 2 goes 7-0, round 3 goes 0-7...
        if (this.currentRound % 2 === 1) {
            return this.currentPick;
        } else {
            return this.teams.length - 1 - this.currentPick;
        }
    }

    get isDraftOver() {
        return this.currentRound > this.totalRounds;
    }

    selectPlayer(playerId) {
        this.selectedPlayer = this.playerPool.find(p => p.id === playerId);
    }

    draftSelectedPlayer() {
        if (!this.selectedPlayer) return null;
        return this.draftPlayer(this.selectedPlayer.id);
    }

    draftPlayer(playerId) {
        const player = this.playerPool.find(p => p.id === playerId);
        if (!player) return null;

        const teamIdx = this.getCurrentTeamIndex();
        const team = this.teams[teamIdx];

        // Add to roster
        team.roster.push(player);

        // Remove from pool
        this.playerPool = this.playerPool.filter(p => p.id !== playerId);

        const pick = { player, team, round: this.currentRound, pick: this.currentPick + 1 };

        if (this.onPickMade) {
            this.onPickMade(pick);
        }

        // Advance
        this.currentPick++;
        if (this.currentPick >= this.teams.length) {
            this.currentPick = 0;
            this.currentRound++;
        }

        // AI picks
        if (!this.isDraftOver && !this.isHumanTurn) {
            this._aiPick();
        }

        if (this.isDraftOver && this.onDraftComplete) {
            this.onDraftComplete(this.teams);
        }

        this.selectedPlayer = null;
        return pick;
    }

    _aiPick() {
        while (!this.isDraftOver && !this.isHumanTurn) {
            const teamIdx = this.getCurrentTeamIndex();
            const team = this.teams[teamIdx];

            // AI drafts: fill positions first, then best available
            const neededPositions = this._getTeamNeeds(team);
            let pick;

            if (neededPositions.length > 0) {
                // Find best player at needed position
                pick = this.playerPool.find(p => neededPositions.includes(p.position));
            }
            if (!pick) {
                // Best available
                pick = this.playerPool[0];
            }
            if (!pick) break;

            this.draftPlayer(pick.id);
        }
    }

    _getTeamNeeds(team) {
        const posCount = {};
        POSITIONS.forEach(p => posCount[p] = 0);
        team.roster.forEach(p => posCount[p.position]++);

        const needs = [];
        POSITIONS.forEach(p => {
            if (posCount[p] < 1) needs.push(p); // Need at least 1 of each
        });
        if (needs.length === 0) {
            POSITIONS.forEach(p => {
                if (posCount[p] < 2) needs.push(p); // Then 2 of each
            });
        }
        return needs;
    }

    getHumanRoster() {
        return this.teams[this.humanTeamIndex].roster;
    }

    renderPlayerPool(container) {
        container.innerHTML = '';
        const pool = this.playerPool.slice(0, 30); // Show top 30

        for (const p of pool) {
            const card = document.createElement('div');
            card.className = 'player-card';
            card.dataset.id = p.id;
            card.innerHTML = `
                <span class="pos">${p.position}</span>
                <span class="name">${p.name}</span>
                <span class="ovr">${p.overall}</span>
            `;
            if (this.selectedPlayer?.id === p.id) card.classList.add('selected');
            card.addEventListener('click', () => {
                container.querySelectorAll('.player-card').forEach(c => c.classList.remove('selected'));
                card.classList.add('selected');
                this.selectPlayer(p.id);
                this.renderPlayerDetail(document.getElementById('draft-player-detail'));
            });
            container.appendChild(card);
        }
    }

    renderPlayerDetail(container) {
        const p = this.selectedPlayer;
        if (!p) {
            container.innerHTML = '<p>Select a player to see details</p>';
            return;
        }

        const stats = Object.entries(p.stats);
        container.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <strong style="font-size:1.1rem;">${p.name}</strong>
                    <span style="color:#ffd700; margin-left:8px;">${p.position}</span>
                </div>
                <div>
                    <span style="color:#8892b0; font-size:0.85rem;">${p.heightStr}</span>
                    <span style="color:#4ade80; font-weight:700; margin-left:12px; font-size:1.2rem;">OVR ${p.overall}</span>
                </div>
            </div>
            <div class="detail-stats">
                ${stats.map(([key, val]) => `
                    <div class="stat-bar-container">
                        <div class="stat-label">${key}</div>
                        <div class="stat-bar">
                            <div class="stat-bar-fill" style="width:${val}%; background:${getStatColor(val)};"></div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    renderRoster(container, roster) {
        container.innerHTML = '';
        if (!roster) roster = this.getHumanRoster();

        for (const p of roster) {
            const card = document.createElement('div');
            card.className = 'roster-card';
            card.innerHTML = `
                <span class="pos">${p.position}</span>
                <span>${p.name}</span>
                <span style="margin-left:auto; color:#4ade80;">${p.overall}</span>
            `;
            container.appendChild(card);
        }

        if (roster.length === 0) {
            container.innerHTML = '<p style="color:#556; font-size:0.85rem; padding:8px;">No players yet</p>';
        }
    }
}
