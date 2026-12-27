// Preloaded by the tests so the real server starts without WhatsApp, a browser or OpenAI.
const Module = require('module');

const stubs = {
    './whatsapp.service': {
        initializeWhatsAppClient: async () => {},
        getQrCode: () => process.env.STUB_QR || null,
        isClientReady: () => !process.env.STUB_QR,
        getClientStatusMessage: () => 'Client is ready and connected to WhatsApp.',
        getGroups: async () => [{ id: 'g1', name: 'Family' }],
        getGroupMessages: async () => [{ id: { _serialized: 'm1' }, body: 'private message', timestamp: 1 }],
    },
    './ai.service': {
        generateSummary: async () => 'stub summary',
        answerQuestion: async () => 'stub answer',
    },
};

const load = Module._load;
Module._load = function (request, ...rest) {
    return stubs[request] || load.call(this, request, ...rest);
};
