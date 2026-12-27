const test = require('node:test');
const assert = require('node:assert');
const { startServer } = require('./run-server');

const at = (day, hour) => new Date(2025, 4, day, hour).getTime() / 1000;
const messages = [
    { body: 'ninth-evening', timestamp: at(9, 23) },
    { body: 'tenth-morning', timestamp: at(10, 0) },
    { body: 'tenth-evening', timestamp: at(10, 23) },
    { body: 'eleventh-morning', timestamp: at(11, 0) },
];

const endpoints = [['/ai/summarize', {}], ['/ai/ask', { question: 'What happened?' }]];

async function modelReceives(t, chat, filters) {
    const server = await startServer({ env: { OPENAI_API_KEY: 'server-key' }, chat: { messages, ...chat } });
    t.after(server.stop);
    const received = [];
    for (const [url, body] of endpoints) {
        const res = await server.post(url, { ...body, ...filters });
        assert.strictEqual(res.status, 200, JSON.stringify(res.body));
        received.push(messages.map(m => m.body).filter(body => server.sentToModel.at(-1).prompt.includes(body)));
    }
    assert.deepStrictEqual(received[0], received[1]);
    return received[0];
}

async function refusal(t, chat, filters) {
    const server = await startServer({ env: { OPENAI_API_KEY: 'server-key' }, chat: { messages, ...chat } });
    t.after(server.stop);
    const errors = [];
    for (const [url, body] of endpoints) {
        const res = await server.post(url, { ...body, ...filters });
        assert.strictEqual(res.status, 404, JSON.stringify(res.body));
        errors.push(res.body.error);
    }
    assert.strictEqual(server.sentToModel.length, 0);
    return errors;
}

for (const [name, chat, filters, expected] of [
    ['a start date alone', {}, { startDate: '10/05/2025', endDate: null }, ['tenth-morning', 'tenth-evening', 'eleventh-morning']],
    ['an end date alone', {}, { startDate: null, endDate: '10/05/2025' }, ['ninth-evening', 'tenth-morning', 'tenth-evening']],
    ['both dates', {}, { startDate: '10/05/2025', endDate: '10/05/2025' }, ['tenth-morning', 'tenth-evening']],
    ['no filter', {}, {}, ['ninth-evening', 'tenth-morning', 'tenth-evening', 'eleventh-morning']],
    ['only unread', { unreadCount: 2 }, { fetchOnlyUnread: true }, ['tenth-evening', 'eleventh-morning']],
    ['only unread with a date', { unreadCount: 2 }, { fetchOnlyUnread: true, endDate: '10/05/2025' }, ['tenth-evening']],
]) {
    test(`${name}: the model receives only the matching messages`, { timeout: 60000 }, async t => {
        assert.deepStrictEqual(await modelReceives(t, chat, filters), expected);
    });
}

// WhatsApp reports -1 for a chat the user marked as unread by hand.
for (const unreadCount of [0, -1]) {
    test(`only unread, with an unread count of ${unreadCount}: says so and asks the model nothing`, { timeout: 60000 }, async t => {
        for (const error of await refusal(t, { unreadCount }, { fetchOnlyUnread: true })) {
            assert.strictEqual(error, 'No unread messages in this group.');
        }
    });
}

test('no unread message in the chosen dates: says so', { timeout: 60000 }, async t => {
    for (const error of await refusal(t, { unreadCount: 1 }, { fetchOnlyUnread: true, endDate: '10/05/2025' })) {
        assert.strictEqual(error, 'No unread messages in this group for the chosen dates.');
    }
});
