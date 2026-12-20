"use node";
import { action } from "./_generated/server";
import { v } from "convex/values";

/**
 * Partner integration: AssemblyAI voice-to-deal.
 * Speak "Presage premium, fifty eight dollars, expires in two days" and get a
 * structured deal back. Requires ASSEMBLYAI_API_KEY on the Convex deployment:
 *   npx convex env set ASSEMBLYAI_API_KEY <key>
 * Without a key it fails loudly with setup instructions — never fakes a result.
 */
export const transcribeDealNote = action({
  args: { audioUrl: v.string() },
  handler: async (_ctx, { audioUrl }) => {
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (!key) throw new Error("Set ASSEMBLYAI_API_KEY on the Convex deployment first (see README).");

    const submit = await fetch("https://api.assemblyai.com/v2/transcript", {
      method: "POST",
      headers: { authorization: key, "content-type": "application/json" },
      body: JSON.stringify({ audio_url: audioUrl, speech_model: "best" }),
    });
    if (!submit.ok) throw new Error(`AssemblyAI submit failed: ${submit.status}`);
    const { id } = await submit.json();

    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const poll = await fetch(`https://api.assemblyai.com/v2/transcript/${id}`, {
        headers: { authorization: key },
      });
      const data = await poll.json();
      if (data.status === "completed") return { text: data.text as string };
      if (data.status === "error") throw new Error(`AssemblyAI error: ${data.error}`);
    }
    throw new Error("AssemblyAI transcription timed out");
  },
});
