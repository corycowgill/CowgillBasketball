// === SEASON MODE ===
import { TEAM_DATA, generateTeamRoster } from './utils.js';

export class SeasonMode {
    constructor() {
        this.teams = [];
        this.schedule = [];
        this.currentGameIndex = 0;
        this.humanTeamIndex = 0;
        this.standings = {};
        this.inPlayoffs = false;
        this.playoffBracket = null;
        this.playoffRound = 0;
        this.seasonYear = 2026;
        this.strategy = {
            offense: 'balanced',
            defense: 'man',
            pace: 'normal',
        };
    }

    initializeWithDraft(draftTeams) {
        // Use draft results to set up teams
        this.teams = draftTeams.map((t, i) => ({
            name: t.name,
            city: t.city,
            color1: t.color1,
            color2: t.color2,
            roster: t.roster,
            starters: this._autoSetStarters(t.roster),
            index: i,
        }));

        this.humanTeamIndex = 0;
        this._generateSchedule();
        this._initStandings();
    }

    initializeQuick(homeIdx, awayIdx) {
        // Quick game with auto-generated rosters
        this.teams = TEAM_DATA.map((t, i) => {
            const roster = generateTeamRoster(i);
            return {
                name: t.name,
                city: t.city,
                color1: t.color1,
                color2: t.color2,
                roster,
                starters: this._autoSetStarters(roster),
                index: i,
            };
        });
        this.schedule = [];
        this._initStandings();
        return { home: this.teams[homeIdx], away: this.teams[awayIdx] };
    }

    _autoSetStarters(roster) {
        const starters = [];
        const positions = ['PG', 'SG', 'SF', 'PF', 'C'];
        const used = new Set();

        for (const pos of positions) {
            const candidates = roster
                .filter(p => p.position === pos && !used.has(p.id))
                .sort((a, b) => b.overall - a.overall);
            if (candidates.length > 0) {
                starters.push(candidates[0]);
                used.add(candidates[0].id);
            }
        }

        // Fill any remaining spots
        while (starters.length < 5) {
            const remaining = roster.filter(p => !used.has(p.id)).sort((a, b) => b.overall - a.overall);
            if (remaining.length > 0) {
                starters.push(remaining[0]);
                used.add(remaining[0].id);
            } else break;
        }

        return starters;
    }

    _generateSchedule() {
        this.schedule = [];
        const n = this.teams.length;

        // Round-robin: each team plays every other team twice (home & away)
        for (let i = 0; i < n; i++) {
            for (let j = i + 1; j < n; j++) {
                this.schedule.push({
                    home: i,
                    away: j,
                    played: false,
                    homeScore: 0,
                    awayScore: 0,
                });
                this.schedule.push({
                    home: j,
                    away: i,
                    played: false,
                    homeScore: 0,
                    awayScore: 0,
                });
            }
        }

        // Shuffle schedule
        for (let i = this.schedule.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.schedule[i], this.schedule[j]] = [this.schedule[j], this.schedule[i]];
        }

        this.currentGameIndex = 0;
    }

    _initStandings() {
        this.standings = {};
        this.teams.forEach((t, i) => {
            this.standings[i] = { wins: 0, losses: 0, pointsFor: 0, pointsAgainst: 0 };
        });
    }

    getNextGame() {
        if (this.inPlayoffs) {
            return this._getNextPlayoffGame();
        }
        while (this.currentGameIndex < this.schedule.length) {
            const game = this.schedule[this.currentGameIndex];
            if (!game.played) return game;
            this.currentGameIndex++;
        }
        return null; // Season over
    }

    isHumanGame(game) {
        return game.home === this.humanTeamIndex || game.away === this.humanTeamIndex;
    }

    playGame(game, homeScore, awayScore) {
        game.played = true;
        game.homeScore = homeScore;
        game.awayScore = awayScore;

        this.standings[game.home].pointsFor += homeScore;
        this.standings[game.home].pointsAgainst += awayScore;
        this.standings[game.away].pointsFor += awayScore;
        this.standings[game.away].pointsAgainst += homeScore;

        if (homeScore > awayScore) {
            this.standings[game.home].wins++;
            this.standings[game.away].losses++;
        } else {
            this.standings[game.away].wins++;
            this.standings[game.home].losses++;
        }

        this.currentGameIndex++;
    }

    simulateGame(game) {
        // Simulate non-human games
        const homeTeam = this.teams[game.home];
        const awayTeam = this.teams[game.away];

        const homeOvr = this._teamOverall(homeTeam);
        const awayOvr = this._teamOverall(awayTeam);

        const homeBase = 85 + (homeOvr - 70) * 0.8;
        const awayBase = 85 + (awayOvr - 70) * 0.8;

        const homeScore = Math.round(homeBase + (Math.random() - 0.4) * 25);
        const awayScore = Math.round(awayBase + (Math.random() - 0.4) * 25);

        this.playGame(game, Math.max(homeScore, 60), Math.max(awayScore, 60));
    }

    _teamOverall(team) {
        const starters = team.starters || team.roster.slice(0, 5);
        return starters.reduce((sum, p) => sum + p.overall, 0) / starters.length;
    }

    advanceToNextHumanGame() {
        // Simulate all games until next human game or end of season
        while (this.currentGameIndex < this.schedule.length) {
            const game = this.schedule[this.currentGameIndex];
            if (!game.played) {
                if (this.isHumanGame(game)) return game;
                this.simulateGame(game);
            } else {
                this.currentGameIndex++;
            }
        }
        return null; // Season done
    }

    isSeasonOver() {
        return this.schedule.every(g => g.played);
    }

    getStandings() {
        const sorted = Object.entries(this.standings)
            .map(([idx, s]) => ({
                teamIndex: parseInt(idx),
                team: this.teams[parseInt(idx)],
                ...s,
                pct: s.wins + s.losses > 0 ? (s.wins / (s.wins + s.losses)).toFixed(3) : '.000',
            }))
            .sort((a, b) => {
                if (b.wins !== a.wins) return b.wins - a.wins;
                return (b.pointsFor - b.pointsAgainst) - (a.pointsFor - a.pointsAgainst);
            });
        return sorted;
    }

    // === PLAYOFFS ===
    startPlayoffs() {
        this.inPlayoffs = true;
        this.playoffRound = 0;

        const standings = this.getStandings();
        const top4 = standings.slice(0, 4);

        // Bracket: 1v4, 2v3 -> winners play in finals
        this.playoffBracket = {
            semis: [
                { home: top4[0].teamIndex, away: top4[3].teamIndex, played: false, homeScore: 0, awayScore: 0, winner: null },
                { home: top4[1].teamIndex, away: top4[2].teamIndex, played: false, homeScore: 0, awayScore: 0, winner: null },
            ],
            finals: null,
            champion: null,
        };
    }

    _getNextPlayoffGame() {
        const bracket = this.playoffBracket;
        if (!bracket) return null;

        // Check semis
        for (const game of bracket.semis) {
            if (!game.played) return game;
        }

        // Semis done -> create finals
        if (!bracket.finals && bracket.semis.every(g => g.played)) {
            bracket.finals = {
                home: bracket.semis[0].winner,
                away: bracket.semis[1].winner,
                played: false,
                homeScore: 0,
                awayScore: 0,
                winner: null,
            };
        }

        if (bracket.finals && !bracket.finals.played) {
            return bracket.finals;
        }

        return null; // Playoffs done
    }

    playPlayoffGame(game, homeScore, awayScore) {
        game.played = true;
        game.homeScore = homeScore;
        game.awayScore = awayScore;
        game.winner = homeScore > awayScore ? game.home : game.away;

        if (this.playoffBracket.finals?.played) {
            this.playoffBracket.champion = this.playoffBracket.finals.winner;
        }
    }

    simulatePlayoffGame(game) {
        const homeTeam = this.teams[game.home];
        const awayTeam = this.teams[game.away];
        const homeOvr = this._teamOverall(homeTeam);
        const awayOvr = this._teamOverall(awayTeam);
        const homeScore = Math.round(90 + (homeOvr - 70) + (Math.random() - 0.4) * 20);
        const awayScore = Math.round(90 + (awayOvr - 70) + (Math.random() - 0.4) * 20);
        this.playPlayoffGame(game, Math.max(homeScore, 70), Math.max(awayScore, 70));
    }

    isPlayoffsOver() {
        return this.playoffBracket?.champion != null;
    }

    getHumanTeam() {
        return this.teams[this.humanTeamIndex];
    }

    setStarters(starters) {
        this.teams[this.humanTeamIndex].starters = starters;
    }

    getScheduleForDisplay() {
        return this.schedule.map((g, i) => ({
            ...g,
            gameNum: i + 1,
            homeName: this.teams[g.home].name,
            awayName: this.teams[g.away].name,
            isNext: i === this.currentGameIndex && !g.played,
            isHuman: this.isHumanGame(g),
        }));
    }
}
