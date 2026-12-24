// Zero-dependency Real-Time Cloud Sync Engine (Supabase REST + Realtime WebSocket + Smart Polling Fallback)
// Allows Supervisors, Teachers, Students, and Parents on different phones to sync live automatically.
import { APP_CONFIG } from './app-config.js?v=23';

const CLOUD_CONFIG_KEY = APP_CONFIG.cloudConfigKey;
const DEFAULT_ROOM_ID = APP_CONFIG.defaultRoomId;

export const SUPABASE_SETUP_SQL = `-- Run once in Supabase SQL Editor (https://supabase.com/dashboard -> SQL Editor)
create table if not exists public.itqan_sync (
  room_id text primary key,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text default ''
);

-- Required table & schema privileges for Supabase Publishable / Anon API keys
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.itqan_sync to anon, authenticated;

alter table public.itqan_sync enable row level security;

-- Allow read/write via your project's public publishable/anon key scoped by room_id
drop policy if exists "itqan_sync_all" on public.itqan_sync;
create policy "itqan_sync_all"
  on public.itqan_sync
  for all
  to anon, authenticated
  using (true)
  with check (true);

-- Enable live WebSocket broadcasts for this table (safe to re-run)
do $$
begin
  alter publication supabase_realtime add table public.itqan_sync;
exception when duplicate_object then
  null;
end $$;
`;

export function loadCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (cfg && cfg.url && cfg.anonKey && cfg.roomId) return cfg;
  } catch {}
  return null;
}

export function saveCloudConfig(cfg) {
  try {
    if (!cfg || !cfg.url || !cfg.anonKey) {
      localStorage.removeItem(CLOUD_CONFIG_KEY);
      return;
    }
    const clean = {
      url: String(cfg.url).trim().replace(/\/+$/, ''),
      anonKey: String(cfg.anonKey).trim(),
      roomId: String(cfg.roomId || DEFAULT_ROOM_ID).trim() || DEFAULT_ROOM_ID,
      enabled: cfg.enabled !== false,
    };
    localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(clean));
  } catch {}
}

export function clearCloudConfig() {
  try { localStorage.removeItem(CLOUD_CONFIG_KEY); } catch {}
}

export function encodeCloudSyncLink(cfg, baseUrl) {
  const payload = {
    v: 1,
    u: String(cfg.url || '').trim().replace(/\/+$/, ''),
    k: String(cfg.anonKey || '').trim(),
    r: String(cfg.roomId || DEFAULT_ROOM_ID).trim() || DEFAULT_ROOM_ID,
  };
  const bytes = new TextEncoder().encode(JSON.stringify(payload));
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const tok = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const cleanBase = String(baseUrl || '').split('#')[0];
  return `${cleanBase}#sync=${tok}`;
}

export function decodeCloudSyncToken(tokenOrHash) {
  try {
    const clean = String(tokenOrHash || '').replace(/^#?sync=/, '').trim();
    if (!clean) return null;
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const bin = atob(clean.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const obj = JSON.parse(new TextDecoder().decode(bytes));
    if (obj && obj.v === 1 && obj.u && obj.k) {
      return { url: obj.u, anonKey: obj.k, roomId: obj.r || DEFAULT_ROOM_ID, enabled: true };
    }
  } catch {}
  return null;
}

function stripLocalOnlyFields(state) {
  const { syncQueue, ...shared } = state || {};
  return {
    ...shared,
    version: state?.version || 6,
    isDemoSeed: Boolean(state?.isDemoSeed),
    updatedAt: state?.updatedAt || new Date().toISOString(),
    revision: Number.isFinite(Number(state?.revision)) ? Number(state.revision) : 1,
    syncQueue: [],
  };
}

/**
 * Creates a live Supabase Cloud Sync controller for one Halaqah room.
 */
export function createCloudSyncController({ onRemoteState, onStatusChange } = {}) {
  let config = null;
  let ws = null;
  let heartbeatTimer = null;
  let pollTimer = null;
  let pushTimer = null;
  let lastSeenUpdatedAt = '';
  let status = 'disconnected'; // disconnected | connecting | connected | syncing | error
  let lastError = '';
  const clientId = `cli_${Math.random().toString(36).slice(2, 10)}`;

  function setStatus(next, err = '') {
    status = next;
    lastError = err;
    if (onStatusChange) onStatusChange({ status, lastError, lastSyncedAt: lastSeenUpdatedAt, roomId: config?.roomId || '' });
  }

  function restHeaders() {
    const headers = {
      apikey: config.anonKey,
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    };
    // Only send Authorization Bearer for legacy JWT keys (eyJ...); new sb_publishable_ keys authenticate via apikey header
    if (!String(config.anonKey || '').startsWith('sb_publishable_')) {
      headers.Authorization = `Bearer ${config.anonKey}`;
    }
    return headers;
  }

  async function pullState() {
    if (!config || !config.enabled) return { ok: false, reason: 'not_configured' };
    try {
      const endpoint = `${config.url}/rest/v1/itqan_sync?room_id=eq.${encodeURIComponent(config.roomId)}&select=room_id,state,updated_at,updated_by`;
      const resp = await fetch(endpoint, { headers: restHeaders() });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        setStatus('error', `HTTP ${resp.status}${txt ? ': ' + txt.slice(0, 120) : ''}`);
        return { ok: false, status: resp.status };
      }
      const rows = await resp.json();
      if (Array.isArray(rows) && rows.length > 0) {
        const row = rows[0];
        const ts = String(row.updated_at || '');
        if (ts && ts !== lastSeenUpdatedAt && row.updated_by !== clientId && row.state && typeof row.state === 'object') {
          lastSeenUpdatedAt = ts;
          if (onRemoteState) onRemoteState(row.state, ts);
        } else if (ts) {
          lastSeenUpdatedAt = ts;
        }
        setStatus('connected');
        return { ok: true, found: true, updatedAt: ts, state: row.state };
      }
      setStatus('connected');
      return { ok: true, found: false };
    } catch (e) {
      setStatus('error', e?.message || 'Network error');
      return { ok: false, error: e?.message };
    }
  }

  async function pushStateNow(state) {
    if (!config || !config.enabled) return { ok: false, reason: 'not_configured' };
    setStatus('syncing');
    try {
      const nowIso = new Date().toISOString();
      const endpoint = `${config.url}/rest/v1/itqan_sync?on_conflict=room_id`;
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: restHeaders(),
        body: JSON.stringify({
          room_id: config.roomId,
          state: stripLocalOnlyFields(state),
          updated_at: nowIso,
          updated_by: clientId,
        }),
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        setStatus('error', `HTTP ${resp.status}${txt ? ': ' + txt.slice(0, 120) : ''}`);
        return { ok: false, status: resp.status };
      }
      lastSeenUpdatedAt = nowIso;
      setStatus('connected');
      return { ok: true, updatedAt: nowIso };
    } catch (e) {
      setStatus('error', e?.message || 'Network error');
      return { ok: false, error: e?.message };
    }
  }

  function schedulePush(state, delayMs = 600) {
    if (!config || !config.enabled) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushStateNow(state);
    }, delayMs);
  }

  function openRealtimeSocket() {
    if (!config || !config.enabled || typeof WebSocket === 'undefined') return;
    closeSocket();
    try {
      const wsBase = config.url.replace(/^http/i, 'ws');
      const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(config.anonKey)}&vsn=1.0.0`;
      ws = new WebSocket(wsUrl);
      let refCounter = 1;

      ws.onopen = () => {
        const topic = `realtime:public:itqan_sync:room_id=eq.${config.roomId}`;
        ws.send(
          JSON.stringify({
            topic,
            event: 'phx_join',
            payload: {
              config: {
                postgres_changes: [
                  { event: '*', schema: 'public', table: 'itqan_sync', filter: `room_id=eq.${config.roomId}` },
                ],
              },
            },
            ref: String(refCounter++),
          })
        );
        heartbeatTimer = setInterval(() => {
          if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(refCounter++) }));
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          const rec = msg?.payload?.data?.record || msg?.payload?.record;
          if (rec && rec.room_id === config.roomId && rec.updated_by !== clientId && rec.state) {
            const ts = String(rec.updated_at || new Date().toISOString());
            if (ts !== lastSeenUpdatedAt) {
              lastSeenUpdatedAt = ts;
              if (onRemoteState) onRemoteState(rec.state, ts);
              setStatus('connected');
            }
          }
        } catch {}
      };

      ws.onerror = () => {
        // Polling fallback keeps real-time sync working seamlessly
      };
    } catch {}
  }

  function closeSocket() {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (ws) {
      try { ws.close(); } catch {}
      ws = null;
    }
  }

  function stop() {
    closeSocket();
    clearInterval(pollTimer);
    pollTimer = null;
    clearTimeout(pushTimer);
    pushTimer = null;
    config = null;
    setStatus('disconnected');
  }

  async function connect(newCfg, localState) {
    stop();
    if (!newCfg || !newCfg.url || !newCfg.anonKey || newCfg.enabled === false) {
      return { ok: false, reason: 'disabled' };
    }
    config = {
      url: String(newCfg.url).trim().replace(/\/+$/, ''),
      anonKey: String(newCfg.anonKey).trim(),
      roomId: String(newCfg.roomId || DEFAULT_ROOM_ID).trim() || DEFAULT_ROOM_ID,
      enabled: true,
    };
    setStatus('connecting');
    const pulled = await pullState();
    const remoteState = pulled.state;
    const localIsReal = Boolean(localState && !localState.isDemoSeed);
    const remoteIsSeed = Boolean(remoteState?.isDemoSeed);
    const localNewerThanRemote =
      localIsReal &&
      remoteState &&
      (remoteIsSeed ||
        (String(localState.updatedAt || '') > String(remoteState.updatedAt || pulled.updatedAt || '')));
    if (pulled.ok && ((!pulled.found && localState) || localNewerThanRemote)) {
      await pushStateNow(localState);
    }
    openRealtimeSocket();
    pollTimer = setInterval(() => {
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        pullState();
      }
    }, 12000);
    return pulled;
  }

  return {
    connect,
    stop,
    pullState,
    pushStateNow,
    schedulePush,
    getStatus: () => ({ status, lastError, lastSyncedAt: lastSeenUpdatedAt, roomId: config?.roomId || '' }),
    isConnected: () => Boolean(config && config.enabled && status !== 'disconnected'),
  };
}
