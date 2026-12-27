declare module 'qrcode-terminal' {
  const qrcodeTerminal: {
    generate: (text: string, options?: { small?: boolean }) => void
  };
  export default qrcodeTerminal;
}

declare module 'qrcode-terminal/vendor/QRCode' {
  export default class QRCode {
    constructor(typeNumber: number, errorCorrectLevel: number);
    modules: boolean[][];
    addData(text: string): void;
    make(): void;
  }
}

declare module 'qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel' {
  const levels: { L: number };
  export default levels;
}
