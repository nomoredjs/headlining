# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

The owner, alone. headlin.ing is a personal, non-commercial, open source project for exploring data about electronic music DJs. No outside audience is planned for, though the repository is public.

The job: look up a DJ, see where their numbers come from, and compare them with others.

## Product Purpose

"Basketball-Reference for electronic music." Each DJ has a profile with their shows, releases, audience numbers and eight scores, and a leaderboard ranks them all. It works when a question about a DJ can be answered from collected data, not from reputation.

## Positioning

Scores come from real data, not a fan vote. Eight axes are built from shows, releases and audience numbers, and Scene Authority (underground respect) carries the most weight.

## Operating Context

- Runs on the owner's computer with `npm run dev`, from a data bundle or a Supabase database.
- Scripts collect the data. The site only reads it.
- Pages: leaderboard (home), artist profile with five tabs (Overview, Gigs, Releases, Network, Leaderboard), and compare.

## Capabilities and Constraints

- Next.js, Tailwind and Recharts. Dark theme only.
- No artist data is hardcoded in components.
- Eight axes: Festival, Club, Social, Streaming, Releases, Geographic, Connectivity, Scene Authority. "Overall" is their weighted score.
- Scene Authority is judged by hand for some artists and estimated for the rest. The page says which kind of source each axis has.
- Editorial notes contain no numbers, because numbers go out of date.
- Songkick misses some club nights, so show counts can be low. There are no Instagram follower counts.
- Undecided: whether the site is ever put online for others.

## Brand Commitments

- Name: headlin.ing, written `headlin` + `.ing`.
- `CLAUDE.md` asks for pages to match the prototype, `headlining-dom-dolla.jsx`. Asked what future design changes must keep, the owner did not pick the prototype's look or the "not a better DJ" note. Check with the owner before replacing either.

## Evidence on Hand

- Collected data: `data/snapshot/` (not in git).
- Hand-entered artists, residencies and credibility scores: `data/seed/`.
- Spec and background: `HEADLINING-CURSOR-HANDOFF.md`, `MVP-DATA-BLUEPRINT.md`.
- None exist, so never invent them: testimonials, press, user counts, artist photos.

## Product Principles

1. Show only numbers with real data behind them. Hide what is missing: no zeros, no placeholders.
2. Say where a number comes from, and when it is an estimate or a judgement.
3. Every page is fully usable on a phone.
4. The data is the point. Comparing and looking things up come before decoration.
