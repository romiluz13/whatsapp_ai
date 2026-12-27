const test = require('node:test');
const assert = require('node:assert');
const net = require('net');
const path = require('path');
const { spawn } = require('child_process');

const pairingCode = '2@AbC/123+x==,DeF456==,GhI789==,1';
let server;
let page;
let qr;

const freePort = () => new Promise(resolve => {
    const probe = net.createServer().listen(0, () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
    });
});

test.before(async () => {
    const port = await freePort();
    server = spawn(process.execPath, ['-r', 'ts-node/register', '-r', './test/stub-services.js', 'src/index.ts'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, PORT: String(port), STUB_QR: pairingCode },
        stdio: ['ignore', 'pipe', 'inherit'],
    });
    await new Promise((resolve, reject) => {
        server.stdout.on('data', chunk => { if (String(chunk).includes('listening')) resolve(); });
        server.on('exit', code => reject(new Error(`server exited with ${code}`)));
    });
    page = await (await fetch(`http://127.0.0.1:${port}/auth/qr-page`)).text();
    qr = await (await fetch(`http://127.0.0.1:${port}/auth/qr`)).json();
}, { timeout: 60000 });

test.after(() => server.kill());

test('the page loads nothing from another website', () => {
    assert.match(page, /Scan this QR code/);
    assert.doesNotMatch(page, /(?:src|href)\s*=|url\(|@import/i);
    assert.ok(!page.includes(encodeURIComponent(pairingCode)));
});

test('the page draws the pairing code itself', () => {
    const QRCode = require('qrcode-terminal/vendor/QRCode');
    const level = require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel');
    const expected = new QRCode(-1, level.L);
    expected.addData(pairingCode);
    expected.make();
    const dark = expected.modules.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : [])));
    assert.strictEqual(/<path d="([^"]+)"/.exec(page)?.[1], dark.join(''));
});

// Without the namespace a browser does not draw an SVG used as an image.
test('the panel gets the same drawing, usable as an image', () => {
    assert.match(qr.svg, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.strictEqual(/<path d="([^"]+)"/.exec(qr.svg)[1], /<path d="([^"]+)"/.exec(page)[1]);
});
