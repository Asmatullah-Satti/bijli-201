// Vercel serverless function. Sends the "200 units" warning from the team's Gmail.
// The browser sends only numbers; the text is written here, so nobody can use this to send their own message.
import nodemailer from 'nodemailer';

const NAMES = { geyser: ['Geyser', 'گیزر'], heater: ['Heater', 'ہیٹر'], ac: ['AC', 'اے سی'], pump: ['Pani ki motor', 'پانی کی موٹر'], iron: ['Istri', 'استری'], wash: ['Washing machine', 'واشنگ مشین'], fan: ['Pankhe', 'پنکھے'], light: ['Lights', 'لائٹیں'], tv: ['TV', 'ٹی وی'], ups: ['UPS', 'یو پی ایس'] };
const num = (v, max) => (Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : null);
const time = (m, ur) => {
  const h = Math.floor(m / 60), r = m % 60;
  return [h && h + (h > 1 ? (ur ? ' گھنٹے' : ' ghante') : ur ? ' گھنٹہ' : ' ghanta'), r && r + (ur ? ' منٹ' : ' min')].filter(Boolean).join(' ') || (ur ? 'بند' : 'band');
};

// Simple limit: 5 emails an hour per visitor. It resets when the function restarts.
const hits = new Map();
function limited(ip) {
  const now = Date.now(), list = (hits.get(ip) || []).filter(t => now - t < 36e5);
  if (list.length >= 5) return true;
  hits.set(ip, [...list, now]);
  return false;
}

// Reminder two days before the limit, at 7 PM Karachi time
function calendar(cross) {
  const at = new Date(cross.getTime() - 2 * 864e5 + 14 * 36e5), soon = new Date(Date.now() + 12 * 36e5);
  const f = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), start = at > soon ? at : soon;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bijli 201//EN', 'METHOD:PUBLISH', 'BEGIN:VEVENT', `UID:${Date.now()}@bijli201`, `DTSTAMP:${f(new Date())}`, `DTSTART:${f(start)}`, `DTEND:${f(new Date(start.getTime() + 9e5))}`, 'SUMMARY:Bijli 201: meter dobara check karein', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Meter check karein', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}

export default async function handler(req, res) {
  const { GMAIL_USER, GMAIL_APP_PASSWORD, SMTP_URL } = process.env;
  // The page asks this first and hides the email box until Gmail is set up
  if (req.method === 'GET') return res.status(200).json({ ready: Boolean(SMTP_URL || (GMAIL_USER && GMAIL_APP_PASSWORD)) });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!SMTP_URL && !(GMAIL_USER && GMAIL_APP_PASSWORD)) return res.status(500).json({ error: 'Server par GMAIL_USER aur GMAIL_APP_PASSWORD set nahi hain.' });

  const b = req.body || {}, ur = b.lang === 'ur';
  const to = typeof b.to === 'string' ? b.to.trim() : '';
  const used = num(b.used, 1e5), forecast = num(b.forecast, 1e5), goal = num(b.goal, 700), bill = num(b.bill, 1e8), saving = num(b.saving, 1e8);
  const cross = /^\d{4}-\d{2}-\d{2}$/.test(b.cross) ? new Date(b.cross + 'T00:00:00Z') : null;
  if (to.length > 120 || !/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[a-z]{2,}$/i.test(to)) return res.status(400).json({ error: 'Email theek nahi hai.' });
  if ([used, forecast, goal, bill].includes(null) || !cross || isNaN(cross)) return res.status(400).json({ error: 'Request theek nahi hai.' });
  if (limited(String(req.headers?.['x-forwarded-for'] || '').split(',')[0])) return res.status(429).json({ error: 'Bohat emails ho gayin. Aik ghante baad koshish karein.' });

  const jobs = (Array.isArray(b.jobs) ? b.jobs : []).slice(0, 10).filter(j => Object.hasOwn(NAMES, j?.id) && num(j.now, 1440) !== null && num(j.plan, 1440) !== null)
    .map(j => `- ${NAMES[j.id][+ur]}: ${time(num(j.now, 1440), ur)} ${ur ? 'کے بجائے' : 'ke bajaye'} ${time(num(j.plan, 1440), ur)}`).join('\n');
  const day = cross.toLocaleDateString(ur ? 'ur-PK-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const money = n => (ur ? `${n.toLocaleString('en-US')} روپے` : `Rs ${n.toLocaleString('en-US')}`);
  const subject = ur ? `خبردار: ${day} کو ${goal} یونٹ پار ہو جائیں گے` : `Khabardar: ${day} ko ${goal} units paar ho jayenge`;
  const text = ur
    ? `اب تک ${used} یونٹ چل چکے ہیں۔ اسی رفتار سے مہینہ ${forecast} یونٹ پر ختم ہوگا اور بل اندازاً ${money(bill)} ہوگا (جی ایس ٹی کے بغیر)۔\n${jobs ? `\nروزانہ یہ کریں:\n${jobs}\n` : ''}${saving ? `\nاندازاً بچت: ${money(saving)}\n` : ''}\nکیلنڈر کی یاد دہانی ساتھ لگی ہے۔ یہ ای میل Bijli 201 میں آپ کا پتا لکھنے پر آئی ہے۔`
    : `Ab tak ${used} units chal chuke hain. Isi raftar se mahina ${forecast} units par khatam hoga aur bill andazan ${money(bill)} hoga (GST ke baghair).\n${jobs ? `\nRozana ye karein:\n${jobs}\n` : ''}${saving ? `\nAndazan bachat: ${money(saving)}\n` : ''}\nCalendar ka reminder saath laga hai. Ye email Bijli 201 mein aap ka pata likhne par aayi hai.`;

  try {
    const mail = nodemailer.createTransport(SMTP_URL || { service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD.replace(/\s/g, '') } });
    await mail.sendMail({
      from: { name: 'Bijli 201', address: GMAIL_USER || 'test@example.com' }, to, subject, text,
      attachments: [{ filename: 'reminder.ics', content: calendar(cross), contentType: 'text/calendar; charset=utf-8; method=PUBLISH' }],
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('Mail error', e.code, e.message);
    return res.status(502).json({ error: 'Email nahi ja saki. Thori der baad koshish karein.' });
  }
}
