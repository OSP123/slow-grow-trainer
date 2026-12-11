import { AWARD_CATEGORIES } from '../../data/awardCategories';

export interface CampaignVote {
  id: string;
  category: string;
  nominee_id: string;
  voter_id: string;
  nominee?: { commander_name: string | null; is_test_account?: boolean } | null;
  voter?: { is_test_account?: boolean } | null;
}

export interface NomineeTally { id: string; name: string; count: number }

export interface CategoryTally {
  key: string;
  label: string;
  subtitle: string;
  total: number;
  /** Most votes first, then by name. */
  nominees: NomineeTally[];
  /** Everyone tied on the most votes; empty when the category has no votes. */
  leaders: NomineeTally[];
}

export interface VoteTally {
  counted: number;
  voters: number;
  /** Votes cast by or for a test account, left out of the counts. */
  excludedTestVotes: number;
  categories: CategoryTally[];
}

export function tallyVotes(votes: CampaignVote[]): VoteTally {
  const isTest = (v: CampaignVote) => !!v.voter?.is_test_account || !!v.nominee?.is_test_account;
  const counted = votes.filter(v => !isTest(v));

  const categories = AWARD_CATEGORIES.map(({ key, label, subtitle }) => {
    const byNominee = new Map<string, NomineeTally>();
    counted.filter(v => v.category === key).forEach(v => {
      const entry = byNominee.get(v.nominee_id)
        ?? { id: v.nominee_id, name: v.nominee?.commander_name?.trim() || 'Unknown Commander', count: 0 };
      entry.count += 1;
      byNominee.set(v.nominee_id, entry);
    });
    const nominees = [...byNominee.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    const top = nominees[0]?.count ?? 0;
    return {
      key, label, subtitle,
      total: nominees.reduce((sum, n) => sum + n.count, 0),
      nominees,
      leaders: nominees.filter(n => n.count === top && top > 0),
    };
  });

  return {
    counted: counted.length,
    voters: new Set(counted.map(v => v.voter_id)).size,
    excludedTestVotes: votes.length - counted.length,
    categories,
  };
}
