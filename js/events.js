// === EVENT BUS ===
// Decouples game systems. Any system can emit events, any system can listen.
// Replaces the 7+ scattered callback properties on GameEngine.

export class EventBus {
    constructor() {
        this._handlers = {};
    }

    /** Subscribe to an event. Returns an unsubscribe function. */
    on(event, handler) {
        if (!this._handlers[event]) this._handlers[event] = [];
        this._handlers[event].push(handler);
        return () => this.off(event, handler);
    }

    /** Unsubscribe a specific handler. */
    off(event, handler) {
        const list = this._handlers[event];
        if (list) {
            const idx = list.indexOf(handler);
            if (idx >= 0) list.splice(idx, 1);
        }
    }

    /** Emit an event to all subscribers. */
    emit(event, data) {
        const list = this._handlers[event];
        if (list) {
            for (const fn of list) {
                try { fn(data); } catch (e) { console.error(`Event '${event}' handler error:`, e); }
            }
        }
    }

    /** Remove all handlers (e.g., when starting a new game). */
    clear() {
        this._handlers = {};
    }
}

// Event name constants — prevents typo bugs
export const EVENTS = {
    SCORE:          'score',          // { homeScore, awayScore, team, points }
    CLOCK_TICK:     'clockTick',      // { time, quarter, shotClock }
    QUARTER_END:    'quarterEnd',     // { quarter, isOvertime }
    GAME_OVER:      'gameOver',       // { homeScore, awayScore }
    SHOT_FEEDBACK:  'shotFeedback',   // { type, timing, contest, quality }
    POSSESSION:     'possession',     // { team, attackDir }
    FOUL:           'foul',           // { player, team }
    VIOLATION:      'violation',      // { type, team } e.g. 'shotClock', 'backcourt', 'outOfBounds'
    STEAL:          'steal',          // { defender, from }
    BLOCK:          'block',          // { blocker }
    TURNOVER:       'turnover',       // { team, reason }
    FAST_BREAK:     'fastBreak',      // { team }
    GAMEPAD_CHANGE: 'gamepadChange',  // { connected, name }
};
