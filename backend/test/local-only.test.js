const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const backend = path.join(__dirname, '..');
let server;
let port;

const freePort = () => new Promise(resolve => {
    const probe = net.createServer().listen(0, () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
    });
});

const connects = host => new Promise(resolve => {
    const socket = net.connect({ host, port, timeout: 2000 });
    const done = result => { socket.destroy(); resolve(result); };
    socket.on('connect', () => done(true));
    socket.on('error', () => done(false));
    socket.on('timeout', () => done(false));
});

test.before(async () => {
    port = await freePort();
    server = spawn(process.execPath, ['-r', 'ts-node/register', '-r', './test/stub-services.js', 'src/index.ts'], {
        cwd: backend,
        env: { ...process.env, PORT: String(port) },
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    await new Promise((resolve, reject) => {
        server.stdout.on('data', chunk => { if (String(chunk).includes('listening')) resolve(); });
        server.on('exit', code => reject(new Error(`server exited with ${code}`)));
    });
}, { timeout: 60000 });

test.after(() => server.kill());

test('answers on this computer', async () => {
    assert.strictEqual(await connects('127.0.0.1'), true);
});

const networkAddress = Object.values(os.networkInterfaces()).flat()
    .find(a => a.family === 'IPv4' && !a.internal)?.address;

test('refuses connections to the network address', { skip: !networkAddress && 'no network' }, async () => {
    assert.strictEqual(await connects(networkAddress), false);
});

// How Chrome derives an extension's origin from the manifest "key".
const extensionOrigin = () => {
    const { key } = require('../../extension/manifest.json');
    const hex = crypto.createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32);
    return `chrome-extension://${hex.replace(/./g, c => 'abcdefghijklmnop'[parseInt(c, 16)])}`;
};

const request = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const req = http.request(
        { host: '127.0.0.1', port, path: url, method, headers: { Host: `localhost:${port}`, ...headers } },
        res => {
            let text = '';
            res.on('data', chunk => { text += chunk; });
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, text }));
        },
    );
    req.on('error', reject);
    req.end(body);
});

const summarize = origin => request('/ai/summarize', {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ chatId: 'g1' }),
});

// The header values below are what Chrome 158 sends in each case.

test('a website cannot read groups or ask for a summary', async () => {
    const read = await request('/groups', { headers: { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' } });
    assert.strictEqual(read.status, 403);
    assert.doesNotMatch(read.text, /Family/);
    assert.strictEqual((await summarize('https://evil.example')).status, 403);
});

test('a website cannot trigger requests that carry no Origin (image, no-cors)', async () => {
    for (const site of ['cross-site', 'same-site']) {
        const res = await request('/groups/g1/messages', { headers: { 'Sec-Fetch-Site': site } });
        assert.strictEqual(res.status, 403, site);
    }
});

test('a rebound domain name pointing at this computer is refused', async () => {
    const res = await request('/groups', { headers: { Host: `evil.example:${port}`, 'Sec-Fetch-Site': 'same-origin' } });
    assert.strictEqual(res.status, 403);
});

// Its GETs carry no Origin, like ours, so only a secret could refuse those.
test('a POST carrying another extension Origin is refused', async () => {
    assert.strictEqual((await summarize(`chrome-extension://${'a'.repeat(32)}`)).status, 403);
});

test('the extension can read (no Origin on GET) and post', async () => {
    const read = await request('/groups', { headers: { 'Sec-Fetch-Site': 'none' } });
    assert.strictEqual(read.status, 200);
    assert.match(read.text, /Family/);

    const post = await summarize(extensionOrigin());
    assert.strictEqual(post.status, 200);
    assert.strictEqual(post.headers['access-control-allow-origin'], extensionOrigin());
});

test('the QR page opens when typed, on its own refresh, and at 127.0.0.1', async () => {
    for (const headers of [
        { 'Sec-Fetch-Site': 'none' },
        { 'Sec-Fetch-Site': 'same-origin' },
        { Host: `127.0.0.1:${port}`, 'Sec-Fetch-Site': 'none' },
    ]) {
        assert.strictEqual((await request('/auth/qr-page', { headers })).status, 200);
    }
});
