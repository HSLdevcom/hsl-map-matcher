import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Offline smoke tests: no OSM download and no OSRM graphs. src/server.js is not imported because
// it starts the HTTP server and downloads map data on startup.

// Run in an empty temp dir so that getDataDir() never touches a real data/ folder.
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'map-matcher-test-'));
process.chdir(workDir);

const { default: OSRM } = await import('@project-osrm/osrm');
const constants = await import('../src/constants.js');
const { getDataDir, getAvailableDatasets, getOSMUpdateTimestamp } = await import('../src/util.js');
const { clearProfiles, getProfiles, initNetworks, matchGeometry } =
  await import('../src/matcher.js');

test('constants have defaults', () => {
  assert.equal(constants.DATA_UPDATE_SCHEDULE, process.env.DATA_UPDATE_SCHEDULE || '0 0 12 * * *');
  assert.match(constants.OSM_DATA_URL, /^https?:\/\//);
  assert.ok(Number(constants.PORT) > 0);
});

test('OSRM native binding loads', () => {
  assert.equal(typeof OSRM, 'function');
  // A missing dataset must throw from the native code, which proves the binding is usable.
  assert.throws(() => new OSRM(path.join(workDir, 'missing', 'map-data.osrm')));
});

test('getAvailableDatasets creates data dir and finds only folders with OSRM files', () => {
  const dataDir = getDataDir();
  assert.equal(dataDir, path.join(process.cwd(), 'data'));
  assert.deepEqual(getAvailableDatasets(), []);
  assert.ok(fs.existsSync(dataDir));

  fs.mkdirSync(path.join(dataDir, 'bus'));
  fs.writeFileSync(path.join(dataDir, 'bus', 'map-data.osrm.hsgr'), '');
  fs.mkdirSync(path.join(dataDir, 'empty'));
  fs.mkdirSync(path.join(dataDir, 'other'));
  fs.writeFileSync(path.join(dataDir, 'other', 'readme.txt'), '');
  fs.writeFileSync(path.join(dataDir, 'map-data.osm.pbf'), '');

  assert.deepEqual(getAvailableDatasets(), ['bus']);
  assert.ok(getOSMUpdateTimestamp() instanceof Date);
});

test('matcher has no profiles without data and rejects unknown profiles', async () => {
  clearProfiles();
  assert.deepEqual(getProfiles(), []);
  await assert.rejects(
    matchGeometry('bus', {
      coordinates: [
        [24.93, 60.15],
        [24.94, 60.16],
      ],
    }),
    /Invalid profile: bus/,
  );
});

test('initNetworks fails on invalid OSRM files', () => {
  // data/bus has an empty placeholder file from the previous test, so OSRM refuses to load it.
  assert.throws(() => initNetworks());
  clearProfiles();
});

test.after(() => {
  process.chdir(os.tmpdir());
  fs.rmSync(workDir, { recursive: true, force: true });
});
