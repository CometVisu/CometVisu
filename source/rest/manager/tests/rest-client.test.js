/* rest-client.test.js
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
const http = require('node:http');
const { test } = require('node:test');
const { options, run } = require('./rest-client');

async function mock(
  failUpdate = false,
  failConfig = false,
  { missingTrash = false, staleReads = 0, rootType = 'file', wrongOptionValues = false, noInflux = false,
    queryInflux = false,
    addresses = { Switch: [{ value: 'light', label: 'Light', hints: { transform: 'OH:switch' } }] } } = {}
) {
  const config = { existing: { key: 'unchanged' } };
  let hidden = structuredClone(config);
  const files = new Map([['existing.txt', 'untouched']]);
  if (!missingTrash) {
    files.set('.trash', null);
  }
  const methods = [];
  const requests = [];
  let stale = 0;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(chunk);
    }
    const body = Buffer.concat(chunks).toString();
    methods.push(req.method);
    requests.push(`${req.method} ${url.pathname}`);
    const send = (code, value) => {
      res.statusCode = code;
      if (value !== undefined) {
        res.end(typeof value === 'string' ? value : JSON.stringify(value));
      } else {
        res.end();
      }
    };
    const path = url.pathname;
    if (path === '/fs/check') {
      return send(200, [{ entity: '.', state: 7 }]);
    }
    if (path === '/data/addresses') {
      return send(200, addresses);
    }
    if (path.startsWith('/data/influx')) {
      if (noInflux && !queryInflux) {
        return send(200, []);
      }
      const section = hidden[url.searchParams.get('auth')];
      const query = path.endsWith('influxdbs')
        ? 'SHOW DATABASES'
        : path.endsWith('influxdbfields')
          ? 'SHOW FIELD KEYS FROM measurement'
          : 'SHOW SERIES FROM measurement';
      await fetch(`${section.uri}?q=${encodeURIComponent(query)}`);
      if (noInflux) {
        return send(200, []);
      }
      if (path.endsWith('influxdbtags')) {
        return send(200, { room: ['kitchen'] });
      }
      const value = path.endsWith('influxdbs') ? 'cvtest/measurement' : 'temperature';
      return send(200, [{ value, label: value }]);
    }
    if (path.startsWith('/data/')) {
      return send(200, []);
    }
    if (path === '/config/hidden') {
      if (failConfig && !Object.hasOwn(JSON.parse(body), 'existing')) {
        return send(500);
      }
      hidden = JSON.parse(body);
      if (Object.keys(hidden).length > 1) {
        stale = staleReads;
      }
      if (failConfig && Object.keys(hidden).length > 1) {
        hidden = structuredClone(config);
        return send(500);
      }
      return send(200);
    }
    if (path.startsWith('/config/hidden/')) {
      const [, , , section, key] = path.split('/');
      if (section === '*' && key === '*') {
        return send(200, hidden);
      }
      if (!hidden[section]) {
        return send(404);
      }
      if (req.method === 'GET') {
        if (key === '*') {
          if (hidden[section].uri && stale > 0) {
            stale--;
            return send(404);
          }
          return send(200, hidden[section]);
        }
        return Object.hasOwn(hidden[section], key) ? send(200, JSON.stringify(hidden[section][key])) : send(404);
      }
      if (req.method === 'DELETE') {
        delete hidden[section][key];
        return send(200);
      }
      hidden[section][key] = wrongOptionValues ? (req.method === 'POST' ? null : 'private-value') : body;
      return send(200);
    }
    if (path === '/proxy') {
      const section = hidden[url.searchParams.get('config-section')];
      if (!section) {
        return send(404);
      }
      const response = await fetch(section.uri, { method: req.method, body: body || undefined });
      return send(response.status, await response.text());
    }
    if (path === '/fs/move' || path === '/fs/copy') {
      const src = url.searchParams.get('src');
      const target = url.searchParams.get('target');
      if (!files.has(src)) {
        return send(404);
      }
      if (files.has(target)) {
        return send(406);
      }
      files.set(target, files.get(src));
      if (path.endsWith('move')) {
        files.delete(src);
      }
      return send(200);
    }
    if (path !== '/fs') {
      return send(404);
    }
    const name = url.searchParams.get('path');
    if (req.method === 'GET') {
      if (name === '.') {
        return send(200, [{ name: 'existing.txt', type: rootType }]);
      }
      if (!files.has(name)) {
        return send(404);
      }
      if (files.get(name) === null) {
        const prefix = `${name}/`;
        const children = [...files.keys()]
          .filter(path => path.startsWith(prefix) && !path.slice(prefix.length).includes('/'))
          .map(path => ({ name: path.slice(prefix.length), type: 'FILE' }));
        return send(200, children);
      }
      if (url.searchParams.get('download')) {
        res.setHeader('Content-Disposition', 'attachment');
      }
      return send(200, files.get(name));
    }
    if (req.method === 'POST') {
      if (url.searchParams.get('type') === 'dir') {
        files.set(name, null);
      } else if (req.headers['content-type'].startsWith('multipart/form-data')) {
        const match = /filename="([^"]+)"/.exec(body);
        if (!match) {
          return send(400);
        }
        const target = `${name}/${match[1]}`;
        const force = body.includes('name="force"');
        if (files.has(target) && !force) {
          return send(406);
        }
        files.set(target, force ? 'replaced' : 'upload');
      } else {
        files.set(name, body);
      }
      return send(200);
    }
    if (req.method === 'PUT') {
      if (!files.has(name)) {
        return send(404);
      }
      if (url.searchParams.get('hash') === '1') {
        return send(405);
      }
      if (failUpdate) {
        return send(500);
      }
      files.set(name, body);
      return send(200);
    }
    if (req.method === 'DELETE') {
      if (!files.has(name)) {
        return send(404);
      }
      if (!name.startsWith('.trash/')) {
        files.set(`.trash/${name.split('/').pop()}`, files.get(name));
      }
      files.delete(name);
      return send(200);
    }
    return send(405);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    methods,
    requests,
    files,
    config,
    get hidden() {
      return hidden;
    },
    close: () => new Promise(resolve => server.close(resolve))
  };
}

test('default mode sends only GET requests and reports incomplete coverage', async () => {
  const server = await mock();
  try {
    assert.equal(await run(options([server.url])), 1);
    assert.ok(server.methods.every(method => method === 'GET'));
    assert.deepEqual(server.hidden, server.config);
    assert.deepEqual(
      [...server.files],
      [
        ['existing.txt', 'untouched'],
        ['.trash', null]
      ]
    );
  } finally {
    await server.close();
  }
});

for (const fail of [false, true]) {
  test(`isolated run restores config and removes test files${fail ? ' after failure' : ''}`, async () => {
    const server = await mock(fail);
    try {
      assert.equal(await run(options([server.url, '--isolated'])), fail ? 1 : 0);
      assert.deepEqual(server.hidden, server.config);
      assert.deepEqual(
        [...server.files],
        [
          ['existing.txt', 'untouched'],
          ['.trash', null]
        ]
      );
    } finally {
      await server.close();
    }
  });
}

test('rejects credentials in URL', () => {
  assert.throws(() => options(['http://user:secret@localhost/']), /without credentials/);
});

test('requires a valid backend selection', () => {
  assert.throws(() => options(['http://localhost/', '--backend']), /Missing value for --backend/);
  assert.throws(() => options(['http://localhost/', '--backend', 'unknown']), /Backend must be php or openhab/);
});

test('checks openHAB returns empty Influx responses without querying the fixture', async () => {
  const server = await mock(false, false, { noInflux: true });
  try {
    assert.equal(await run(options([server.url, '--isolated', '--backend', 'openhab'])), 0);
    assert.deepEqual(server.hidden, server.config);
    assert.equal(server.files.size, 2);
  } finally {
    await server.close();
  }
});

test('does not accept empty Influx responses for the PHP backend', async () => {
  const server = await mock(false, false, { noInflux: true });
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated'])), 1);
    assert.equal(errors.filter(message => message.startsWith('FAIL GET /data/influx')).length, 3);
  } finally {
    console.error = error;
    await server.close();
  }
});

test('rejects Influx data when the openHAB backend is selected', async () => {
  const server = await mock();
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated', '--backend', 'openhab'])), 1);
    assert.equal(errors.filter(message => message.startsWith('FAIL GET /data/influx')).length, 3);
  } finally {
    console.error = error;
    await server.close();
  }
});

test('rejects unexpected Influx fixture queries by openHAB', async () => {
  const server = await mock(false, false, { noInflux: true, queryInflux: true });
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated', '--backend', 'openhab'])), 1);
    assert.equal(errors.filter(message => message.includes('unexpectedly queried the Influx fixture')).length, 3);
  } finally {
    console.error = error;
    await server.close();
  }
});

test('skips dependent network checks when configuration cannot be installed', async () => {
  const server = await mock(false, true);
  try {
    assert.equal(await run(options([server.url, '--isolated'])), 1);
    assert.deepEqual(server.hidden, server.config);
    assert.deepEqual(
      [...server.files],
      [
        ['existing.txt', 'untouched'],
        ['.trash', null]
      ]
    );
  } finally {
    await server.close();
  }
});

test('waits for delayed configuration visibility before dependent writes', async () => {
  const server = await mock(false, false, { staleReads: 1 });
  const warnings = [];
  const warn = console.warn;
  console.warn = message => warnings.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated'])), 0);
    assert.ok(warnings.some(message => message.includes('change became visible')));
    assert.deepEqual(server.hidden, server.config);
    assert.equal(server.files.size, 2);
  } finally {
    console.warn = warn;
    await server.close();
  }
});

test('reports missing trash and does not attempt filesystem writes', async () => {
  const server = await mock(false, false, { missingTrash: true });
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated'])), 1);
    assert.ok(errors.some(message => message.includes('GET /fs?path=.trash: HTTP 404')));
    assert.ok(!server.requests.some(request => /^(POST|PUT|DELETE) \/fs(?:\/|$)/.test(request)));
    assert.deepEqual([...server.files], [['existing.txt', 'untouched']]);
    assert.deepEqual(server.hidden, server.config);
  } finally {
    console.error = error;
    await server.close();
  }
});

test('reports the offending filesystem entry and its type', async () => {
  const server = await mock(false, false, { rootType: 'unexpected' });
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url])), 1);
    assert.ok(
      errors.some(message => message.includes('entry 0 ("existing.txt"): expected type dir/file, got "unexpected"'))
    );
  } finally {
    console.error = error;
    await server.close();
  }
});

test('validates grouped addresses and their hints', async () => {
  const cases = [
    { addresses: {}, valid: true },
    { addresses: { Switch: [{ value: 'light', hints: { transform: 'OH:switch' } }], Other: [] }, valid: true },
    { addresses: [], valid: false },
    { addresses: { Switch: {} }, valid: false },
    { addresses: { Switch: [{ value: 'light', hints: [{ transform: 'OH:switch' }] }] }, valid: false },
    { addresses: { Switch: [{ value: 'light', hints: { transform: 1 } }] }, valid: false }
  ];
  for (const { addresses, valid } of cases) {
    const server = await mock(false, false, { addresses });
    const errors = [];
    const error = console.error;
    console.error = message => errors.push(message);
    try {
      await run(options([server.url]));
      assert.equal(errors.some(message => message.startsWith('FAIL GET /data/addresses:')), !valid);
    } finally {
      console.error = error;
      await server.close();
    }
  }
});

test('describes incorrect hidden option values without exposing returned strings', async () => {
  const server = await mock(false, false, { wrongOptionValues: true });
  const errors = [];
  const error = console.error;
  console.error = message => errors.push(message);
  try {
    assert.equal(await run(options([server.url, '--isolated'])), 1);
    assert.ok(errors.some(message => message.includes('expected "created", got null')));
    assert.ok(errors.some(message => message.includes('expected "updated", got a string of length 13')));
    assert.ok(errors.every(message => !message.includes('private-value')));
    assert.deepEqual(server.hidden, server.config);
  } finally {
    console.error = error;
    await server.close();
  }
});
