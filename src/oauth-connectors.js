'use strict';
/* OAuth connector framework (v1.1.1): real PKCE authorization-code
   flow builders for Google/Microsoft/GitHub. Honest boundary: this
   prepares the flow; access only exists after the user creates
   their own OAuth app (client ID), approves in the browser, and
   the provider returns a token. No fake "connected" state, no
   client secret in the desktop app (PKCE public client). */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.NemoOAuth = api;
})(typeof window !== 'undefined' ? window : null, function () {
  const REDIRECT_URI = 'http://127.0.0.1:8765/oauth/callback';
  const PROVIDERS = {
    google: {
      name: 'Google (Gmail + Calendar)',
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      scopes: ['openid', 'email',
        'https://www.googleapis.com/auth/gmail.readonly',
        'https://www.googleapis.com/auth/calendar.readonly'],
      setup: {
        ar: 'Google Cloud Console ← APIs & Services ← Credentials ← Create OAuth client ID (Desktop app)، فعّل Gmail API وCalendar API، وحط Client ID هنا.',
        en: 'Google Cloud Console → APIs & Services → Credentials → Create OAuth client ID (Desktop app), enable Gmail + Calendar APIs, paste the Client ID here.',
      },
    },
    microsoft: {
      name: 'Microsoft (Outlook + Calendar)',
      authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
      tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
      scopes: ['openid', 'email', 'offline_access', 'Mail.Read', 'Calendars.Read'],
      setup: {
        ar: 'Microsoft Entra ← App registrations ← New registration، ضيف Redirect URI اللي تحت، وصلاحيات Mail.Read وCalendars.Read، وحط Application (client) ID هنا.',
        en: 'Microsoft Entra → App registrations → New registration, add the redirect URI below, Mail.Read + Calendars.Read permissions, paste the Application (client) ID here.',
      },
    },
    github: {
      name: 'GitHub',
      authUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      scopes: ['read:user', 'repo'],
      setup: {
        ar: 'GitHub ← Settings ← Developer settings ← OAuth Apps ← New OAuth App، حط Redirect URI اللي تحت، وحط Client ID هنا.',
        en: 'GitHub → Settings → Developer settings → OAuth Apps → New OAuth App, set the redirect URI below, paste the Client ID here.',
      },
    },
  };
  function base64Url(bytes) {
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    const b64 = typeof btoa !== 'undefined'
      ? btoa(bin)
      : Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomVerifier() {
    const bytes = new Uint8Array(32);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      require('crypto').randomFillSync(bytes);
    }
    return base64Url(bytes);
  }
  async function pkceChallenge(verifier) {
    const data = new TextEncoder().encode(verifier);
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const digest = await crypto.subtle.digest('SHA-256', data);
      return base64Url(new Uint8Array(digest));
    }
    return base64Url(require('crypto').createHash('sha256').update(verifier).digest());
  }
  function buildAuthUrl(providerId, { clientId, challenge, state, redirectUri = REDIRECT_URI } = {}) {
    const p = PROVIDERS[providerId];
    if (!p) return { ok: false, code: 'unknown-provider' };
    if (!clientId || !String(clientId).trim()) return { ok: false, code: 'missing-client-id' };
    if (!challenge) return { ok: false, code: 'missing-challenge' };
    const params = new URLSearchParams({
      client_id: String(clientId).trim(),
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: p.scopes.join(' '),
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state: state || randomVerifier().slice(0, 24),
    });
    if (providerId === 'google') {
      params.set('access_type', 'offline');
      params.set('prompt', 'consent');
    }
    return { ok: true, url: `${p.authUrl}?${params.toString()}`, redirectUri };
  }
  function tokenRequest(providerId, { clientId, code, verifier, redirectUri = REDIRECT_URI } = {}) {
    const p = PROVIDERS[providerId];
    if (!p || !clientId || !code || !verifier) return { ok: false, code: 'missing-fields' };
    return {
      ok: true, url: p.tokenUrl, method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: String(clientId).trim(), code, code_verifier: verifier,
        grant_type: 'authorization_code', redirect_uri: redirectUri,
      }).toString(),
    };
  }
  const UI_TEXT = {
    ar: { connected: 'تم الربط بنجاح', opened: 'فتحت صفحة موافقة الخدمة في المتصفح. الربط ما بيكملش غير بموافقتك هناك.' },
    en: { connected: 'Connected successfully', opened: 'Opened the provider consent page. Nothing connects until you approve there.' },
  };
  return { PROVIDERS, REDIRECT_URI, UI_TEXT, randomVerifier, pkceChallenge, buildAuthUrl, tokenRequest };
});
