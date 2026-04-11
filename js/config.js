// === GAME CONFIGURATION ===
// All tunable game parameters in one place. No magic numbers in game logic.

export const CONFIG = {

    // --- Clock & Timing ---
    QUARTER_LENGTH: 300,         // seconds per quarter (5 min game time)
    OVERTIME_LENGTH: 150,        // seconds per overtime period
    SHOT_CLOCK: 24,              // seconds
    SHOT_CLOCK_OFFENSIVE_REB: 14,// reset on offensive rebound
    INBOUND_DELAY: 1.5,         // seconds before play resumes after inbound
    SCORE_CELEBRATION: 2.0,      // seconds pause after a made basket
    QUARTERS: 4,

    // --- Player Movement ---
    BASE_SPEED: 12,              // units/sec walk
    SPRINT_SPEED: 18,            // units/sec sprint
    SPEED_STAT_DIVISOR: 75,      // stat / this = speed multiplier
    LOW_STAMINA_THRESHOLD: 20,   // below this, speed drops
    LOW_STAMINA_PENALTY: 0.75,   // speed multiplier when stamina low
    DEF_STANCE_SPEED_MULT: 0.6,  // forward speed in defensive stance
    CROSSOVER_SPEED_MULT: 1.4,
    CROSSOVER_DURATION: 0.3,     // seconds
    CROSSOVER_COOLDOWN: 1200,    // milliseconds

    // --- Stamina ---
    STAMINA_MAX: 100,
    STAMINA_DRAIN_SPRINT: 25,    // per second while sprinting
    STAMINA_RECOVER_MOVING: 12,  // per second while walking
    STAMINA_RECOVER_IDLE: 20,    // per second while standing

    // --- Shooting ---
    SHOT_CHARGE_RATE: 2.0,       // charge per second (0.5s to fill)
    PUMP_FAKE_THRESHOLD: 0.12,   // seconds — release faster than this = pump fake
    PUMP_FAKE_BITE_CHANCE: 0.35, // base chance defender bites
    // Shot type thresholds (distance from hoop in feet)
    LAYUP_RANGE: 6,
    DUNK_RANGE: 4,
    DUNK_MIN_SPEED: 65,          // min speed stat to dunk
    // Shot quality weights
    TIMING_WEIGHT: 0.40,
    SKILL_WEIGHT: 0.35,
    BASE_ACCURACY: 0.15,
    LAYUP_BONUS: 0.20,
    DUNK_BONUS: 0.35,
    DISTANCE_PENALTY_START: 15,  // ft — no penalty closer than this
    DISTANCE_PENALTY_RATE: 0.008,
    CONTEST_PENALTY_NORMAL: 0.12,
    CONTEST_PENALTY_DUNK: 0.05,
    CONTEST_RADIUS: 3,           // ft — defenders within this contest shot
    // Trajectory
    DUNK_FLIGHT_TIME: 0.35,
    LAYUP_FLIGHT_TIME: 0.5,
    JUMPSHOT_BASE_FLIGHT: 0.7,
    JUMPSHOT_FLIGHT_PER_FT: 0.022,
    // Miss amounts (lower = more accurate)
    DUNK_MISS: 0.8,
    LAYUP_MISS: 1.5,
    JUMPSHOT_MISS: 3.0,
    // Jump power
    DUNK_JUMP: 16,
    LAYUP_JUMP: 8,
    JUMPSHOT_JUMP_BASE: 10,
    JUMPSHOT_JUMP_PER_CHARGE: 4,

    // --- Passing ---
    PASS_SPEED_MIN: 20,
    PASS_SPEED_MAX: 40,          // at 100 passing stat
    LOB_PASS_SPEED: 15,
    LOB_PASS_ARC: 12,            // vertical velocity
    ALLEY_OOP_RANGE: 10,         // receiver must be within this of hoop
    PASS_ERROR_FACTOR: 1.5,      // max lateral error for low passing stat
    INTERCEPT_LANE_RADIUS: 1.5,  // defender must be within this of pass line
    INTERCEPT_CHANCE: 0.25,      // base * defense/100 * (1 - passing/150)

    // --- Defense ---
    STEAL_RANGE: 1.8,
    STEAL_CHANCE: 0.08,          // base * defense/100
    STEAL_FOUL_CHANCE: 0.15,     // chance of reaching foul on failed steal
    DEF_STANCE_STEAL_RANGE: 2.5, // wider range in defensive stance
    BLOCK_RANGE: 2.5,
    BLOCK_HEIGHT_RANGE: 4,
    BLOCK_CHANCE: 0.15,          // base * defense/100
    // Passive strip (dribbling into defender)
    PASSIVE_STRIP_RANGE: 1.2,
    PASSIVE_STRIP_CHANCE: 0.015, // base * defense/100
    PASSIVE_STRIP_DEF_STANCE: 0.04, // when defender in stance

    // --- Ball Pickup / Rebounds ---
    PICKUP_BASE_RANGE: 1.5,
    PICKUP_REBOUND_BONUS: 1.5,   // added range per rebound/100
    BALL_TOO_HIGH: 4,            // don't pick up if ball above this

    // --- Fouls ---
    QUARTER_FOUL_BONUS: 5,       // team fouls per quarter before bonus

    // --- Court Boundaries ---
    PLAYER_BOUNDARY_MARGIN: 1,   // feet inside court edge
    BACKCOURT_TOLERANCE: 1,      // feet past half before backcourt violation

    // --- Fast Break ---
    FAST_BREAK_DURATION: 4,      // seconds after a steal

    // --- Collision ---
    PLAYER_COLLISION_RADIUS: 1.5,

    // --- Camera ---
    CAM_HEIGHT_BASE: 16,
    CAM_HEIGHT_PER_X: 0.04,
    CAM_DEPTH: 30,
    CAM_PAN_FACTOR: 0.75,        // how much camera follows ball (0-1)
    CAM_SMOOTH: 3.0,
    CAM_LOOK_Y: 3,
    CAM_FOV: 55,

    // --- AI ---
    AI_DECISION_MIN: 0.3,        // seconds between AI decisions
    AI_DECISION_MAX: 0.8,
    AI_SHOOT_CLOSE: 0.6,         // base * skill for close shots
    AI_SHOOT_MID: 0.2,
    AI_SHOOT_THREE: 0.15,
    AI_SHOOT_THREE_OUTSIDE: 0.35,
    AI_FORCED_SHOT_CLOCK: 4,     // must shoot with less than this on clock
    AI_PASS_CHANCE: 0.45,        // base * passing/100
    AI_STEAL_MAN: 1200,          // divisor for man-to-man steal chance
    AI_STEAL_ZONE: 0,            // zone doesn't actively steal
    AI_STEAL_PRESS: 900,         // divisor for press steal chance
    AI_STEAL_PROXIMITY: 2,       // must be within this distance
    AI_MOVE_SPEED: 12,
};
