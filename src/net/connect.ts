/** The real connection of a page, see docs/netcode.md of couchgames-gg/couchgames */
import { open, type Net, type SessionEvents } from 'couchgames-sdk/net';
import type { Connect } from './client';
import { Load, rules } from './rules';

export interface Line {
  url: string;
  build: string;
  /** Pages in the same network may compute the game, this one too */
  direct: boolean;
  /** Only over the server, and so many ms longer there and back. For trying it out. */
  lag: number;
  /** How well this device could compute for others. Tests say it. */
  score?: number;
}

export function connection({ url, build, direct, lag, score }: Line): Connect {
  const place = { seed: () => (Math.random() * 2 ** 31) | 0, now: () => performance.now(), load: new Load(), near: true };
  return (into, hello, events) => {
    // In a visit nobody could go on with the state of another page, see OnlineGame
    const options = { url, build, into, hello, score, direct, ...('name' in into || lag ? {} : { rules: rules(place) }) };
    return lag ? farther(lag / 2, events, (e) => open(options, e)) : open(options, events);
  };
}

/** Everything a little later, in order */
function farther(ms: number, events: SessionEvents, connect: (events: SessionEvents) => Net): Net {
  const net = connect({ ...events, message: (...all) => { setTimeout(() => events.message(...all), ms); } }), { send } = net;
  net.send = (...all) => { setTimeout(() => send(...all), ms); };
  return net;
}
