import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Assessments from './Assessments';
import { supabase } from '../../supabaseClient';

vi.mock('../../supabaseClient', () => ({
  supabase: {
    from: vi.fn(),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'voter-uuid' } } })
    }
  },
}));

const PROFILES = [
  { id: 'voter-uuid', commander_name: 'Myself', is_test_account: false },
  { id: 'russ-uuid', commander_name: 'Leman Russ', is_test_account: false },
  { id: 'guilliman-uuid', commander_name: 'Roboute Guilliman', is_test_account: false },
  { id: 'debug-uuid', commander_name: 'DebugCmd', is_test_account: true },
];

const mockTables = (myVotes: { category: string; nominee_id: string }[] = [], upsertResult = { error: null as unknown }) => {
  const upsert = vi.fn().mockResolvedValue(upsertResult);
  const votesEq = vi.fn().mockResolvedValue({ data: myVotes, error: null });
  (supabase.from as import('vitest').Mock).mockImplementation((table: string) => {
    if (table === 'profiles') return { select: vi.fn().mockResolvedValue({ data: PROFILES, error: null }) };
    if (table === 'campaign_votes') return { select: vi.fn().mockReturnValue({ eq: votesEq }), upsert };
    return {};
  });
  return { upsert, votesEq };
};

describe('Officer Assessment (Voting Module)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the four award categories', async () => {
    mockTables();
    render(<Assessments />);
    expect(screen.getByText(/Best Painted/i)).toBeInTheDocument();
    expect(screen.getByText(/Best Conversion/i)).toBeInTheDocument();
    expect(screen.getByText(/Best Lore/i)).toBeInTheDocument();
    expect(screen.getByText(/Best Sportsmanship/i)).toBeInTheDocument();
    await screen.findByText('Leman Russ');
  });

  it('loads only the signed-in commander\'s own votes', async () => {
    const { votesEq } = mockTables();
    render(<Assessments />);
    await waitFor(() => expect(votesEq).toHaveBeenCalledWith('voter_id', 'voter-uuid'));
  });

  it('leaves the voter and test accounts out of the nominee list', async () => {
    mockTables();
    render(<Assessments />);
    await screen.findByText('Leman Russ');
    expect(screen.getByText('Roboute Guilliman')).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Myself' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'DebugCmd' })).not.toBeInTheDocument();
  });

  it('casts a vote as an upsert on voter and category', async () => {
    const { upsert } = mockTables();
    render(<Assessments />);
    await screen.findByText('Leman Russ');

    fireEvent.change(screen.getByLabelText(/Award Category/i), { target: { value: 'best_sportsmanship' } });
    fireEvent.change(screen.getByLabelText(/Nominee/i), { target: { value: 'russ-uuid' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Official Vote/i }));

    await waitFor(() => {
      expect(upsert).toHaveBeenCalledWith(
        { voter_id: 'voter-uuid', nominee_id: 'russ-uuid', category: 'best_sportsmanship' },
        { onConflict: 'voter_id,category' }
      );
    });
    expect(await screen.findByText(/Vote logged: Best Sportsmanship - Leman Russ/i)).toBeInTheDocument();
    expect(screen.getByText(/Your current vote: Leman Russ/i)).toBeInTheDocument();
  });

  it('shows an existing vote and lets the commander change it', async () => {
    const { upsert } = mockTables([{ category: 'best_painted', nominee_id: 'russ-uuid' }]);
    render(<Assessments />);

    expect(await screen.findByText(/Your current vote: Leman Russ/i)).toBeInTheDocument();
    const button = screen.getByRole('button', { name: /Change Vote/i });
    expect(button).toBeDisabled(); // same nominee already selected

    fireEvent.change(screen.getByLabelText(/Nominee/i), { target: { value: 'guilliman-uuid' } });
    fireEvent.click(button);

    await waitFor(() => expect(upsert).toHaveBeenCalledWith(
      { voter_id: 'voter-uuid', nominee_id: 'guilliman-uuid', category: 'best_painted' },
      { onConflict: 'voter_id,category' }
    ));
    expect(await screen.findByText(/Vote changed: Best Painted - Roboute Guilliman/i)).toBeInTheDocument();
  });

  it('shows the database error when a vote fails', async () => {
    mockTables([], { error: { message: 'new row violates row-level security policy' } });
    render(<Assessments />);
    await screen.findByText('Leman Russ');
    fireEvent.change(screen.getByLabelText(/Nominee/i), { target: { value: 'russ-uuid' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit Official Vote/i }));
    expect(await screen.findByText(/Error submitting vote: new row violates row-level security policy/i)).toBeInTheDocument();
  });
});
