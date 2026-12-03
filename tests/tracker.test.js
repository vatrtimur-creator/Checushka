import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAccount, emptyTrackerState, normalizeTrackerState, sessionDuration, trackerApiUrl } from '../assets/tracker.js';

test('tracker defaults to an explicit unavailable state', () => {
  const state = emptyTrackerState();
  assert.equal(state.connected, false);
  assert.equal(state.players.length, 0);
  assert.equal(state.reason, 'not-configured');
});

test('tracker accepts verified server/session fields and drops invalid records', () => {
  const state = normalizeTrackerState({connected:true, source:'rust-plus', players:[
    {steamid:'76561198000000000', nickname:'A', status:'online', server:'Server One', session_started_at:'2026-12-03T14:00:00Z', rust_plus_available:true},
    {steamid:'bad', nickname:'spoof', status:'online', server:'Fake'}
  ], events:[
    {id:'1', steamid:'76561198000000000', type:'joined', server:'Server One', at:'2026-12-03T14:00:00Z'},
    {id:'2', steamid:'bad', type:'joined', at:'2026-12-03T14:00:00Z'}
  ]});
  assert.equal(state.connected, true);
  assert.equal(state.players.length, 1);
  assert.equal(state.players[0].server, 'Server One');
  assert.equal(state.events.length, 1);
});

test('session duration is derived from session_started_at, not Steam hours', () => {
  const now = Date.parse('2026-12-03T16:05:00Z');
  assert.equal(sessionDuration('2026-12-03T14:20:00Z', now), '1ч 45м');
  assert.equal(sessionDuration(null, now), '');
  assert.equal(sessionDuration('not-a-date', now), '');
});

test('personal account starts unauthenticated and contains no secret material', () => {
  const account = emptyAccount();
  assert.deepEqual(account, {authenticated:false, steamid:'', nickname:'', avatar_url:''});
  assert.equal(Object.keys(account).some(key => /token|secret|password/i.test(key)), false);
});

test('tracker uses the deployed bridge by default instead of fabricating local data', () => {
  assert.equal(trackerApiUrl(), 'https://rustplus-bridge.vatrtimur.workers.dev');
});
