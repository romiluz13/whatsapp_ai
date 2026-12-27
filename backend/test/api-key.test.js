const test = require('node:test');
const assert = require('node:assert');
const { startServer } = require('./run-server');

const requests = [
    ['/ai/summarize', {}, 'summary'],
    ['/ai/ask', { question: 'What happened?' }, 'answer'],
];

test('without any key the server starts and says where to enter one', { timeout: 60000 }, async t => {
    const server = await startServer();
    t.after(server.stop);
    for (const [url, body, field] of requests) {
        const res = await server.post(url, body);
        assert.match(res.body[field], /No OpenAI API key.*panel settings.*backend\/\.env/, url);
    }
    assert.strictEqual(server.sentToModel.length, 0);
});

test('the key typed in the panel is enough', { timeout: 60000 }, async t => {
    const server = await startServer();
    t.after(server.stop);
    for (const [url, body, field] of requests) {
        const res = await server.post(url, { ...body, openaiApiKey: ' panel-key ' });
        assert.strictEqual(res.body[field], 'fake model answer', url);
        assert.strictEqual(server.sentToModel.at(-1).authorization, 'Bearer panel-key');
    }
});

test('the server key works alone, and the panel key replaces it', { timeout: 60000 }, async t => {
    const server = await startServer({ env: { OPENAI_API_KEY: 'server-key' } });
    t.after(server.stop);
    await server.post('/ai/summarize', {});
    await server.post('/ai/summarize', { openaiApiKey: 'panel-key' });
    assert.deepStrictEqual(server.sentToModel.map(r => r.authorization), ['Bearer server-key', 'Bearer panel-key']);
});
