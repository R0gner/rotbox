/**
 * LAN-first transport for online games.
 * - Elects the strongest device on the LAN to run Room locally (0 ms for the host).
 * - Connects other LAN devices directly to the host over WebRTC DataChannels (no external STUN/TURN).
 * - Sends compact binary checkpoints (JSON meta + raw typed arrays) so the server pays 0 ms CPU while the host is alive.
 * - Yields hosting automatically if the host tab stays backgrounded while peers are connected.
 * - Falls back automatically to WebSocket relay (per-peer) or backend server hosting.
 */
import { PAUSE_SECONDS, Room, type Link, type Member } from '../../server/room';
import { decodeCheckpoint, encodeCheckpoint } from './checkpoint';
import type { Connect, Socket, SocketHandlers, TransportKind } from './client';
import type { ClientMessage } from './protocol';
import { base64ToBytes, bytesToBase64, type SignalToClient, type SignalToServer } from './signaling';

const STEP = 1000 / 60;
const CHECKPOINT_MS = 2500;
const HIDE_YIELD_MS = 2000;
const FALLBACK_MS = 1500;
const DROP_GRACE_MS = 350;
const SIGNAL_TYPES = new Set([
  'host', 'use-peer', 'use-server', 'peer-join', 'peer-resume', 'peer-fallback', 'peer-leave', 'signal', 'relay', 'yield-host', 'host-changed',
]);
const CHECKPOINT_MSGS = new Set([
  'start', 'goOn', 'lobby', 'add', 'drop', 'profile', 'char', 'settings', 'buy', 'lock', 'heal', 'level', 'reroll', 'ready', 'pause', 'continue', 'leave',
]);

/** Estimates how suitable this device is as the LAN host. Desktops beat tablets, which beat phones. */
export function deviceHostScore(): number {
  if (typeof RTCPeerConnection === 'undefined') return 0;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const mobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const base = !coarse && !mobile ? 100 : coarse && !mobile ? 40 : 10;
  const cores = Math.min(32, (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 2) || 2) * 2;
  const mem = Math.min(16, (typeof navigator !== 'undefined' ? (navigator as { deviceMemory?: number }).deviceMemory : 4) || 4);
  return base + cores + mem;
}

export interface LanOptions {
  lag?: number;
  forceServer?: boolean;
  hostScore?: number;
  /** Milliseconds a backgrounded host waits before yielding to another peer/server */
  hideMs?: number;
  /** Disable WebRTC peer connections (for testing relay / remote-only fallback) */
  noRtc?: boolean;
}

interface HostPeer {
  id: number;
  token: string;
  players: number;
  chars?: unknown[];
  profiles?: unknown[];
  resume: boolean;
  pc: RTCPeerConnection | null;
  ctrl: RTCDataChannel | null;
  fast: RTCDataChannel | null;
  pendingIce: RTCIceCandidateInit[];
  remoteSet: boolean;
  member: Member | null;
  joined: boolean;
  fallback: boolean;
}

/**
 * Drop-in replacement for webSocketConnect() that upgrades to a local LAN host + WebRTC DataChannels
 * whenever possible, and falls back transparently to the backend server.
 */
export function lanConnect(url: string, options: LanOptions = {}): Connect {
  const lag = options.lag ?? 0;
  const hideMs = options.hideMs ?? HIDE_YIELD_MS;
  const canHost = !options.forceServer && lag <= 0 && typeof RTCPeerConnection !== 'undefined';
  const score = canHost ? (options.hostScore ?? deviceHostScore()) : 0;

  return (h: SocketHandlers): Socket => {
    let transport: TransportKind = 'server';
    let closed = false;

    // Host state (only populated when this browser is elected LAN host)
    let room: Room | null = null;
    let selfMember: Member | null = null;
    let hostLoop: ReturnType<typeof setInterval> | null = null;
    let hostRaf = 0;
    let checkpointTimer: ReturnType<typeof setInterval> | null = null;
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPhase = '';
    const peers = new Map<number, HostPeer>();

    // Peer state (only populated when connected to another browser's LAN host)
    let peerId = 0;
    let peerPc: RTCPeerConnection | null = null;
    let peerCtrl: RTCDataChannel | null = null;
    let peerFast: RTCDataChannel | null = null;
    let peerPendingIce: RTCIceCandidateInit[] = [];
    let peerRemoteSet = false;
    let peerRelay = false;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    let dropTimer: ReturnType<typeof setTimeout> | null = null;
    const queuedToHost: (string | Uint8Array<ArrayBuffer>)[] = [];

    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';

    const sendWs = (msg: SignalToServer | string | Uint8Array<ArrayBuffer>): void => {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(typeof msg === 'string' || msg instanceof Uint8Array ? msg : JSON.stringify(msg));
    };

    const deliver = (data: string | ArrayBuffer): void => {
      if (closed) return;
      h.message(data);
    };

    // ── Host mode ──────────────────────────────────────────────────

    const flushCheckpoint = (yielded = false): void => {
      if (!room || closed) return;
      sendWs(encodeCheckpoint(room, yielded));
    };

    const clearHideTimer = (): void => {
      if (hideTimer !== null) { clearTimeout(hideTimer); hideTimer = null; }
    };

    const cleanupHostPeer = (p: HostPeer, disconnectMember: boolean): void => {
      p.ctrl?.close();
      p.fast?.close();
      p.pc?.close();
      p.ctrl = null;
      p.fast = null;
      p.pc = null;
      if (disconnectMember && room && p.member) {
        room.disconnect(p.member);
        p.member = null;
        flushCheckpoint();
      }
    };

    const stopHost = (): void => {
      clearHideTimer();
      if (hostLoop !== null) { clearInterval(hostLoop); hostLoop = null; }
      if (hostRaf) { cancelAnimationFrame(hostRaf); hostRaf = 0; }
      if (checkpointTimer !== null) { clearInterval(checkpointTimer); checkpointTimer = null; }
      for (const p of peers.values()) cleanupHostPeer(p, false);
      peers.clear();
      room = null;
      selfMember = null;
      lastPhase = '';
    };

    const attachPeerToRoom = (p: HostPeer, link: Link): void => {
      if (!room || p.joined) return;
      p.joined = true;
      if (p.resume) {
        const m = room.resume(link, p.token);
        if (!m) {
          sendWs({ t: 'peer-kick', peer: p.id, code: 'lost' });
          link.send(JSON.stringify({ t: 'error', code: 'lost' }));
          return;
        }
        p.member = m;
        flushCheckpoint();
        return;
      }
      const m = room.join(link, p.token, p.players, p.chars, p.profiles);
      if (m === 'full') {
        sendWs({ t: 'peer-kick', peer: p.id, code: 'full' });
        link.send(JSON.stringify({ t: 'error', code: 'full' }));
        return;
      }
      p.member = m;
      flushCheckpoint();
    };

    const handlePeerPayload = (p: HostPeer, data: string | ArrayBuffer): void => {
      if (!room || !p.member) return;
      if (typeof data !== 'string') {
        room.input(p.member, new Uint8Array(data));
        return;
      }
      let msg: ClientMessage;
      try { msg = JSON.parse(data) as ClientMessage; } catch { return; }
      room.message(p.member, msg);
      if (msg.t === 'leave') {
        p.member = null;
        cleanupHostPeer(p, false);
        peers.delete(p.id);
      }
      if (CHECKPOINT_MSGS.has(msg.t)) flushCheckpoint();
    };

    const addHostPeer = (id: number, token: string, players: number, resume: boolean, chars?: unknown[], profiles?: unknown[]): void => {
      if (!room) return;
      const old = peers.get(id);
      if (old) cleanupHostPeer(old, false);

      const p: HostPeer = { id, token, players, chars, profiles, resume, pc: null, ctrl: null, fast: null, pendingIce: [], remoteSet: false, member: null, joined: false, fallback: false };
      peers.set(id, p);

      if (options.noRtc || typeof RTCPeerConnection === 'undefined') return;
      const pc = new RTCPeerConnection({ iceServers: [] });
      p.pc = pc;

      const ctrl = pc.createDataChannel('ctrl', { ordered: true });
      ctrl.binaryType = 'arraybuffer';
      const fast = pc.createDataChannel('fast', { ordered: false, maxRetransmits: 0 });
      fast.binaryType = 'arraybuffer';
      p.ctrl = ctrl;
      p.fast = fast;

      const rtcLink: Link = {
        fast: true,
        get backlog() { return ctrl.bufferedAmount + (fast.readyState === 'open' ? fast.bufferedAmount : 0); },
        send: (d, unreliable) => {
          if (unreliable && fast.readyState === 'open' && typeof d !== 'string') {
            if (fast.bufferedAmount < 65_536) fast.send(d);
            return;
          }
          if (ctrl.readyState !== 'open') return;
          if (typeof d === 'string') ctrl.send(d); else ctrl.send(d);
        },
      };

      ctrl.onopen = () => {
        if (p.fallback || peers.get(id) !== p) return;
        attachPeerToRoom(p, rtcLink);
      };
      ctrl.onmessage = (e) => {
        if (peers.get(id) !== p) return;
        if (e.data instanceof ArrayBuffer || typeof e.data === 'string') handlePeerPayload(p, e.data);
      };
      fast.onmessage = (e) => {
        if (peers.get(id) !== p) return;
        if (e.data instanceof ArrayBuffer) handlePeerPayload(p, e.data);
      };
      ctrl.onclose = () => {
        if (!p.fallback && peers.get(id) === p) {
          cleanupHostPeer(p, true);
          peers.delete(id);
        }
      };

      pc.onicecandidate = (e) => {
        if (e.candidate && peers.get(id) === p) sendWs({ t: 'signal', peer: id, data: { candidate: e.candidate.toJSON() } });
      };

      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => { if (peers.get(id) === p) sendWs({ t: 'signal', peer: id, data: { sdp: offer } }); })
        .catch(() => {});
    };

    const switchPeerToRelay = (id: number): void => {
      const p = peers.get(id);
      if (!p || !room || p.fallback) return;
      p.fallback = true;
      p.ctrl?.close();
      p.fast?.close();
      p.pc?.close();
      p.ctrl = null;
      p.fast = null;
      p.pc = null;
      const relayLink: Link = {
        fast: false,
        get backlog() { return ws.bufferedAmount; },
        send: (d) => {
          if (typeof d === 'string') sendWs({ t: 'relay', peer: id, text: d });
          else sendWs({ t: 'relay', peer: id, bin: bytesToBase64(d) });
        },
      };
      if (p.member) { p.member.link = relayLink; return; }
      attachPeerToRoom(p, relayLink);
    };

    const startHost = (msg: Extract<SignalToClient, { t: 'host' }>): void => {
      stopPeer();
      stopHost();
      transport = 'lan-host';
      const makeSeed = () => (Math.random() * 2 ** 31) | 0;
      const pause = msg.pauseSeconds ?? PAUSE_SECONDS;
      const restored = msg.restoredBin
        ? decodeCheckpoint(base64ToBytes(msg.restoredBin), makeSeed, pause)
        : msg.restored
          ? Room.restore(msg.restored, makeSeed, pause)
          : null;
      room = restored ?? new Room(msg.code, makeSeed, pause);

      const selfLink: Link = {
        fast: true,
        backlog: 0,
        send: (d) => {
          const payload = typeof d === 'string' ? d : d.slice().buffer;
          queueMicrotask(() => deliver(payload));
        },
      };

      if (restored && room.members.some((m) => m.token === msg.token)) {
        selfMember = room.resume(selfLink, msg.token);
      } else {
        const joined = room.join(selfLink, msg.token, Math.max(1, msg.players), msg.chars, msg.profiles);
        selfMember = joined === 'full' ? null : joined;
      }

      lastPhase = room.sim?.phase ?? '';
      let next = performance.now();
      const stepHost = (): void => {
        if (!room) return;
        const now = performance.now();
        if (now - next > 250) next = now - STEP;
        while (next <= now) {
          next += STEP;
          room.tick();
          const phase = room.sim?.phase ?? '';
          if (phase !== lastPhase) {
            lastPhase = phase;
            flushCheckpoint();
          }
        }
      };
      const tickRaf = (): void => {
        if (!room) return;
        stepHost();
        hostRaf = requestAnimationFrame(tickRaf);
      };
      hostLoop = setInterval(stepHost, 4);
      if (typeof requestAnimationFrame === 'function') hostRaf = requestAnimationFrame(tickRaf);
      checkpointTimer = setInterval(() => { if (peers.size > 0) flushCheckpoint(); }, CHECKPOINT_MS);
      flushCheckpoint();
    };

    // ── Peer mode (connected to another browser's LAN host) ────────

    const stopPeer = (): void => {
      if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      if (dropTimer !== null) { clearTimeout(dropTimer); dropTimer = null; }
      peerCtrl?.close();
      peerFast?.close();
      peerPc?.close();
      peerCtrl = null;
      peerFast = null;
      peerPc = null;
      peerPendingIce = [];
      peerRemoteSet = false;
      peerRelay = false;
      peerId = 0;
      queuedToHost.length = 0;
    };

    const flushPeerQueue = (): void => {
      while (queuedToHost.length) sendToHost(queuedToHost.shift()!);
    };

    /** Client->host inputs (8-11 bytes) always use the ordered ctrl channel so 1-frame button taps can never be overtaken and dropped. */
    const sendToHost = (d: string | Uint8Array<ArrayBuffer>): void => {
      if (peerCtrl?.readyState === 'open') {
        if (typeof d === 'string') peerCtrl.send(d); else peerCtrl.send(d);
        return;
      }
      if (peerRelay) {
        if (typeof d === 'string') sendWs({ t: 'relay', text: d });
        else sendWs({ t: 'relay', bin: bytesToBase64(d) });
        return;
      }
      if (queuedToHost.length < 32) queuedToHost.push(d);
    };

    const activatePeerFallback = (): void => {
      if (closed || peerRelay || peerCtrl?.readyState === 'open') return;
      if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null; }
      peerCtrl?.close();
      peerFast?.close();
      peerPc?.close();
      peerCtrl = null;
      peerFast = null;
      peerPc = null;
      peerRelay = true;
      transport = 'relay';
      sendWs({ t: 'fallback' });
      flushPeerQueue();
    };

    const bindPeerChannel = (ch: RTCDataChannel): void => {
      ch.binaryType = 'arraybuffer';
      if (ch.label === 'fast') {
        peerFast = ch;
        ch.onmessage = (ev) => { if (peerFast === ch) deliver(ev.data as string | ArrayBuffer); };
        return;
      }
      if (ch.label !== 'ctrl') return;
      peerCtrl = ch;
      ch.onopen = () => {
        if (peerCtrl !== ch) return;
        if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null; }
        transport = 'lan-peer';
        flushPeerQueue();
      };
      ch.onmessage = (ev) => { if (peerCtrl === ch) deliver(ev.data as string | ArrayBuffer); };
      ch.onclose = () => {
        if (peerCtrl !== ch || closed || peerRelay) return;
        if (dropTimer !== null) clearTimeout(dropTimer);
        dropTimer = setTimeout(() => {
          dropTimer = null;
          if (peerCtrl === ch && !closed && !peerRelay) activatePeerFallback();
        }, DROP_GRACE_MS);
      };
    };

    const startPeer = (id: number): void => {
      stopHost();
      stopPeer();
      peerId = id;
      transport = 'lan-peer';

      if (options.forceServer || options.noRtc || typeof RTCPeerConnection === 'undefined') {
        activatePeerFallback();
        return;
      }

      const pc = new RTCPeerConnection({ iceServers: [] });
      peerPc = pc;
      fallbackTimer = setTimeout(activatePeerFallback, FALLBACK_MS);

      pc.onicecandidate = (e) => {
        if (e.candidate && peerPc === pc) sendWs({ t: 'signal', peer: id, data: { candidate: e.candidate.toJSON() } });
      };
      pc.onconnectionstatechange = () => {
        if (peerPc === pc && pc.connectionState === 'failed') activatePeerFallback();
      };
      pc.ondatachannel = (e) => { if (peerPc === pc) bindPeerChannel(e.channel); };
    };

    const handleSignal = (fromPeer: number, data: unknown): void => {
      const payload = data as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
      if (room) {
        const p = peers.get(fromPeer);
        if (!p?.pc) return;
        const pc = p.pc;
        if (payload.sdp) {
          void pc.setRemoteDescription(payload.sdp)
            .then(() => {
              p.remoteSet = true;
              for (const c of p.pendingIce.splice(0)) void pc.addIceCandidate(c).catch(() => {});
            })
            .catch(() => {});
          return;
        }
        if (!payload.candidate) return;
        if (p.remoteSet) void pc.addIceCandidate(payload.candidate).catch(() => {});
        else p.pendingIce.push(payload.candidate);
        return;
      }
      if (!peerPc || fromPeer !== peerId) return;
      const pc = peerPc;
      if (payload.sdp) {
        void pc.setRemoteDescription(payload.sdp)
          .then(() => {
            peerRemoteSet = true;
            for (const c of peerPendingIce.splice(0)) void pc.addIceCandidate(c).catch(() => {});
            return pc.createAnswer();
          })
          .then((answer) => pc.setLocalDescription(answer).then(() => answer))
          .then((answer) => { if (peerPc === pc) sendWs({ t: 'signal', peer: fromPeer, data: { sdp: answer } }); })
          .catch(() => activatePeerFallback());
        return;
      }
      if (!payload.candidate) return;
      if (peerRemoteSet) void pc.addIceCandidate(payload.candidate).catch(() => {});
      else peerPendingIce.push(payload.candidate);
    };

    const handleRelay = (msg: Extract<SignalToClient, { t: 'relay' }>): void => {
      if (room && msg.peer !== undefined) {
        const p = peers.get(msg.peer);
        if (!p) return;
        if (!p.fallback) switchPeerToRelay(msg.peer);
        if (msg.text !== undefined) { handlePeerPayload(p, msg.text); return; }
        if (msg.bin !== undefined) handlePeerPayload(p, base64ToBytes(msg.bin).buffer);
        return;
      }
      if (!peerRelay) return;
      if (msg.text !== undefined) { deliver(msg.text); return; }
      if (msg.bin !== undefined) deliver(base64ToBytes(msg.bin).buffer);
    };

    // Backgrounded host tabs get throttled to ~1 Hz by browsers: flush right away and yield to another peer/server if hidden for > hideMs
    const onHide = (): void => {
      if (!room) return;
      if (!document.hidden) { clearHideTimer(); return; }
      flushCheckpoint();
      if (peers.size === 0 || hideMs <= 0) return;
      clearHideTimer();
      hideTimer = setTimeout(() => {
        hideTimer = null;
        if (!room || !document.hidden || peers.size === 0) return;
        flushCheckpoint(true);
        stopHost();
      }, hideMs);
    };
    const onPageHide = (): void => { if (room) flushCheckpoint(); };
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onHide);
    if (typeof addEventListener === 'function') addEventListener('pagehide', onPageHide);

    const cleanup = (): void => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onHide);
      if (typeof removeEventListener === 'function') removeEventListener('pagehide', onPageHide);
      stopHost();
      stopPeer();
    };

    // ── WebSocket lifecycle ────────────────────────────────────────

    const wait = lag > 0 ? (fn: () => void) => { setTimeout(fn, lag / 2); } : (fn: () => void) => fn();

    ws.onopen = () => { if (!closed) h.open(); };
    ws.onclose = () => {
      cleanup();
      if (!closed) { closed = true; h.close(); }
    };
    ws.onmessage = (e) => {
      if (closed) return;
      if (typeof e.data !== 'string') {
        wait(() => deliver(e.data as ArrayBuffer));
        return;
      }
      let parsed: { t?: string } | null = null;
      try { parsed = JSON.parse(e.data) as { t?: string }; } catch { return; }
      if (!parsed || typeof parsed.t !== 'string' || !SIGNAL_TYPES.has(parsed.t)) {
        wait(() => deliver(e.data as string));
        return;
      }
      const msg = parsed as SignalToClient;
      switch (msg.t) {
        case 'host': startHost(msg); return;
        case 'use-peer': startPeer(msg.peer); return;
        case 'peer-join': addHostPeer(msg.peer, msg.token, msg.players, false, msg.chars, msg.profiles); return;
        case 'peer-resume': addHostPeer(msg.peer, msg.token, 1, true); return;
        case 'peer-fallback': switchPeerToRelay(msg.peer); return;
        case 'peer-leave': {
          const p = peers.get(msg.peer);
          if (p) { cleanupHostPeer(p, true); peers.delete(msg.peer); }
          return;
        }
        case 'signal': handleSignal(msg.peer, msg.data); return;
        case 'relay': handleRelay(msg); return;
        case 'yield-host': flushCheckpoint(true); stopHost(); return;
        case 'use-server': stopHost(); stopPeer(); transport = 'server'; return;
        case 'host-changed': stopHost(); stopPeer(); ws.close(); return;
      }
    };

    return {
      get transport() { return transport; },
      send: (d) => {
        if (closed) return;
        if (room && selfMember) {
          if (typeof d !== 'string') { room.input(selfMember, d); return; }
          let msg: ClientMessage;
          try { msg = JSON.parse(d) as ClientMessage; } catch { return; }
          room.message(selfMember, msg);
          if (msg.t === 'leave') {
            selfMember = null;
            flushCheckpoint();
            stopHost();
            ws.close();
            return;
          }
          if (CHECKPOINT_MSGS.has(msg.t)) flushCheckpoint();
          return;
        }
        if (peerId > 0) { sendToHost(d); return; }
        if (typeof d === 'string' && score > 0) {
          try {
            const msg = JSON.parse(d) as ClientMessage;
            if (msg.t === 'create' || msg.t === 'join' || msg.t === 'resume') {
              wait(() => sendWs(JSON.stringify({ ...msg, hostScore: score })));
              return;
            }
          } catch { /* fall through */ }
        }
        wait(() => sendWs(d));
      },
      close: () => {
        if (closed) return;
        closed = true;
        if (room) flushCheckpoint();
        cleanup();
        ws.close();
      },
    };
  };
}
