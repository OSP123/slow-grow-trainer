-- Let matchups with credited deeds be deleted from the app.
--
-- Deleting a matchup cascades to its campaign_awards rows, whose statement
-- trigger runs recalculate_campaign_map(). That function reset every territory
-- with an UPDATE that had no WHERE clause. Requests through the Supabase API can
-- reject such updates (pg-safeupdate: "UPDATE requires a WHERE clause"), while the
-- SQL editor allows them, so a matchup with deeds could not be deleted from the
-- admin dashboard, and awarding or withdrawing a deed in Report Adjudication
-- would fail the same way. Same function, with an explicit WHERE true.

CREATE OR REPLACE FUNCTION public.recalculate_campaign_map()
RETURNS VOID AS $fn$
DECLARE
    a RECORD;
BEGIN
    -- Back to baseline, then replay. Makes the whole thing idempotent.
    UPDATE public.territories
       SET imperium_control = 20,
           chaos_corruption = 20,
           ork_foothold = 0,
           tau_foothold = 0,
           aeldari_foothold = 0,
           drukhari_foothold = 0,
           necron_foothold = 0,
           tyranid_foothold = 0,
           genestealer_foothold = 0,
           votann_foothold = 0
     WHERE true;

    UPDATE public.campaign_state SET votann_resources_secured = 0 WHERE id = 1;

    FOR a IN SELECT * FROM public.campaign_awards ORDER BY created_at, id LOOP
        IF a.metric = 'votann_resources' THEN
            UPDATE public.campaign_state
               SET votann_resources_secured = GREATEST(0, votann_resources_secured + a.delta)
             WHERE id = 1;
        ELSIF a.territory_name IS NOT NULL THEN
            -- metric is constrained by the CHECK on campaign_awards, so %I is safe here.
            EXECUTE format(
                'UPDATE public.territories SET %I = GREATEST(0, %I + $1) WHERE name = $2',
                a.metric, a.metric
            ) USING a.delta, a.territory_name;
        END IF;
    END LOOP;
END;
$fn$ LANGUAGE plpgsql SECURITY DEFINER;

SELECT public.recalculate_campaign_map();
