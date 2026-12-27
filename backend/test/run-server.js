// Starts the real server, with its real AI and WhatsApp services, against a fake OpenAI and a fake whatsapp-web.js.
const http = require('http');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const backend = path.join(__dirname, '..');

const freePort = () => new Promise(resolve => {
    const probe = net.createServer().listen(0, () => {
        const { port } = probe.address();
        probe.close(() => resolve(port));
    });
});

async function startFakeOpenAI() {
    const requests = [];
    const server = http.createServer((req, res) => {
        let text = '';
        req.on('data', chunk => { text += chunk; });
        req.on('end', () => {
            requests.push({ authorization: req.headers.authorization, prompt: JSON.parse(text).messages[1].content });
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: 'fake model answer' } }] }));
        });
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    return { requests, url: `http://127.0.0.1:${server.address().port}/v1`, close: () => server.close() };
}

async function startServer({ env = {}, chat = {} } = {}) {
    const openai = await startFakeOpenAI();
    const port = await freePort();
    // An empty folder, so that a developer's own backend/.env is not read.
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'whatsapp-ai-test-'));
    const { OPENAI_API_KEY, ...inherited } = process.env;
    const server = spawn(process.execPath, [
        '-r', require.resolve('ts-node/register'),
        '-r', path.join(__dirname, 'fake-whatsapp-web.js'),
        path.join(backend, 'src/index.ts'),
    ], {
        cwd,
        env: {
            ...inherited,
            TS_NODE_PROJECT: path.join(backend, 'tsconfig.json'),
            PORT: String(port),
            OPENAI_BASE_URL: openai.url,
            FAKE_CHAT: JSON.stringify(chat),
            ...env,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    const stop = () => {
        server.kill();
        openai.close();
        fs.rmSync(cwd, { recursive: true, force: true });
    };
    let errors = '';
    server.stderr.on('data', chunk => { errors += chunk; });
    try {
        await new Promise((resolve, reject) => {
            server.stdout.on('data', chunk => { if (String(chunk).includes('listening')) resolve(); });
            server.on('exit', code => reject(new Error(`server exited with ${code}: ${errors}`)));
        });
    } catch (error) {
        stop();
        throw error;
    }
    const post = async (url, body) => {
        const res = await fetch(`http://127.0.0.1:${port}${url}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chatId: 'g1', ...body }),
        });
        return { status: res.status, body: await res.json() };
    };
    return { post, sentToModel: openai.requests, stop };
}

module.exports = { startServer };
