import axios from 'axios';
import express from 'express';
import {v4 as uuidv4} from 'uuid';
import ChromeLauncher from 'chrome-launcher';
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const require = createRequire(import.meta.url);
const AndroidFCM = require('@liamcottle/push-receiver/src/android/fcm');
const PushReceiverClient = require('@liamcottle/push-receiver/src/client');

const steamid = process.argv[2] || process.env.STEAMID64 || '';
const connectorUrl = (process.env.CONNECTOR_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
const secret = process.env.CONNECTOR_SHARED_SECRET || (await readFile('.connector-secret.txt', 'utf8')).trim();
const configFile = join(process.cwd(), `.${steamid}.config.json`);

if (!/^\d{17}$/.test(steamid)) throw new Error('Usage: node pair-local.mjs <SteamID64>');

async function getExpoPushToken(fcmToken) {
  const response = await axios.post('https://exp.host/--/api/v2/push/getExpoPushToken', {
    type: 'fcm', deviceId: uuidv4(), development: false,
    appId: 'com.facepunch.rust.companion', deviceToken: fcmToken,
    projectId: '49451aca-a822-41e6-ad59-955718d0ff9c'
  });
  return response.data.data.expoPushToken;
}

async function linkSteamWithRustPlus() {
  return new Promise((resolve, reject) => {
    const app = express();
    let server;
    app.get('/', (_request, response) => response.sendFile(join(process.cwd(), 'node_modules/@liamcottle/rustplus.js/cli/pair.html')));
    app.get('/callback', async (request, response) => {
      await ChromeLauncher.killAll();
      const token = String(request.query.token || '');
      if (!token) { response.status(400).send('Token missing'); reject(new Error('Rust+ auth token missing')); }
      else { response.send('Rust+ linked. You can close this window.'); resolve(token); }
      server?.close();
    });
    server = app.listen(3000, async () => {
      await ChromeLauncher.launch({startingUrl:'http://localhost:3000', chromeFlags:['--disable-web-security','--disable-popup-blocking','--disable-site-isolation-trials','--user-data-dir=/tmp/rustutil-rustplus-pair'], handleSIGINT:false});
    });
  });
}

async function register() {
  const apiKey = 'AIzaSyB5y2y-Tzqb4-I4Qnlsh_9naYv_TD8pCvY';
  const fcm = await AndroidFCM.register(apiKey, 'rust-companion-app', '976529667804', '1:976529667804:android:d6f1ddeb4403b338fea619', 'com.facepunch.rust.companion', 'E28D05345FB78A7A1A63D70F4A302DBF426CA5AD');
  const expo = await getExpoPushToken(fcm.fcm.token);
  const auth = await linkSteamWithRustPlus();
  await axios.post('https://companion-rust.facepunch.com:443/api/push/register', {AuthToken:auth, DeviceId:'rustutil-local', PushKind:3, PushToken:expo});
  await writeFile(configFile, JSON.stringify({fcm_credentials:fcm, expo_push_token:expo, rustplus_auth_token:auth}, null, 2), {mode:0o600});
  return {fcm_credentials:fcm};
}

function parseData(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}
function findServer(value, seen = new Set()) {
  value = parseData(value);
  if (!value || typeof value !== 'object' || seen.has(value)) return null;
  seen.add(value);
  if ((value.type === 'server' || value.playerToken || value.player_token) && (value.ip || value.host) && value.port) return value;
  for (const child of Object.values(value)) { const found = findServer(child, seen); if (found) return found; }
  return null;
}

let config;
try { config = JSON.parse(await readFile(configFile, 'utf8')); }
catch { config = await register(); }

const client = new PushReceiverClient(config.fcm_credentials.gcm.androidId, config.fcm_credentials.gcm.securityToken, []);
console.log('Rust+ pairing listener is ready. In Rust use Esc → Rust+ → Pair with Server.');
client.on('ON_DATA_RECEIVED', async raw => {
  const server = findServer(raw);
  if (!server || String(server.playerId || '') !== steamid) return;
  const response = await axios.post(`${connectorUrl}/v1/accounts/${steamid}/pairing/complete`, {
    ip: server.ip || server.host,
    port: Number(server.port),
    name: server.name || '',
    playerId: steamid,
    playerToken: server.playerToken || server.player_token
  }, {headers:{Authorization:`Bearer ${secret}`, 'Content-Type':'application/json'}});
  console.log(`Rust+ server received: ${server.name || server.ip} (${response.status})`);
});
await client.connect();

process.on('SIGINT', () => { client.destroy(); process.exit(0); });
