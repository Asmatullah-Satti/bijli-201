// Vercel serverless function. The Gemini key stays here and never reaches the browser.
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

const METER = `This is a photo of a household electricity meter in Pakistan.
Read the cumulative energy register in kWh. Ignore a red or decimal last digit, the serial number, voltage and other labels.
Reply with JSON only: {"reading": <whole number>} or {"reading": null} if any digit is unclear. Do not guess.`;

const ASK = `You help a Karachi household use less electricity. Use at most 90 simple words.
Use only the numbers in the data. The app has already calculated them, so do not invent rates or bills.
Give two or three practical steps. Never suggest tampering with a meter, kunda connections or unsafe wiring.
If the question is not about home electricity, say politely that you only help with that.`;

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
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        ...(mode === 'meter' && { generationConfig: { responseMimeType: 'application/json' } }),
      }),
    });
    const data = await r.json();
    if (!r.ok) {
      console.error('Gemini error', r.status, data?.error?.message);
      return res.status(502).json({ error: r.status === 429 ? 'Gemini ki limit poori ho gayi. Thori der baad koshish karein.' : 'Gemini se jawab nahi aaya.' });
    }
    const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('').trim();
    if (!text) return res.status(502).json({ error: 'Gemini ne khali jawab diya.' });
    if (mode === 'ask') return res.status(200).json({ text });

    const n = Number(JSON.parse(text).reading);
    return res.status(200).json({ reading: Number.isInteger(n) && n > 0 ? n : null });
  } catch (e) {
    console.error(e);
    return res.status(502).json({ error: 'Gemini se rabta nahi ho saka.' });
  }
}
