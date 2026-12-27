#!/usr/bin/env node
/* rest-client.js
 *
 * Copyright (c) 2026, Christian Mayer and the CometVisu contributors.
 *
 * This program is free software; you can redistribute it and/or modify it
 * under the terms of the GNU General Public License as published by the Free
 * Software Foundation; either version 3 of the License, or (at your option)
 * any later version.
 *
 * This program is distributed in the hope that it will be useful, but WITHOUT
 * ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
 * FITNESS FOR A PARTICULAR PURPOSE. See the GNU General Public License for
 * more details.
 *
 * You should have received a copy of the GNU General Public License along
 * with this program; if not, write to the Free Software Foundation, Inc.,
 * 59 Temple Place - Suite 330, Boston, MA  02111-1307, USA
 */

'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const http = require('node:http');
const { isDeepStrictEqual } = require('node:util');

const usage = `Usage: node rest-client.js <API-base-URL> [--backend php|openhab] [--isolated] [--fixture-host HOST] [--fixture-bind ADDRESS]

Default: read-only checks. --isolated enables writes and requires an exclusive,
disposable test installation. CV_REST_AUTHORIZATION supplies an Authorization header.
--backend selects the implementation (default: php).
The fixture defaults to 127.0.0.1; for a remote server specify an address reachable
from it with --fixture-host and a local bind address with --fixture-bind.`;

function options(args) {
  if (args.includes('--help')) {
    console.log(usage);
    return null;
  }
  const result = { isolated: false, backend: 'php', host: '127.0.0.1', bind: '127.0.0.1' };
  while (args.length) {
    const arg = args.shift();
    if (arg === '--isolated') {
      result.isolated = true;
    } else if (arg === '--backend' || arg === '--fixture-host' || arg === '--fixture-bind') {
      if (!args.length || args[0].startsWith('--')) {
        throw new Error(`Missing value for ${arg}`);
      }
      const key = arg === '--backend' ? 'backend' : arg === '--fixture-host' ? 'host' : 'bind';
      result[key] = args.shift();
    } else if (!arg.startsWith('-') && !result.base) {
      result.base = new URL(arg);
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
    if (!['php', 'openhab'].includes(result.backend)) {
      throw new Error('Backend must be php or openhab');
    }
  }
  if (
    !result.base ||
    !['http:', 'https:'].includes(result.base.protocol) ||
    result.base.username ||
    result.base.password ||
    result.base.search ||
    result.base.hash
  ) {
    throw new Error('Provide an HTTP(S) API base URL without credentials, query, or fragment');
  }
  result.base.pathname = result.base.pathname.replace(/\/+$/, '') + '/';
  return result;
}

class Client {
  constructor(base) {
    this.base = base;
  }

  async request(method, path, query = {}, body, contentType) {
    const url = new URL(path.replace(/^\//, ''), this.base);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }
    const headers = {};
    if (process.env.CV_REST_AUTHORIZATION) {
      headers.Authorization = process.env.CV_REST_AUTHORIZATION;
    }
    if (contentType) {
      headers['Content-Type'] = contentType;
    }
    const operation = `${method} ${path}${url.search}`;
    try {
      const response = await fetch(url, {
        method,
        headers,
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(15000)
      });
      return { operation, status: response.status, headers: response.headers, body: await response.text() };
    } catch (error) {
      throw new Error(`${operation}: ${error.cause?.message || error.message}`);
    }
  }
}

function status(response, expected) {
  if (response.status !== expected) {
    let detail = response.status >= 500 ? '; inspect the server log for the error' : '';
    if (/^(GET|POST|PUT|DELETE) \/fs(?:[/?]|$)/.test(response.operation)) {
      try {
        const message = JSON.parse(response.body).message;
        if (typeof message === 'string') {
          detail = `; server message: ${JSON.stringify(message.slice(0, 300))}`;
        }
      } catch {
        // Filesystem errors can have an empty or non-JSON body.
      }
    }
    throw new Error(`${response.operation}: expected HTTP ${expected}, got ${response.status}${detail}`);
  }
}

function json(response) {
  try {
    return JSON.parse(response.body);
  } catch {
    throw new Error(`${response.operation}: response is not valid JSON`);
  }
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function entries(value, addressEntries = false) {
  assert.ok(Array.isArray(value), 'expected an array');
  for (const entry of value) {
    assert.ok(object(entry), 'expected an entry object');
    if (entry.value !== undefined) {
      assert.equal(typeof entry.value, 'string');
    }
    if (entry.label !== undefined) {
      assert.equal(typeof entry.label, 'string');
    }
    if (entry.hints !== undefined) {
      if (addressEntries) {
        assert.ok(object(entry.hints) && Object.values(entry.hints).every(v => typeof v === 'string'),
          'address hints must be an object with string values');
      } else {
        assert.ok(Array.isArray(entry.hints), 'hints must be an array');
        for (const hint of entry.hints) {
          assert.ok(object(hint) && Object.values(hint).every(v => typeof v === 'string'), 'invalid hint');
        }
      }
    }
  }
}

function listing(value) {
  assert.ok(Array.isArray(value), 'expected a directory listing');
  for (const [index, entry] of value.entries()) {
    assert.ok(object(entry), 'expected a filesystem entry');
    if (entry.name !== undefined) {
      assert.equal(typeof entry.name, 'string');
    }
    if (entry.type !== undefined) {
      assert.ok(
        ['dir', 'file', 'DIR', 'FILE'].includes(entry.type),
        `entry ${index} (${JSON.stringify(entry.name)}): expected type dir/file, got ${JSON.stringify(entry.type)}`
      );
    }
    for (const key of ['hasChildren', 'readable', 'writeable', 'mounted', 'trash', 'inTrash']) {
      if (entry[key] !== undefined) {
        assert.equal(typeof entry[key], 'boolean');
      }
    }
    if (entry.parentFolder !== undefined) {
      assert.equal(typeof entry.parentFolder, 'string');
    }
    if (entry.structure !== undefined) {
      assert.ok(['pure', 'tile'].includes(entry.structure), `entry ${index}: unknown structure`);
    }
    if (entry.hash !== undefined) {
      assert.equal(typeof entry.hash, 'number');
    }
    if (entry.children !== undefined) {
      listing(entry.children);
    }
  }
}

async function fixture(bind) {
  const queries = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const url = new URL(req.url, 'http://fixture');
    res.setHeader('Content-Type', 'application/json');
    if (url.pathname === '/query') {
      const query = (url.searchParams.get('q') || '').toUpperCase();
      queries.push(query);
      let values = [];
      if (query === 'SHOW DATABASES') {
        values = [['cvtest']];
      } else if (query === 'SHOW MEASUREMENTS') {
        values = [['measurement']];
      } else if (query.startsWith('SHOW FIELD KEYS')) {
        values = [['temperature', 'float']];
      } else if (query.startsWith('SHOW SERIES')) {
        values = [['measurement,room=kitchen']];
      }
      res.end(JSON.stringify({ results: [{ series: [{ values }] }] }));
    } else {
      res.end(JSON.stringify({ method: req.method, body: Buffer.concat(chunks).toString() }));
    }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, bind, resolve);
  });
  return { server, queries };
}

async function run(opts) {
  const client = new Client(opts.base);
  let failures = 0;
  let skipped = 0;
  const id = `cv-rest-test-${randomUUID()}`;
  const section = id.replaceAll('-', '_');
  const hidden = `/config/hidden/${section}`;
  const request = (...args) => client.request(...args);
  const fs = (method, path, extra = {}, body, type) => request(method, '/fs', { path, ...extra }, body, type);
  const check = async (name, fn) => {
    try {
      await fn();
      console.log(`PASS ${name}`);
      return true;
    } catch (error) {
      failures++;
      console.error(`FAIL ${name}: ${error.message}`);
      return false;
    }
  };
  const skip = (name, reason) => {
    skipped++;
    console.log(`SKIP ${name}: ${reason}`);
  };
  const getJson = async (path, query) => {
    const response = await request('GET', path, query);
    status(response, 200);
    return json(response);
  };
  const waitForConfig = async (path, expected, matches, describeMismatch) => {
    const start = Date.now();
    let attempts = 0;
    let response;
    let value;
    while (Date.now() - start < 5000) {
      attempts++;
      response = await request('GET', path);
      if (response.status !== 200 && response.status !== 404) {
        status(response, 200);
      }
      value = response.status === 200 ? json(response) : undefined;
      if (matches(response.status, value)) {
        const delay = Date.now() - start;
        if (attempts > 1) {
          console.warn(`WARN ${response.operation}: change became visible after ${delay} ms (possible server cache)`);
        }
        return;
      }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const detail = response.status === 200 && describeMismatch ? `; ${describeMismatch(value)}` : '';
    throw new Error(
      `${response.operation}: ${expected} not visible after 5 seconds (last HTTP ${response.status}${detail})`
    );
  };
  const configEquals = (path, expected, label, describeMismatch) =>
    waitForConfig(path, label, (code, value) => code === 200 && isDeepStrictEqual(value, expected), describeMismatch);
  const describeTestValue = expected => value => {
    let actual;
    if (value === null) {
      actual = 'null';
    } else if (typeof value === 'string') {
      actual = value.length === 0 ? 'an empty string' : `a string of length ${value.length}`;
    } else {
      actual = Array.isArray(value) ? 'an array' : typeof value;
    }
    return `expected ${JSON.stringify(expected)}, got ${actual}`;
  };

  await check('GET /fs/check', async () => {
    const data = await getJson('/fs/check');
    assert.ok(Array.isArray(data));
    for (const item of data) {
      assert.ok(object(item));
      if (item.entity !== undefined) {
        assert.equal(typeof item.entity, 'string');
      }
      if (item.state !== undefined) {
        assert.equal(typeof item.state, 'number');
      }
    }
  });
  await check('GET /fs root listing', async () => listing(await getJson('/fs', { path: '.' })));
  await check('GET /fs nonexistent', async () => status(await fs('GET', id), 404));
  await check('GET /data/designs', async () => {
    const data = await getJson('/data/designs');
    assert.ok(Array.isArray(data) && data.every(v => typeof v === 'string'));
  });
  await check('GET /data/addresses', async () => {
    const groups = await getJson('/data/addresses');
    assert.ok(object(groups), 'expected an object containing address groups');
    for (const [name, group] of Object.entries(groups)) {
      assert.ok(Array.isArray(group), `address group ${JSON.stringify(name)} must be an array`);
      entries(group, true);
    }
  });
  await check('GET /data/rrds', async () => entries(await getJson('/data/rrds')));
  await check('GET /config/hidden missing option', async () => {
    status(await request('GET', `${hidden}/missing`), 404);
  });
  await check('GET /proxy missing configuration', async () => {
    status(await request('GET', '/proxy', { 'config-section': section }), 404);
  });

  if (!opts.isolated) {
    skip('filesystem writes, hidden configuration writes, proxy forwarding and Influx', 'requires --isolated');
    console.log(`Result: ${failures} failed, ${skipped} skipped (incomplete)`);
    return 1;
  }

  let server;
  let original;
  let restore = false;
  let rootOwned = false;
  const filenames = ['original', 'upload', 'copied', 'moved', 'hash'].map(name => `${id}-${name}.txt`);
  const root = id;
  const file = name => `${root}/${name}`;
  const configWrite = value => request('PUT', '/config/hidden', {}, JSON.stringify(value), 'application/json');
  try {
    await check('snapshot hidden configuration', async () => {
      const snapshot = await getJson('/config/hidden/*/*');
      assert.ok(
        (object(snapshot) && Object.values(snapshot).every(object)) ||
          (Array.isArray(snapshot) && snapshot.length === 0),
        'invalid hidden configuration: expected an object of sections'
      );
      assert.ok(
        !Object.hasOwn(snapshot, section) && !Object.hasOwn(snapshot, `${section}_influx`),
        'test section already exists'
      );
      original = snapshot;
    });
    if (original) {
      const mock = await fixture(opts.bind);
      server = mock.server;
      const host = opts.host.includes(':') ? `[${opts.host}]` : opts.host;
      const fixtureBase = `http://${host}:${server.address().port}`;
      const config = {
        ...original,
        [section]: { initial: 'first', uri: `${fixtureBase}/proxy`, user: 'test', pass: 'test' },
        [`${section}_influx`]: { uri: `${fixtureBase}/query`, user: 'test', pass: 'test' }
      };
      const configured = await check('PUT /config/hidden', async () => {
        restore = true;
        status(await configWrite(config), 200);
        await configEquals(`${hidden}/*`, config[section], 'saved test section');
      });
      if (configured) {
        await check('GET /config/hidden section and option', async () => {
          assert.ok((await getJson(`${hidden}/initial`)) === 'first', 'unexpected test option');
        });
        const created = await check('POST /config/hidden/{section}/{key}', async () => {
          status(await request('POST', `${hidden}/created`, {}, 'created', 'text/plain'), 200);
          await configEquals(`${hidden}/created`, 'created', 'created test option', describeTestValue('created'));
        });
        await check('PUT /config/hidden/{section}/{key}', async () => {
          status(await request('PUT', `${hidden}/initial`, {}, 'updated', 'text/plain'), 200);
          await configEquals(`${hidden}/initial`, 'updated', 'updated test option', describeTestValue('updated'));
        });
        if (created) {
          await check('DELETE /config/hidden/{section}/{key}', async () => {
            status(await request('DELETE', `${hidden}/created`), 200);
            await waitForConfig(`${hidden}/created`, 'deleted test option', code => code === 404);
          });
        } else {
          skip('DELETE /config/hidden/{section}/{key}', 'test option could not be created');
        }
        const fixtureConfigured = await check('verify fixture configuration', async () => {
          const proxyConfig = await getJson(`${hidden}/*`);
          const influxConfig = await getJson(`/config/hidden/${section}_influx/*`);
          assert.ok(
            object(proxyConfig) && ['uri', 'user', 'pass'].every(key => proxyConfig[key] === config[section][key]),
            'proxy fixture configuration differs'
          );
          assert.ok(
            isDeepStrictEqual(influxConfig, config[`${section}_influx`]),
            'Influx fixture configuration differs'
          );
        });
        if (fixtureConfigured) {
          for (const [path, query, expectedQuery] of [
            ['/data/influxdbs', { auth: `${section}_influx` }, 'SHOW DATABASES'],
            [
              '/data/influxdbfields',
              { auth: `${section}_influx`, measurement: 'cvtest/measurement' },
              'SHOW FIELD KEYS FROM MEASUREMENT'
            ],
            [
              '/data/influxdbtags',
              { auth: `${section}_influx`, measurement: 'cvtest/measurement' },
              'SHOW SERIES FROM MEASUREMENT'
            ]
          ]) {
            await check(`GET ${path}`, async () => {
              const result = await getJson(path, query);
              if (opts.backend === 'openhab') {
                assert.deepEqual(result, [], 'openHAB must return an empty array for unsupported Influx providers');
                assert.equal(mock.queries.length, 0, 'openHAB unexpectedly queried the Influx fixture');
                return;
              }
              if (path.endsWith('/influxdbtags')) {
                assert.ok(
                  isDeepStrictEqual(result, { room: ['kitchen'] }),
                  'expected tag map {"room":["kitchen"]} from fixture'
                );
              } else {
                entries(result);
                const expectedValue = path.endsWith('/influxdbs') ? 'cvtest/measurement' : 'temperature';
                assert.ok(
                  result.some(entry => entry.value === expectedValue),
                  `fixture value ${expectedValue} missing`
                );
              }
              assert.ok(mock.queries.includes(expectedQuery), 'fixture was not queried');
            });
          }
          for (const method of ['GET', 'POST', 'PUT', 'DELETE']) {
            await check(`${method} /proxy`, async () => {
              const payload = method === 'POST' || method === 'PUT' ? 'fixture payload' : undefined;
              const response = await request(
                method,
                '/proxy',
                { 'config-section': section },
                payload,
                payload ? 'text/plain' : undefined
              );
              status(response, 200);
              assert.deepEqual(json(response), { method, body: payload || '' });
            });
          }
        } else {
          skip('proxy forwarding and Influx', 'fixture configuration changed');
        }
      } else {
        skip('hidden option operations, proxy forwarding and Influx', 'test configuration was not installed');
      }
    } else {
      skip('hidden configuration, proxy forwarding and Influx', 'cannot snapshot configuration');
    }

    let safe = true;
    await check('filesystem preflight', async () => {
      try {
        const trash = await fs('GET', '.trash');
        if (trash.status === 404) {
          throw new Error(
            `${trash.operation}: HTTP 404; create the .trash directory in the isolated configuration folder ` +
              'before running filesystem tests (it will not be created automatically to preserve the original state)'
          );
        }
        status(trash, 200);
        for (const name of [root, ...filenames]) {
          status(await fs('GET', name === root ? root : `.trash/${name}`), 404);
        }
        status(await fs('GET', `.trash/${root}`), 404);
      } catch (error) {
        safe = false;
        throw error;
      }
    });
    if (safe) {
      await check('POST /fs directory', async () => {
        rootOwned = true;
        status(await fs('POST', root, { type: 'dir' }, new FormData()), 200);
        listing(await getJson('/fs', { path: root }));
      });
      await check('POST /fs text file', async () => {
        status(await fs('POST', file(filenames[0]), { type: 'file' }, 'first', 'text/plain'), 200);
        const response = await fs('GET', file(filenames[0]));
        status(response, 200);
        assert.equal(response.body, 'first');
      });
      await check('POST /fs multipart and conflict', async () => {
        const form = (content = 'upload', force = false) => {
          const data = new FormData();
          data.append('file', new Blob([content], { type: 'text/plain' }), filenames[1]);
          if (force) {
            data.append('force', 'true');
          }
          return data;
        };
        status(await fs('POST', root, { type: 'file' }, form()), 200);
        status(await fs('POST', root, { type: 'file' }, form()), 406);
        const response = await fs('GET', file(filenames[1]));
        status(response, 200);
        assert.equal(response.body, 'upload');
        status(await fs('POST', root, { type: 'file' }, form('replaced', true)), 200);
        const replaced = await fs('GET', file(filenames[1]));
        status(replaced, 200);
        assert.equal(replaced.body, 'replaced');
      });
      await check('POST /fs missing upload', async () => {
        status(await fs('POST', root, { type: 'file' }, new FormData()), 400);
      });
      await check('POST /fs content hash', async () => {
        status(await fs('POST', file(filenames[4]), { type: 'file', hash: '907060870' }, 'hello', 'text/plain'), 200);
        status(await fs('PUT', file(filenames[4]), { hash: '1' }, 'changed', 'text/plain'), 405);
        const response = await fs('GET', file(filenames[4]));
        status(response, 200);
        assert.equal(response.body, 'hello');
      });
      await check('PUT /fs', async () => {
        status(await fs('PUT', file(filenames[0]), { hash: 'ignore' }, 'updated', 'text/plain'), 200);
        const response = await fs('GET', file(filenames[0]), { download: 'true' });
        status(response, 200);
        assert.equal(response.body, 'updated');
        assert.match(response.headers.get('content-disposition') || '', /attachment/i);
      });
      await check('PUT /fs/copy', async () => {
        status(await request('PUT', '/fs/copy', { src: file(filenames[0]), target: file(filenames[2]) }), 200);
        const response = await fs('GET', file(filenames[2]));
        status(response, 200);
        assert.equal(response.body, 'updated');
      });
      await check('PUT /fs/move', async () => {
        status(await request('PUT', '/fs/move', { src: file(filenames[2]), target: file(filenames[3]) }), 200);
        status(await fs('GET', file(filenames[2])), 404);
        status(await fs('GET', file(filenames[3])), 200);
      });
      await check('filesystem missing sources and conflicting targets', async () => {
        status(await fs('PUT', file(filenames[2]), { hash: 'ignore' }, 'x', 'text/plain'), 404);
        status(await request('PUT', '/fs/copy', { src: file(filenames[2]), target: file(filenames[0]) }), 404);
        status(await request('PUT', '/fs/move', { src: file(filenames[2]), target: file(filenames[0]) }), 404);
        status(await request('PUT', '/fs/copy', { src: file(filenames[0]), target: file(filenames[1]) }), 406);
        status(await request('PUT', '/fs/move', { src: file(filenames[0]), target: file(filenames[1]) }), 406);
      });
      await check('GET /fs recursive', async () => {
        const content = await getJson('/fs', { path: root, recursive: 'true' });
        listing(content);
        for (const name of [filenames[0], filenames[1], filenames[3], filenames[4]]) {
          assert.ok(
            content.some(entry => entry.name === name),
            `listing is missing ${name}`
          );
        }
      });
      await check('DELETE /fs', async () => {
        status(await fs('DELETE', file(filenames[0]), { force: 'true' }), 200);
        status(await fs('GET', file(filenames[0])), 404);
      });
    } else {
      skip('filesystem writes', 'preflight failed');
    }
  } finally {
    if (rootOwned) {
      for (const path of [...filenames.map(file), root, ...filenames.map(name => `.trash/${name}`), `.trash/${root}`]) {
        await check(`cleanup ${path}`, async () => {
          const before = await fs('GET', path);
          if (before.status === 404) {
            return;
          }
          status(before, 200);
          status(await fs('DELETE', path, { force: 'true' }), 200);
          status(await fs('GET', path), 404);
        });
      }
    }
    if (restore) {
      await check('restore hidden configuration', async () => {
        status(await configWrite(original), 200);
        await configEquals('/config/hidden/*/*', original, 'restored hidden configuration');
      });
    }
    if (server) {
      await new Promise((resolve, reject) => server.close(error => (error ? reject(error) : resolve())));
    }
  }
  console.log(`Result: ${failures} failed, ${skipped} skipped${skipped ? ' (incomplete)' : ''}`);
  return failures || skipped ? 1 : 0;
}

if (require.main === module) {
  (async () => {
    const opts = options(process.argv.slice(2));
    if (opts) {
      process.exitCode = await run(opts);
    }
  })().catch(error => {
    console.error(`ERROR: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { options, run };
