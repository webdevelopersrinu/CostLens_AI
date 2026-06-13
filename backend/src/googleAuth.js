// Google OAuth2 — builds the login URL, exchanges the code for tokens,
// and returns an authenticated Calendar client for a stored user.
import { google } from "googleapis";
import { readJson, writeJson } from "./store.js";

const SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/userinfo.email",
  "openid",
];

export function makeOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_REDIRECT_URI
  );
}

// URL the user clicks to log in + Allow.
export function getAuthUrl() {
  const oAuth2Client = makeOAuthClient();
  return oAuth2Client.generateAuthUrl({
    access_type: "offline", // needed to get a refresh_token
    prompt: "consent",
    scope: SCOPES,
  });
}

// After Google redirects back with ?code=..., turn it into tokens
// and save them per user email.
export async function handleCallback(code) {
  const oAuth2Client = makeOAuthClient();
  const { tokens } = await oAuth2Client.getToken(code);
  oAuth2Client.setCredentials(tokens);

  // Identify which Google account this is.
  const oauth2 = google.oauth2({ version: "v2", auth: oAuth2Client });
  const { data } = await oauth2.userinfo.get();
  const email = data.email;

  const all = readJson("tokens.json", {}) || {};
  all[email] = tokens;
  writeJson("tokens.json", all);
  return email;
}

export function listConnectedUsers() {
  const all = readJson("tokens.json", {}) || {};
  return Object.keys(all);
}

// Returns an authenticated Calendar client for a given user email.
export function getCalendarForUser(email) {
  const all = readJson("tokens.json", {}) || {};
  const tokens = all[email];
  if (!tokens) throw new Error(`No tokens stored for ${email}. Connect first.`);

  const oAuth2Client = makeOAuthClient();
  oAuth2Client.setCredentials(tokens);

  // Persist refreshed tokens automatically.
  oAuth2Client.on("tokens", (newTokens) => {
    const current = readJson("tokens.json", {}) || {};
    current[email] = { ...current[email], ...newTokens };
    writeJson("tokens.json", current);
  });

  return google.calendar({ version: "v3", auth: oAuth2Client });
}
