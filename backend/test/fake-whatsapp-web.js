// Preloaded by run-server.js in place of the whatsapp-web.js library: one group, described by FAKE_CHAT.
const Module = require('module');
const { EventEmitter } = require('events');

const { unreadCount = 0, messages = [{ body: 'hello', timestamp: 1 }] } = JSON.parse(process.env.FAKE_CHAT);

class Client extends EventEmitter {
    async initialize() { this.emit('ready'); }

    async getChatById(id) {
        return {
            id: { _serialized: id },
            isGroup: true,
            unreadCount,
            // Like the library: the newest `limit` messages.
            fetchMessages: async ({ limit }) => messages.slice(-limit).map(message => ({ from: id, ...message })),
        };
    }
}

const load = Module._load;
Module._load = function (request, ...rest) {
    return request === 'whatsapp-web.js' ? { Client, LocalAuth: class {} } : load.call(this, request, ...rest);
};
