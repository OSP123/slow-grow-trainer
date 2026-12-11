import React, { useState, useEffect } from 'react';
import { supabase } from '../../supabaseClient';
import { AWARD_CATEGORIES, type AwardCategoryKey } from '../../data/awardCategories';

interface Nominee { id: string; commander_name: string | null; is_test_account?: boolean }

const nameOf = (p: Nominee | undefined) => p?.commander_name || 'Unknown Commander';

export default function Assessments() {
  const [category, setCategory] = useState<AwardCategoryKey>('best_painted');
  const [nomineeId, setNomineeId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [voterId, setVoterId] = useState<string | null>(null);
  const [profiles, setProfiles] = useState<Nominee[]>([]);
  // The signed-in commander's current vote in each category: category -> nominee id.
  const [myVotes, setMyVotes] = useState<Partial<Record<AwardCategoryKey, string>>>({});

  useEffect(() => {
    const load = async () => {
      const { data: auth } = await supabase.auth.getUser();
      const uid = auth.user?.id ?? null;
      setVoterId(uid);

      const { data: profileRows } = await supabase.from('profiles').select('id, commander_name, is_test_account');
      if (profileRows) setProfiles(profileRows);

      if (uid) {
        const { data: voteRows } = await supabase.from('campaign_votes').select('category, nominee_id').eq('voter_id', uid);
        if (voteRows) {
          const current: Partial<Record<AwardCategoryKey, string>> = {};
          voteRows.forEach((v: { category: AwardCategoryKey; nominee_id: string }) => { current[v.category] = v.nominee_id; });
          setMyVotes(current);
          setNomineeId(current.best_painted ?? '');
        }
      }
    };
    load();
  }, []);

  // No self-votes, and test accounts are not in the running.
  const nominees = profiles
    .filter(p => p.id !== voterId && !p.is_test_account)
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));

  const currentVote = myVotes[category];
  const categoryLabel = AWARD_CATEGORIES.find(c => c.key === category)?.label ?? category;

  const handleCategoryChange = (next: AwardCategoryKey) => {
    setCategory(next);
    setNomineeId(myVotes[next] ?? '');
    setMessage('');
  };

  const handleVoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nomineeId) return;
    if (!voterId) {
      setMessage('Error submitting vote: Not authenticated.');
      return;
    }

    setSubmitting(true);
    setMessage('');

    // One vote per category: voting again replaces the earlier vote.
    const { error } = await supabase.from('campaign_votes').upsert(
      { voter_id: voterId, nominee_id: nomineeId, category },
      { onConflict: 'voter_id,category' }
    );

    if (error) {
      console.error(error);
      setMessage('Error submitting vote: ' + error.message);
    } else {
      const nomineeName = nameOf(profiles.find(p => p.id === nomineeId));
      setMessage(`${currentVote ? 'Vote changed' : 'Vote logged'}: ${categoryLabel} - ${nomineeName}.`);
      setMyVotes(prev => ({ ...prev, [category]: nomineeId }));
    }
    setSubmitting(false);
  };

  const unchanged = !!currentVote && currentVote === nomineeId;

  return (
    <div className="card" style={{ maxWidth: '600px' }}>
      <h2 style={{ fontSize: '1.5rem', marginBottom: '1.5rem' }}>Officer Assessment</h2>
      <p style={{ color: 'var(--theme-fg-muted)', marginBottom: '2rem' }}>
        Cast your campaign commendations here: one commander per award. You can change a vote at any time by voting again in that category.
      </p>

      <form onSubmit={handleVoteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div>
          <label htmlFor="category" style={{ display: 'block', marginBottom: '0.5rem' }}>Award Category</label>
          <select
            id="category"
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value as AwardCategoryKey)}
            style={{ width: '100%', padding: '0.75rem', backgroundColor: 'var(--theme-bg-secondary)', color: 'var(--theme-fg)', border: '1px solid var(--theme-border)' }}
          >
            {AWARD_CATEGORIES.map(c => (
              <option key={c.key} value={c.key}>{c.label} ({c.subtitle})</option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="nominee" style={{ display: 'block', marginBottom: '0.5rem' }}>Nominee (Commander)</label>
          <select
            id="nominee"
            value={nomineeId}
            onChange={(e) => setNomineeId(e.target.value)}
            required
            style={{ width: '100%', padding: '0.75rem', backgroundColor: 'var(--theme-bg-secondary)', color: 'var(--theme-fg)', border: '1px solid var(--theme-border)' }}
          >
            <option value="" disabled>Select a Commander...</option>
            {nominees.map(p => (
              <option key={p.id} value={p.id}>{nameOf(p)}</option>
            ))}
          </select>
          <p style={{ marginTop: '0.5rem', fontSize: '0.85rem', color: 'var(--theme-fg-muted)' }}>
            {currentVote
              ? `Your current vote: ${nameOf(profiles.find(p => p.id === currentVote))}`
              : 'You have not voted in this category yet.'}
          </p>
        </div>

        <button type="submit" className="btn primary" disabled={submitting || !nomineeId || unchanged}>
          {submitting ? 'Transmitting Data...' : currentVote ? 'Change Vote' : 'Submit Official Vote'}
        </button>

        {message && (
          <div role="status" style={{ padding: '1rem', border: '1px solid var(--theme-border)', color: 'var(--theme-accent)' }}>
            {message}
          </div>
        )}
      </form>
    </div>
  );
}
