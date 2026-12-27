/// <reference path="./types/qrcode-terminal.d.ts" />
import QRCode from 'qrcode-terminal/vendor/QRCode';
import ErrorCorrectLevel from 'qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel';

// Drawn here because whoever sees the pairing code can link the WhatsApp account: it must not reach another website.
export function qrCodeSvg(text: string): string {
    const code = new QRCode(-1, ErrorCorrectLevel.L);
    code.addData(text);
    code.make();
    const quietZone = 4;
    const size = code.modules.length + 2 * quietZone;
    const dark = code.modules
        .flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : [])))
        .join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="WhatsApp QR Code" width="280" height="280" viewBox="-${quietZone} -${quietZone} ${size} ${size}" shape-rendering="crispEdges"><path d="${dark}"/></svg>`;
}
