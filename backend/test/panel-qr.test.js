const test = require('node:test');
const assert = require('node:assert');
const { openPanel } = require('./panel-page');

test('the panel shows the QR code the backend drew, as an image inside the page', async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0h1v1h-1z"/></svg>';
    const panel = openPanel({
        '/health': { status: 'UP' },
        '/auth/status': { ready: false, message: 'QR code received. Please scan.', qrCodeAvailable: true },
        '/auth/qr': { qrCode: '2@pairing', svg },
    });
    const image = await panel.until(
        () => panel.element('whatsapp-qr-code-img').childNodes.find(node => node.tagName === 'img'),
        'a QR image',
    );
    const [type, data] = image.src.split(/,(.*)/s);
    assert.strictEqual(type, 'data:image/svg+xml');
    assert.strictEqual(decodeURIComponent(data), svg);
    assert.strictEqual(panel.element('whatsapp-qr-code-area').style.display, 'block');
});
