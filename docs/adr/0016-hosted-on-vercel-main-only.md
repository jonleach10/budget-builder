# Hosted on Vercel, deploying only from main

Decided: 2026-11-03

The app runs on Vercel's free plan with the existing Supabase project. Only `main` deploys, so merging is releasing. Every other branch is off in [vercel.json](../../vercel.json), where a change to the setting is reviewed like code. A preview per branch would put unfinished code online, kept private only by a dashboard setting, and the local sandbox already shows changes on made-up rows. Vercel holds no Supabase secret key and no database password. The owner creates the project and sets its keys, following the [deploy steps](../deploy-steps.md).

**Considered options:** previews behind Vercel's login were rejected, because they'd still need keys to real data or a second database.
