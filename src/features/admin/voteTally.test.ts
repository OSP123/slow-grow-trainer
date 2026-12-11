import { describe, it, expect } from 'vitest';
import { tallyVotes, type CampaignVote } from './voteTally';

const vote = (id: string, voter: string, nominee: string, name: string, category = 'best_painted', extra: Partial<CampaignVote> = {}): CampaignVote => ({
  id, voter_id: voter, nominee_id: nominee, category, nominee: { commander_name: name }, ...extra,
});

describe('tallyVotes', () => {
  it('counts votes per nominee in each category, most votes first', () => {
    const t = tallyVotes([
      vote('1', 'a', 'x', 'Saltista'),
      vote('2', 'b', 'y', 'Borsa Desh'),
      vote('3', 'c', 'y', 'Borsa Desh'),
      vote('4', 'a', 'x', 'Saltista', 'best_lore'),
    ]);
    const painted = t.categories.find(c => c.key === 'best_painted')!;
    expect(painted.nominees).toEqual([
      { id: 'y', name: 'Borsa Desh', count: 2 },
      { id: 'x', name: 'Saltista', count: 1 },
    ]);
    expect(painted.leaders.map(l => l.name)).toEqual(['Borsa Desh']);
    expect(painted.total).toBe(3);
    expect(t.counted).toBe(4);
    expect(t.voters).toBe(3);
  });

  it('lists every category, with no leader where nobody has voted', () => {
    const t = tallyVotes([vote('1', 'a', 'x', 'Saltista')]);
    expect(t.categories.map(c => c.key)).toEqual(['best_painted', 'best_conversion', 'best_lore', 'best_sportsmanship']);
    expect(t.categories.find(c => c.key === 'best_lore')!.leaders).toEqual([]);
  });

  it('reports ties as joint leaders', () => {
    const t = tallyVotes([vote('1', 'a', 'x', 'Saltista'), vote('2', 'b', 'y', 'Borsa Desh')]);
    expect(t.categories[0].leaders.map(l => l.name)).toEqual(['Borsa Desh', 'Saltista']);
  });

  it('leaves out votes cast by or for a test account', () => {
    const t = tallyVotes([
      vote('1', 'debug', 'x', 'Saltista', 'best_painted', { voter: { is_test_account: true } }),
      vote('2', 'a', 'debug', 'DebugCmd', 'best_painted', { nominee: { commander_name: 'DebugCmd', is_test_account: true } }),
      vote('3', 'a', 'x', 'Saltista'),
    ]);
    expect(t.counted).toBe(1);
    expect(t.excludedTestVotes).toBe(2);
    expect(t.categories[0].nominees).toEqual([{ id: 'x', name: 'Saltista', count: 1 }]);
  });

  it('trims stray spaces from commander names', () => {
    const t = tallyVotes([vote('1', 'a', 'x', 'Solardren ', 'best_sportsmanship')]);
    expect(t.categories.find(c => c.key === 'best_sportsmanship')!.leaders[0].name).toBe('Solardren');
  });
});
