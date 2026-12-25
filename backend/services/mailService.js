import nodemailer from 'nodemailer';
import { config } from '../config/env.js';
import { logger } from './logger.js';

// Emails are optional. Without a mail server, the site hides everything that needs
// one. During development, emails appear in the log instead, so links can be tried.
const { mail, isProduction } = config;
const SMTP_WITH_TLS = 465;

const transport =
  mail &&
  nodemailer.createTransport({
    host: mail.host,
    port: mail.port,
    secure: mail.port === SMTP_WITH_TLS,
    // The password never travels unencrypted.
    requireTLS: Boolean(mail.password),
    auth: mail.password ? { user: mail.user, pass: mail.password } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000
  });

export const isMailAvailable = Boolean(transport) || !isProduction;

const escapeHtml = (text) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

function asText({ paragraphs, button }) {
  const link = button ? [`${button.label}:\n${button.url}`] : [];
  return [...paragraphs, ...link, 'Sentinel AI'].join('\n\n');
}

function asHtml({ paragraphs, button }) {
  const text = paragraphs.map((paragraph) => `<p style="margin:0 0 16px">${escapeHtml(paragraph)}</p>`).join('');
  const link = button
    ? `<p style="margin:24px 0"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#1d4ed8;color:#ffffff;text-decoration:none;font-weight:600">${escapeHtml(button.label)}</a></p>`
    : '';
  return `<div style="max-width:480px;margin:0 auto;padding:24px;font:16px/1.5 system-ui,sans-serif;color:#1f2937">${text}${link}<p style="margin:32px 0 0;color:#6b7280;font-size:14px">Sentinel AI</p></div>`;
}

// Returns whether it worked, and never throws. So a request that causes an email can
// be answered at once, without waiting for the mail server.
export async function sendMail(to, { subject, ...content }) {
  if (!transport) {
    if (!isProduction) logger.info({ to, subject, text: asText(content) }, 'Email that would be sent');
    return isMailAvailable;
  }
  try {
    await transport.sendMail({ from: mail.from, to, subject, text: asText(content), html: asHtml(content) });
    logger.info({ subject }, 'Email sent');
    return true;
  } catch (error) {
    logger.error({ err: error, subject }, 'Unable to send an email');
    return false;
  }
}
