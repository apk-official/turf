/**
 * Thin wrapper around ElevenLabs' text-to-speech REST endpoint. Requires
 * ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID (see .env.example).
 */
export async function textToSpeech(text: string): Promise<Buffer> {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    throw new Error("ELEVENLABS_API_KEY / ELEVENLABS_VOICE_ID not set (see .env.example).");
  }

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, model_id: "eleven_flash_v2_5" }),
  });

  if (!res.ok) {
    throw new Error(`ElevenLabs API error (${res.status})`);
  }

  return Buffer.from(await res.arrayBuffer());
}
