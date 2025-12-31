const nodemailer = require('nodemailer');
const fs = require('fs').promises;
const path = require('path');
const dotenv = require('dotenv');
dotenv.config()
/**
 * EmailDto fields:
 * @typedef {Object} EmailDto
 * @property {string|string[]} to - recipient email or array of emails
 * @property {string} subject
 * @property {string} [text]
 * @property {string} [from]
 * @property {string} [template] - template file name inside `email-templates` (e.g., 'confirmation.html')
 * @property {Object} [templateData] - key/value map to replace in template ({{key}})
 */

const TEMPLATES_DIR = path.join(__dirname, 'email-templates');

async function renderTemplate(templateName, data = {}) {
  const filePath = path.join(TEMPLATES_DIR, templateName);
  let html = await fs.readFile(filePath, 'utf8');

  // Simple placeholder replacement: {{key}} -> value
  for (const [key, val] of Object.entries(data)) {
    const re = new RegExp('{{\s*' + escapeRegExp(key) + '\s*}}', 'g');
    html = html.replace(re, String(val));
  }

  // Remove unreplaced placeholders
  html = html.replace(/{{\s*[^}]+\s*}}/g, '');
  return html;
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Sends email(s) using nodemailer. Uses environment variables for credentials.
 * Required env vars: EMAIL_FROM (optional), EMAIL_USER, EMAIL_PASS
 * If EMAIL_TRANSPORT_URL is set, nodemailer will use it as transport (eg. SMTP url).
 *
 * @param {EmailDto} emailObject
 */
async function sendEmail(emailObject = {}) {
  if (!emailObject) throw new Error('emailObject is required');

  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;
  const fromDefault = process.env.EMAIL_FROM || (user ? user : undefined);

  if (!user || !pass) {
    throw new Error('Missing EMAIL_USER or EMAIL_PASS environment variables for email transport');
  }

  // Use SMTP url if provided (e.g., smtp://user:pass@smtp.example.com)
  const transportOpts = process.env.EMAIL_TRANSPORT_URL
    ? process.env.EMAIL_TRANSPORT_URL
    : { service: 'gmail', auth: { user, pass } };

  const transporter = nodemailer.createTransport(transportOpts);

  let html;
  if (emailObject.template) {
    html = await renderTemplate(emailObject.template, emailObject.templateData || {});
  } else if (emailObject.html) {
    html = emailObject.html;
  }

  const toField = Array.isArray(emailObject.to) ? emailObject.to.join(',') : emailObject.to;

  const mailOptions = {
    from: emailObject.from || fromDefault || 'no-reply@example.com',
    to: toField,
    subject: emailObject.subject || '',
    text: emailObject.text || undefined,
    html: html || undefined
  };

  // Send mail and return result
  const info = await transporter.sendMail(mailOptions);

  // TODO: Persist/send log about sent email (info.accepted/ info.rejected)
  return info;
}

module.exports = { sendEmail, renderTemplate };
