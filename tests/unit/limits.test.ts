import { expect, test } from 'vitest';
import { MOST_OWN, Owners, WrongCodes, household, limited } from '../../server/limits';

test('a household is one address, also with IPv6, and the own network has no limits', () => {
  expect(['84.1.2.3', '::ffff:84.1.2.3'].map(household)).toEqual(['84.1.2.3', '84.1.2.3']);
  expect(['2003:e1:af00:1200::5', '2003:00e1:AF00:1200:1:2:3:4', '2003:e1:af00:1201::5'].map(household)).toEqual(['2003:e1:af00:1200', '2003:e1:af00:1200', '2003:e1:af00:1201']);
  for (const a of ['127.0.0.1', '::1', '::ffff:172.18.0.1', '192.168.178.20', '10.0.0.4', 'fd00::1', 'fe80::1%eth0']) expect([a, limited(household(a))]).toEqual([a, '']);
  for (const a of ['84.1.2.3', '172.40.0.1', '100.64.0.1', '2003:e1::1']) expect(limited(household(a))).not.toBe('');
});

test('wrong codes count for ten minutes, each once, and by address', () => {
  const wrong = new WrongCodes();
  for (let i = 0; i < 29; i++) wrong.add('a', `C${i}`, i);
  for (let i = 0; i < 500; i++) wrong.add('a', 'C0', 100);
  expect(wrong.tooMany('a', 100)).toBe(false);
  wrong.add('a', 'C30', 100);
  expect([wrong.tooMany('a', 100), wrong.tooMany('b', 100)]).toEqual([true, false]);
  expect(wrong.tooMany('a', 601_000)).toBe(false);
  wrong.tidy(700_000);
  expect(wrong.size).toBe(0);
});

test('one address has a few rooms, and the one left longest ago makes room for a new one', () => {
  const all = new Map<string, { emptyFor: number; connected: boolean }>(), owners = new Owners(all);
  const open = (address: string, code: string, emptyFor = 0) => { const one = { emptyFor, connected: !emptyFor }; all.set(code, one); owners.add(address, one); };
  for (let i = 0; i < MOST_OWN; i++) { expect(owners.room('a')).toBe(true); open('a', `A${i}`, [0, 5, 9, 0, 2][i]); }
  open('b', 'B', 99);
  expect(owners.room('a')).toBe(true);
  expect([...all.keys()]).toEqual(['A0', 'A1', 'A3', 'A4', 'B']);
  for (const one of all.values()) one.connected = true;
  open('a', 'A5');
  expect([owners.room('a'), owners.room('b'), owners.room('')]).toEqual([false, true, true]);
  expect(all.size).toBe(6);
});
