# Warhammer 40k Slow Grow Trainer

A web app for running a local Warhammer 40,000 escalation league: pairings, battle reports, hobby progress, army rosters with 11th Edition Munitorum Field Manual points, and a narrative campaign map driven by what commanders do at the table.

## Features

- **War Effort** (`/dashboard`): a globe of the six war zones, a sector map per war zone showing who fought in each round, faction control of each territory, the deeds that shaped it, and approved Legendary Moments.
- **Battles** (`/battles`): each commander's pairings for the current round, live VP tracking, battle reports with a TL;DR, honour ratings, the round's Battlefield Conditions, and an uncontested claim when an opponent withdraws.
- **Logistics** (`/logistics`): hobby milestones with photo uploads.
- **Profile** (`/profile`): commander details and an army roster priced from the unit registry.
- **Gallery** and **Assessments**: hobby photos and campaign award votes.
- **Briefing** and **FAQ**: public pages explaining the league and campaign rules.
- **Admin** (`/admin`): matchmaking, manual pairings and byes, advancing the round, global events, adjudicating battle reports into deeds, approving Legendary Moments, venues, and the unit points registry.

## How the campaign map works

Winning a battle does not move the map. An admin reads each battle report in Report Adjudication and credits the deeds it describes, from the catalogue in `src/data/campaignDeeds.ts`. Each deed is a row in the `campaign_awards` ledger, and the database rebuilds territory scores by replaying that ledger, so awards can be withdrawn and the map recomputes. Control of a territory is each faction's share of its influence (`src/data/territoryInfluence.ts`).

Advancing the round in Admin switches on that round's environmental effects (`global_events` with a `campaign_month`) through a database trigger.

War zone names live only in `src/data/theatres.ts`. Import them from there rather than retyping them.

## Local setup

1. Install dependencies: `npm install`
2. Create `.env.local` with your Supabase project keys:
   ```
   VITE_SUPABASE_URL=your_project_url
   VITE_SUPABASE_ANON_KEY=your_anon_key
   ```
3. Start the dev server: `npm run dev`

Other scripts: `npm test` (Vitest), `npm run lint`, `npm run build`.

## Database

The backend is Supabase (Postgres, auth, storage). Schema changes are migrations in `supabase/migrations/`, applied by pasting each new file into the Supabase SQL editor (or `npx supabase db push`). The app is deployed separately, so a migration the code depends on must be applied before the code that needs it goes live.

### Unit points

The `unit_points` registry is priced from the 11th Edition Munitorum Field Manual site, Legends included. When GW updates points, generate a sync migration and apply it:

```
npm run db:sync-points -- supabase/migrations/<YYYYMMDDHHMMSS>_sync_unit_points.sql
```

It updates points, model-count tiers and wargear that differ from the site, inserts missing units, and deletes rows the site no longer lists unless a commander's roster still uses that name. It finishes with a report of every change. The site's prices replace any points edited by hand in Admin.

## Deployment

Render builds the static site from `main` on every push (`render.yaml`), with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set in the Render dashboard. Everything in `public/` is served publicly.

## Working notes

`notes.md` is a dated log of every change, including why it was made and which migrations need applying.
