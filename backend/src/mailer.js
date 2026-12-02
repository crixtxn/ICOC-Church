const nodemailer = require('nodemailer');

let transporter = null;
const enabled = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

function getTransporter() {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 465);
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transporter;
}

async function sendContactEmail({ name, email, interest, message }) {
  if (!enabled()) return false;
  await getTransporter().sendMail({
    from: `"ICOC Daet Website" <${process.env.SMTP_USER}>`,
    to: process.env.MAIL_TO || process.env.SMTP_USER,
    replyTo: `"${name.replace(/"/g, '')}" <${email}>`,
    subject: `New website message from ${name}${interest ? ` — ${interest}` : ''}`,
    text: `Name: ${name}\nEmail: ${email}\nInterested in: ${interest || '-'}\n\n${message}`,
  });
  return true;
}

module.exports = { sendContactEmail, enabled };
