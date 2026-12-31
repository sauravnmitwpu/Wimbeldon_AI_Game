export type TeamId = 'emerald' | 'imperial';
export type MatchFormat = 'singles' | 'doubles';

export interface PlayerProfile {
  id: string;
  name: string;
  shortName: string;
  role: string;
  skinHex: number;
  hairHex: number;
}

export interface TeamProfile {
  id: TeamId;
  name: string;
  shortCode: string;
  accentHex: number;
  accentCss: string;
  badgeTextCss: string;
  secondaryCss: string;
  players: PlayerProfile[];
}

export const WIMBLEDON_TEAMS: Record<TeamId, TeamProfile> = {
  emerald: {
    id: 'emerald',
    name: 'Team Emerald',
    shortCode: 'EMR',
    accentHex: 0x007a3d,
    accentCss: '#007a3d',
    badgeTextCss: '#f8f8f3',
    secondaryCss: '#c9a227',
    players: [
      {
        id: 'emr-1',
        name: 'Aarav Sharma',
        shortName: 'A. Sharma',
        role: 'Captain · All-Court',
        skinHex: 0xc98f63,
        hairHex: 0x1d1612,
      },
      {
        id: 'emr-2',
        name: 'Clara Bennett',
        shortName: 'C. Bennett',
        role: 'Net Volley Specialist',
        skinHex: 0xe6be9a,
        hairHex: 0x4b2f1c,
      },
      {
        id: 'emr-3',
        name: 'Dev Patel',
        shortName: 'D. Patel',
        role: 'Counter-Puncher',
        skinHex: 0xb97e52,
        hairHex: 0x161210,
      },
      {
        id: 'emr-4',
        name: 'Ethan Sterling',
        shortName: 'E. Sterling',
        role: 'Power Server',
        skinHex: 0xdfad87,
        hairHex: 0x2f2116,
      },
    ],
  },
  imperial: {
    id: 'imperial',
    name: 'Team Imperial',
    shortCode: 'IMP',
    accentHex: 0x562880,
    accentCss: '#562880',
    badgeTextCss: '#f8f8f3',
    secondaryCss: '#e7dec0',
    players: [
      {
        id: 'imp-1',
        name: 'Richard Ashford',
        shortName: 'R. Ashford',
        role: 'Captain · Tactician',
        skinHex: 0xe4b896,
        hairHex: 0x2d2119,
      },
      {
        id: 'imp-2',
        name: 'Kenji Takahashi',
        shortName: 'K. Takahashi',
        role: 'Grass Slice Master',
        skinHex: 0xdcb08a,
        hairHex: 0x171412,
      },
      {
        id: 'imp-3',
        name: 'Liam Mercer',
        shortName: 'L. Mercer',
        role: 'Aggressive Returner',
        skinHex: 0xd7a178,
        hairHex: 0x543822,
      },
      {
        id: 'imp-4',
        name: 'Sofia Novak',
        shortName: 'S. Novak',
        role: 'Baseline Striker',
        skinHex: 0xe8c1a2,
        hairHex: 0x3b2618,
      },
    ],
  },
};

export function getTeamPairLabel(
  team: TeamProfile,
  leadIdx: number,
  partnerIdx: number,
  format: MatchFormat
): string {
  const lead = team.players[leadIdx % team.players.length];
  if (format === 'singles') return lead.shortName;
  const partner = team.players[partnerIdx % team.players.length];
  return `${lead.shortName} / ${partner.shortName}`;
}

export function getAllPlayersFlat(): Array<{ team: TeamProfile; player: PlayerProfile }> {
  return [
    ...WIMBLEDON_TEAMS.emerald.players.map((player) => ({
      team: WIMBLEDON_TEAMS.emerald,
      player,
    })),
    ...WIMBLEDON_TEAMS.imperial.players.map((player) => ({
      team: WIMBLEDON_TEAMS.imperial,
      player,
    })),
  ];
}
