# AI Troubleshooting

## 1. `API Status: Not Configured` or `503 AI_UNCONFIGURED`
- Ensure `GEMINI_API_KEY` is set in `.env.local` (server-side, **without** `NEXT_PUBLIC_`) and restart `npm run dev` / `npm run start`.

## 2. Flashcards show `Audio pending budget`
- Either the daily or monthly AI budget cap was reached when synthesizing audio. Cards were safely saved. Open `/ai/usage` to check remaining budget, and click **Audio pending budget** on any card once budget refreshes to retry.

## 3. Daily or monthly limit reached too quickly
- Visit `/ai/usage` to review per-feature token spend and verify whether external Google AI Studio adjustments were recorded.
- Switch to `adaptive` daily mode in `/ai/settings` so unused budget earlier in the month automatically distributes across remaining days, and use `economy` (`gemini-2.5-flash-lite`) for routine tasks.

## 4. Migrations missing errors
- Confirm SQL migrations `0004_ai_stage2_schema.sql` and `0005_ai_rls_and_functions.sql` have been applied cleanly in order after `0001`–`0003`.
