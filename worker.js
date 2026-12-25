// ================================================================
// BingoCardGenerator.Online — LemonSqueezy License Verifier
// Deploy to Cloudflare Workers (free tier)
//
// SETUP:
// 1. Worker named "bcg-license-verify" in Cloudflare dashboard
// 2. Paste this code into the worker editor
// 3. Settings → Variables and Secrets → add TWO secrets:
//      Name: LS_API_KEY           Value: your LemonSqueezy API key
//      Name: EXPORT_SIGNING_JWK   Value: the PRIVATE JWK (ECDSA P-256), see below
// 4. Deploy.
//
// The matching PUBLIC key (SPKI base64) is embedded in index.html as
// EXPORT_TOKEN_PUBKEY_SPKI_B64 so the browser can verify export tokens.
//
// KEY GENERATION (run once, locally with Node 18+; save to genkey.js and run):
//   const { webcrypto } = require("crypto");
//   (async () => {
//     const kp = await webcrypto.subtle.generateKey(
//       { name:"ECDSA", namedCurve:"P-256" }, true, ["sign","verify"]);
//     const jwk  = await webcrypto.subtle.exportKey("jwk", kp.privateKey);
//     const spki = await webcrypto.subtle.exportKey("spki", kp.publicKey);
//     console.log("PRIVATE (EXPORT_SIGNING_JWK secret):\n" + JSON.stringify(jwk));
//     console.log("\nPUBLIC (index.html EXPORT_TOKEN_PUBKEY_SPKI_B64):\n"
//       + Buffer.from(spki).toString("base64"));
//   })();
// ================================================================

const ALLOWED_ORIGINS = [
  'https://bingocardgenerator.online',
  'https://tooniebuckerooni.github.io', // GitHub Pages testing URL
];

const TOKEN_TTL_MS = 5 * 60 * 1000; // export token valid for 5 minutes

// Exact match (4 Nov 2026): startsWith let https://bingocardgenerator.online.evil.com
// through. CORS is not the security boundary here, but there is no reason to be loose.
function getAllowedOrigin(request) {
  const origin = request.headers.get('Origin') || '';
  return ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
}

// Which LemonSqueezy licences may unlock Pro (4 Nov 2026). The store is shared
// with fatcityentertainment.com, so without this ANY active licence key from that
// store would pass. Optional on purpose: with neither variable set, behaviour is
// exactly as before, so re-pasting this file can never lock anyone out.
//   LS_STORE_ID     e.g. "12345"            (Settings > Stores in LemonSqueezy)
//   LS_PRODUCT_IDS  e.g. "111,222,333"      (the Generator pass products only)
function licenceAllowed(data, env) {
  const meta = (data && data.meta) || {};
  if (env.LS_STORE_ID && String(meta.store_id) !== String(env.LS_STORE_ID).trim()) return false;
  if (env.LS_PRODUCT_IDS) {
    const ids = String(env.LS_PRODUCT_IDS).split(',').map(s => s.trim()).filter(Boolean);
    if (ids.length && ids.indexOf(String(meta.product_id)) === -1) return false;
  }
  return true;
}

// PayPal-bought licences (25 Dec 2026). Keys that start "FCE-" were sold through
// PayPal by the fce-checkout Worker, which answers the same validate/activate API
// as Lemon Squeezy. They are routed there instead of to LS, and they skip the LS
// store/product filter (fce-checkout only ever issues keys for Generator passes).
// FCE_LICENSE_URL e.g. "https://fce-checkout.dustinramsbottom.workers.dev". Unset,
// nothing changes: every key goes to Lemon Squeezy exactly as before.
function isFceKey(key, env) {
  return !!env.FCE_LICENSE_URL && /^FCE-/i.test(String(key || '').trim());
}
function licenseApi(key, env, path) {
  return isFceKey(key, env)
    ? String(env.FCE_LICENSE_URL).replace(/\/+$/, '') + '/v1/licenses/' + path
    : 'https://api.lemonsqueezy.com/v1/licenses/' + path;
}
function allowedFor(key, data, env) {
  return isFceKey(key, env) ? true : licenceAllowed(data, env);
}

export default {
  async fetch(request, env) {

    // CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': getAllowedOrigin(request),
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
        }
      });
    }

    const headers = {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': getAllowedOrigin(request),
    };

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ valid: false, error: 'Method not allowed' }), { status: 405, headers });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return new Response(JSON.stringify({ valid: false, error: 'Invalid request body' }), { status: 400, headers });
    }

    const { license_key, instance_id, action } = body;

    if (!license_key) {
      return new Response(JSON.stringify({ valid: false, error: 'No license key provided' }), { status: 400, headers });
    }

    // --- EXPORT TOKEN (fail CLOSED: authorizes clean/unlimited exports) ---
    // Handled before the shared try/catch so it can NEVER fall into the
    // fail-open path below. A license outage means no token, full stop.
    if (action === 'export_token') {
      // Every refusal carries a short `reason` code (5 Dec 2026). Before this the
      // Worker answered a bare {valid:false} for all of them, so a Pro customer
      // who got a watermarked PDF could not be told apart from a forged request,
      // an expired pass, a bad signing key or an LS outage. Codes only, no secrets.
      const no = (reason) => new Response(JSON.stringify({ valid: false, reason }), { headers });
      try {
        if (!env.EXPORT_SIGNING_JWK) return no('no_signing_key');
        const res = await fetch(licenseApi(license_key, env, 'validate'), {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${env.LS_API_KEY}`,
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ license_key, instance_id: instance_id || undefined }),
        });
        const data = await res.json();
        if (data.valid !== true) return no('ls_invalid:' + String(data.error || data.license_key?.status || 'unknown').slice(0, 60));
        if (data.license_key?.status !== 'active') return no('ls_status:' + String(data.license_key?.status || 'unknown'));
        if (!allowedFor(license_key, data, env)) return no('product_not_allowed');
        const exp = Date.now() + TOKEN_TTL_MS;
        let token;
        try {
          token = await signExportToken({ device_id: body.device_id || null, exp }, env.EXPORT_SIGNING_JWK);
        } catch (e) {
          console.error('export token signing failed:', e && e.message);
          return no('sign_failed');
        }
        return new Response(JSON.stringify({ valid: true, token, exp }), { headers });
      } catch (e) {
        // FAIL CLOSED — any error means no clean export.
        console.error('export_token error:', e && e.message);
        return no('ls_unreachable');
      }
    }

    try {
      // --- ACTIVATE (first use on a device) ---
      // Fails CLOSED, unlike validate below (5 Dec 2026). Failing open here told the
      // browser "Pro activated" for ANY string whenever LS hiccuped, with no
      // instance behind it: the customer saw Pro controls (logo, branding) while
      // every export, which is gated separately, came out as a watermarked demo.
      if (action === 'activate') {
        let ares;
        try {
          ares = await fetch(licenseApi(license_key, env, 'activate'), {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${env.LS_API_KEY}`,
              'Content-Type': 'application/json',
              'Accept': 'application/json',
            },
            body: JSON.stringify({
              license_key,
              instance_name: body.instance_name || 'BCG Device',
            }),
          });
          const adata = await ares.json();
          if (adata.activated && allowedFor(license_key, adata, env)) {
            return new Response(JSON.stringify({
              valid: true,
              instance_id: adata.instance?.id || null,
              status: adata.license_key?.status || 'active',
            }), { headers });
          }
          return new Response(JSON.stringify({
            valid: false,
            error: adata.activated
              ? 'This key is for a different product and cannot unlock the generator.'
              : (adata.error || 'Activation failed — check your license key and try again.'),
          }), { headers });
        } catch (e) {
          console.error('LS activate error:', e && e.message);
          return new Response(JSON.stringify({
            valid: false,
            error: 'Could not reach the license server — please try again in a minute.',
          }), { headers });
        }
      }
      // --- VALIDATE (periodic re-check, on every page load if Pro active) ---
      const res = await fetch(licenseApi(license_key, env, 'validate'), {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${env.LS_API_KEY}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify({
          license_key,
          instance_id: instance_id || undefined,
        }),
      });

      const data = await res.json();

      // Active status means subscription is paid and current
      const isActive = data.valid === true && data.license_key?.status === 'active' && allowedFor(license_key, data, env);

      return new Response(JSON.stringify({
        valid: isActive,
        status: data.license_key?.status || 'unknown',
        error: isActive ? null : (
          data.license_key?.status === 'inactive'
            ? 'Subscription has been cancelled or expired.'
            : data.error || 'License not valid.'
        ),
      }), { headers });

    } catch (e) {
      // VALIDATE only: if the LS API is down, fail open so a customer who is
      // already activated is not locked out mid-session. Activate and
      // export_token both fail CLOSED. Clean exports are gated separately by
      // export_token, which never falls through to here.
      console.error('LS API error:', e.message);
      return new Response(JSON.stringify({
        valid: true,
        status: 'unverified',
        warning: 'Could not reach verification server — access temporarily granted.',
      }), { headers });
    }
  }
};

// ---- Export-token signing (ECDSA P-256 / SHA-256) --------------------------
// Token = base64url(payloadJSON) + "." + base64url(signature). payload =
// { device_id, exp(ms) }. Signature is over the UTF-8 bytes of the payload
// segment string; WebCrypto emits IEEE P1363 (r||s), which index.html verifies.
let _signKey = null;
async function getSignKey(jwkStr) {
  if (_signKey) return _signKey;
  const jwk = typeof jwkStr === 'string' ? JSON.parse(jwkStr) : jwkStr;
  _signKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return _signKey;
}
function b64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function signExportToken(payload, jwkStr) {
  const key = await getSignKey(jwkStr);
  const seg = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(seg));
  return seg + '.' + b64url(new Uint8Array(sig));
}
