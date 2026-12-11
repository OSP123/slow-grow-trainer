-- Campaign award voting: one changeable vote per category, no self-votes,
-- and test accounts kept out of the awards.
--
-- Until now the only rule was UNIQUE(voter_id, nominee_id, category), so a
-- commander could vote for every other commander in a category, and for
-- themselves. This migration:
--   1. Copies the votes it removes into campaign_votes_removed_20261210.
--   2. Removes self-votes, then keeps each voter's most recent vote per category.
--   3. Allows one vote per voter per category, and blocks self-votes.
--   4. Lets a voter change their vote (an UPDATE policy, for upsert).
--   5. Adds profiles.is_test_account and sets it for DebugCmd. Test accounts are
--      left out of the nominee list and the admin tallies; their votes stay in
--      the table.
-- It ends with a report of what it removed.

-- 1 and 2. Back up, then remove self-votes and older duplicates.
CREATE TABLE IF NOT EXISTS public.campaign_votes_removed_20261210 (
    LIKE public.campaign_votes,
    removed_reason TEXT NOT NULL
);
-- Only reachable from the SQL editor: RLS on, no policies.
ALTER TABLE public.campaign_votes_removed_20261210 ENABLE ROW LEVEL SECURITY;

INSERT INTO public.campaign_votes_removed_20261210
SELECT v.*, 'self-vote'
  FROM public.campaign_votes v
 WHERE v.voter_id = v.nominee_id;

DELETE FROM public.campaign_votes WHERE voter_id = nominee_id;

WITH ranked AS (
    SELECT id,
           row_number() OVER (PARTITION BY voter_id, category ORDER BY created_at DESC, id DESC) AS rn
      FROM public.campaign_votes
)
INSERT INTO public.campaign_votes_removed_20261210
SELECT v.*, 'older vote in the same category'
  FROM public.campaign_votes v
  JOIN ranked r ON r.id = v.id
 WHERE r.rn > 1;

DELETE FROM public.campaign_votes v
 USING public.campaign_votes_removed_20261210 r
 WHERE r.id = v.id;

-- 3. New rules.
ALTER TABLE public.campaign_votes
    DROP CONSTRAINT IF EXISTS campaign_votes_voter_id_nominee_id_category_key,
    DROP CONSTRAINT IF EXISTS campaign_votes_one_per_category,
    DROP CONSTRAINT IF EXISTS campaign_votes_no_self_vote;

ALTER TABLE public.campaign_votes
    ADD CONSTRAINT campaign_votes_one_per_category UNIQUE (voter_id, category),
    ADD CONSTRAINT campaign_votes_no_self_vote CHECK (voter_id <> nominee_id);

-- 4. Changing a vote is an upsert on (voter_id, category), which needs UPDATE.
DROP POLICY IF EXISTS "Users can change their own votes" ON public.campaign_votes;
CREATE POLICY "Users can change their own votes" ON public.campaign_votes
    FOR UPDATE USING (auth.uid() = voter_id) WITH CHECK (auth.uid() = voter_id);

-- 5. Test accounts.
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_test_account BOOLEAN NOT NULL DEFAULT false;

UPDATE public.profiles SET is_test_account = true WHERE commander_name = 'DebugCmd';

-- Report.
SELECT 'removed: ' || removed_reason AS item, count(*)::text AS value
  FROM public.campaign_votes_removed_20261210
 GROUP BY removed_reason
UNION ALL
SELECT 'votes remaining', count(*)::text FROM public.campaign_votes
UNION ALL
SELECT 'test accounts', coalesce(string_agg(commander_name, ', '), 'none')
  FROM public.profiles WHERE is_test_account;
