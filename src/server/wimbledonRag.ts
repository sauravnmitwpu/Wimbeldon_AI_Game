export interface RagDocument {
  id: string;
  category: string;
  title: string;
  content: string;
  tags: string[];
}

const WIMBLEDON_CORPUS: RagDocument[] = [
  {
    id: 'court-dims',
    category: 'rules',
    title: 'Standard ITF Court Dimensions',
    content:
      'A regulation lawn tennis court measures 23.77 m (78 ft) long by 8.23 m (27 ft) wide for singles and 10.97 m (36 ft) wide for doubles. Service lines sit 6.40 m from the net.',
    tags: ['court', 'dimensions', 'itf', 'singles', 'service', 'baseline', 'rally'],
  },
  {
    id: 'net-height',
    category: 'rules',
    title: 'Net Geometry & Let Calls',
    content:
      'The net stands 0.914 m (3 ft) high at the center strap and rises to 1.07 m (3 ft 6 in) at the posts. A serve that clips the net tape and lands inside the correct service box is called a Let and replayed.',
    tags: ['net', 'let', 'serve', 'cord', 'tape', 'fault'],
  },
  {
    id: 'grass-physics',
    category: 'physics',
    title: 'Wimbledon Grass Bounce Physics',
    content:
      'Wimbledon Centre Court uses 100% perennial ryegrass cut to exactly 8 mm. Lower friction than clay or hard courts creates a fast skid where slices stay dangerously low and flat first serves rush through the hitting zone.',
    tags: ['grass', 'bounce', 'slice', 'serve', 'skid', 'ace', 'speed', 'physics'],
  },
  {
    id: 'topspin-magnus',
    category: 'physics',
    title: 'Topspin & The Magnus Effect',
    content:
      'Heavy topspin generates downward Magnus force perpendicular to ball velocity, pulling aggressive groundstrokes sharply down inside the baseline before kicking forward on impact.',
    tags: ['topspin', 'magnus', 'spin', 'rally', 'winner', 'groundstroke'],
  },
  {
    id: 'serve-records',
    category: 'history',
    title: 'Centre Court Serving & Aces',
    content:
      'At SW19, precise wide and T-serves keep returners stretched on the ryegrass. First-serve percentage above 68% historically correlates strongly with winning tight sets on Centre Court.',
    tags: ['ace', 'serve', 'first-serve', 'double-fault', 'history', 'sw19'],
  },
  {
    id: 'double-fault',
    category: 'rules',
    title: 'Second Serve Pressure',
    content:
      'Two consecutive service faults award the point to the receiver. Under Wimbledon pressure, players often add kick or slice spin to the second serve for higher net clearance and margin.',
    tags: ['fault', 'double-fault', 'second-serve', 'pressure', 'break-point'],
  },
  {
    id: 'deuce-ad',
    category: 'rules',
    title: 'Deuce & Advantage Scoring',
    content:
      'When a game reaches 40-40, it is called Deuce. A player must win two consecutive points—first claiming Advantage, then converting—to secure the game.',
    tags: ['deuce', 'advantage', 'ad', 'game', 'pressure', 'score'],
  },
  {
    id: 'break-point',
    category: 'tactics',
    title: 'Break Point Strategy on Grass',
    content:
      'Service holds dominate on lawn grass, making every Break Point decisive. Smart returners block deep to the server backhand or chip low to force awkward half-volleys.',
    tags: ['break-point', 'break', 'return', 'tactics', 'grass', 'slice'],
  },
  {
    id: 'tiebreak-rule',
    category: 'rules',
    title: 'Wimbledon Tie-Break & Final Set Format',
    content:
      'At 6-6 in a set, a 7-point tie-break decides the set (win by 2). In the deciding final set of the Championships, a 10-point match tie-break is played at 6-6, switching ends every 6 points.',
    tags: ['tiebreak', 'set', 'match', 'final', '6-6', 'wimbledon'],
  },
  {
    id: 'drop-shot',
    category: 'tactics',
    title: 'Disguised Grass Drop Shots',
    content:
      'A heavily cushioned backspin drop shot dies rapidly on soft ryegrass, punishing opponents camping far behind the baseline. It is most effective after pushing the rival deep cross-court.',
    tags: ['drop', 'drop-shot', 'slice', 'winner', 'tactics', 'net'],
  },
  {
    id: 'lob-passing',
    category: 'tactics',
    title: 'Defensive Lob & Net Approach',
    content:
      'When a player charges the net, a topspin or defensive lob arcs over their overhead reach toward the open baseline, forcing a full reset of the rally.',
    tags: ['lob', 'volley', 'net', 'passing', 'winner', 'defense'],
  },
  {
    id: 'championship-point',
    category: 'history',
    title: 'Centre Court Heritage',
    content:
      'Opened in 1922, Centre Court at the All England Lawn Tennis Club seats nearly 15,000 spectators. Players honor the traditional white dress code while contesting the sport’s oldest Grand Slam title.',
    tags: ['championship', 'match-point', 'set-point', 'victory', 'history', 'centre-court', 'wimbledon'],
  },
  {
    id: 'hindi-tradition',
    category: 'broadcast',
    title: 'Global Broadcast Appeal',
    content:
      'Wimbledon commentary blends quiet British restraint during points with electric Hindi and English analysis between points, celebrating tactical adjustments, spin rates, and nerve under pressure.',
    tags: ['commentary', 'hindi', 'english', 'broadcast', 'rally', 'point'],
  },
];

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

/**
 * Lightweight deterministic TF/tag-weighted RAG retriever over Wimbledon rules, physics, and history.
 */
export function retrieveWimbledonContext(query: string, topK = 2): RagDocument[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) {
    return WIMBLEDON_CORPUS.slice(0, topK);
  }

  const tokenSet = new Set(tokens);

  const scored = WIMBLEDON_CORPUS.map((doc) => {
    const docTokens = tokenize(`${doc.title} ${doc.content} ${doc.tags.join(' ')}`);
    let score = 0;

    for (const tag of doc.tags) {
      if (tokenSet.has(tag)) score += 3.2;
      for (const qTok of tokens) {
        if (tag.includes(qTok) || qTok.includes(tag)) score += 1.4;
      }
    }

    for (const dTok of docTokens) {
      if (tokenSet.has(dTok)) score += 0.7;
    }

    return { doc, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((item) => item.doc);
}
