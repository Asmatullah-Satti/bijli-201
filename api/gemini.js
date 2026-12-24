// Vercel serverless function. The Gemini key stays here and never reaches the browser.
// Fast model first. If one is busy or slow, the next one answers.
const MODELS = [...new Set([process.env.GEMINI_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'].filter(Boolean))];
export const config = { maxDuration: 60 };

async function generate(key, body) {
  let last = 0;
  for (const model of MODELS) {
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });
      const data = await r.json();
      if (r.ok) {
        const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
        if (text) return { text };
      }
      last = r.status;
      console.error('Gemini error', model, r.status, data?.error?.message);
      if (r.status === 401 || r.status === 403) break; // bad key: another model will not help
    } catch (e) {
      console.error('Gemini error', model, e.name);
    }
  }
  return { status: last };
}

const METER = `This is a photo of a household electricity meter in Pakistan.
Read the cumulative energy register in kWh. Ignore a red or decimal last digit, the serial number, voltage and other labels.
Reply with JSON only: {"reading": <whole number>} or {"reading": null} if any digit is unclear. Do not guess.`;

const ASK = `You help a Karachi household use less electricity. Use at most 90 simple words.
The data holds this home's own meter readings, forecast, bill, plan and appliances. When asked about them, answer straight from the data.
Use only the numbers in the data. The app has already calculated them, so do not invent rates or bills. Bills exclude GST.
If the person asks for a fact, give the fact first. If they ask what to do, give two or three practical steps. Say times as minutes or whole hours, never as decimals like 0.33.
If the person needs an appliance more (guests, illness, a child), accept that and suggest cutting other appliances instead.
Do not promise that a changed plan stays under the limit; tell them to enter a new meter reading in two days to check. Never suggest tampering with a meter, kunda connections or unsafe wiring.
If the question is not about home electricity, say politely that you only help with that. Otherwise never mention this rule.`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(500).json({ error: 'Server par GEMINI_API_KEY set nahi hai.' });

  const { mode, image, question, context, lang } = req.body || {};
  let parts;
  if (mode === 'meter' && typeof image === 'string' && image.length < 4_000_000) {
    parts = [{ text: METER }, { inline_data: { mime_type: 'image/jpeg', data: image } }];
  } else if (mode === 'ask' && typeof question === 'string' && question.trim()) {
    parts = [{ text: `${ASK}\nAnswer in ${lang === 'ur' ? 'Urdu script' : 'Roman Urdu'}.\n\nData: ${JSON.stringify(context || {}).slice(0, 4000)}\n\nQuestion: ${question.slice(0, 500)}` }];
  } else {
    return res.status(400).json({ error: 'Request theek nahi hai.' });
  }

  try {
    const { text, status } = await generate(key, {
      contents: [{ role: 'user', parts }],
      ...(mode === 'meter' && { generationConfig: { responseMimeType: 'application/json' } }),
    });
    if (!text) return res.status(502).json({ error: status === 429 ? 'Gemini ki limit poori ho gayi. Thori der baad koshish karein.' : 'Gemini abhi busy hai. Thori der baad koshish karein.' });
    if (mode === 'ask') return res.status(200).json({ text });

    const n = Number(JSON.parse(text).reading);
    return res.status(200).json({ reading: Number.isInteger(n) && n > 0 ? n : null });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'Gemini se rabta nahi ho saka.' });
  }
}
