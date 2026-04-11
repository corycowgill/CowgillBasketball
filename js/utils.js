// === UTILITIES & DATA ===

export const COURT = {
    LENGTH: 94,      // feet
    WIDTH: 50,
    HALF: 47,
    THREE_PT: 23.75,
    FREE_THROW: 15,
    KEY_WIDTH: 16,
    KEY_LENGTH: 19,
    RIM_HEIGHT: 10,
    RIM_RADIUS: 0.75,
    BACKBOARD_WIDTH: 6,
    BACKBOARD_HEIGHT: 3.5,
    BACKBOARD_OFFSET: 4,  // from baseline
    CENTER_CIRCLE: 6,
};

export const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C'];

export const FIRST_NAMES = [
    'James', 'Marcus', 'DeShawn', 'Tyler', 'Andre', 'Malik', 'Jordan',
    'Chris', 'Kevin', 'Darius', 'Anthony', 'Michael', 'LeBron', 'Stephen',
    'Russell', 'Kyrie', 'Jaylen', 'Donovan', 'Zion', 'Luka', 'Trae',
    'Damian', 'Paul', 'Devin', 'Ja', 'Tyrese', 'Jalen', 'Cade',
    'Scottie', 'Evan', 'Brandon', 'Isaiah', 'Derrick', 'Cameron', 'Lonzo',
    'Kawhi', 'Giannis', 'Nikola', 'Joel', 'Bam', 'Jayson', 'Jimmy',
    'Xavier', 'RJ', 'Dillon', 'Kyle', 'Eric', 'Larry', 'Patrick', 'Hakeem',
    'Kareem', 'Shaquille', 'Dominique', 'Clyde', 'Isiah', 'Charles', 'Karl',
    'David', 'Tim', 'Allen', 'Ray', 'Vince', 'Tracy', 'Carmelo', 'Dwight',
];

export const LAST_NAMES = [
    'Williams', 'Johnson', 'Brown', 'Davis', 'Jackson', 'Thompson', 'Harris',
    'Robinson', 'Walker', 'Young', 'Wright', 'Mitchell', 'Anderson', 'Thomas',
    'Martin', 'Moore', 'Taylor', 'Wilson', 'White', 'Carter', 'Green',
    'Adams', 'Baker', 'Clark', 'Lewis', 'King', 'Scott', 'Hall', 'Allen',
    'Price', 'Howard', 'Sanders', 'Collins', 'Edwards', 'Bell', 'Murray',
    'Barnes', 'Porter', 'Gibson', 'Brooks', 'Russell', 'Griffin', 'Hayes',
    'Simmons', 'Tucker', 'Washington', 'Reed', 'Warren', 'Ford', 'Hamilton',
    'Okafor', 'Embiid', 'Antetokounmpo', 'Doncic', 'Jokic', 'Durant',
];

export const TEAM_DATA = [
    { name: 'WINDRUNNERS', city: 'Chicago', color1: '#c41e3a', color2: '#1c1c1c' },
    { name: 'IRONCLADS', city: 'New Bristol', color1: '#0066aa', color2: '#ee7722' },
    { name: 'TIMBERJACKS', city: 'Northvale', color1: '#0b3d2e', color2: '#88cc33' },
    { name: 'FIREHAWKS', city: 'Red Canyon', color1: '#dd3311', color2: '#ccbb22' },
    { name: 'STINGRAYS', city: 'Gulf City', color1: '#1b1060', color2: '#009988' },
    { name: 'MONARCHS', city: 'Crestwood', color1: '#6a2d91', color2: '#bba855' },
    { name: 'COMETS', city: 'Nova Springs', color1: '#cc1144', color2: '#dddde0' },
    { name: 'SENTINELS', city: 'Ashport', color1: '#b09050', color2: '#2e3840' },
];

export function rand(min, max) {
    return Math.random() * (max - min) + min;
}

export function randInt(min, max) {
    return Math.floor(rand(min, max + 1));
}

export function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

export function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

export function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function dist2D(x1, z1, x2, z2) {
    return Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
}

export function generatePlayerName() {
    return pick(FIRST_NAMES) + ' ' + pick(LAST_NAMES);
}

export function generatePlayer(position) {
    const pos = position || pick(POSITIONS);
    const name = generatePlayerName();

    // Base stats vary by position
    const bases = {
        PG: { speed: 80, shooting: 70, three: 72, defense: 65, passing: 82, rebounding: 40, height: 74 },
        SG: { speed: 75, shooting: 78, three: 76, defense: 62, passing: 68, rebounding: 45, height: 77 },
        SF: { speed: 70, shooting: 72, three: 68, defense: 70, passing: 62, rebounding: 60, height: 80 },
        PF: { speed: 62, shooting: 65, three: 55, defense: 75, passing: 55, rebounding: 78, height: 82 },
        C:  { speed: 55, shooting: 60, three: 40, defense: 78, passing: 50, rebounding: 85, height: 84 },
    };
    const b = bases[pos];
    const vary = (base) => clamp(base + randInt(-18, 18), 30, 99);

    const stats = {
        speed: vary(b.speed),
        shooting: vary(b.shooting),
        three: vary(b.three),
        defense: vary(b.defense),
        passing: vary(b.passing),
        rebounding: vary(b.rebounding),
    };
    const overall = Math.round(
        (stats.speed + stats.shooting + stats.three + stats.defense + stats.passing + stats.rebounding) / 6
    );

    // Height in inches (varies by position)
    const height = b.height + randInt(-3, 3);
    const heightFt = Math.floor(height / 12);
    const heightIn = height % 12;

    return {
        id: Math.random().toString(36).substr(2, 9),
        name,
        position: pos,
        stats,
        overall,
        height,
        heightStr: `${heightFt}'${heightIn}"`,
        number: randInt(0, 55),
    };
}

export function generateTeamRoster(teamIndex) {
    // Generate a balanced roster: 2 of each position (10 players)
    const roster = [];
    for (const pos of POSITIONS) {
        roster.push(generatePlayer(pos));
        roster.push(generatePlayer(pos));
    }
    // Sort by overall descending
    roster.sort((a, b) => b.overall - a.overall);
    return roster;
}

export function getStatColor(value) {
    if (value >= 85) return '#4ade80';
    if (value >= 70) return '#fbbf24';
    if (value >= 55) return '#fb923c';
    return '#ef4444';
}

export function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
}
