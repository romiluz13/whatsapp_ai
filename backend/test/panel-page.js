// Runs the extension panel's own scripts against a small fake page, so its behaviour is tested without a browser.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const extension = path.join(__dirname, '../../extension');

class FakeElement {
    constructor(tagName) {
        this.tagName = tagName;
        this.childNodes = [];
        this.listeners = {};
        this.style = {};
        this.value = '';
        this.classList = { add() {} };
    }

    // Text given to innerHTML would be parsed by a browser, so it is kept apart from safe text.
    set innerHTML(html) { this.childNodes = html ? [{ rawHtml: html }] : []; }
    set textContent(text) { this.childNodes = [{ text }]; }
    get textContent() { return this.childNodes.map(node => node.text ?? node.textContent ?? '').join(''); }
    append(...nodes) { this.childNodes.push(...nodes.map(node => (typeof node === 'string' ? { text: node } : node))); }
    appendChild(node) { this.append(node); }
    replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
    addEventListener(type, listener) { this.listeners[type] = listener; }
    get options() { return this.childNodes; }
    get text() { return this.tagName === 'option' ? this.textContent : undefined; }
    remove() {}

    descendants() {
        return this.childNodes.flatMap(node => [node, ...(node.descendants?.() ?? [])]);
    }
}

const until = async (condition, what) => {
    for (let i = 0; i < 200; i += 1) {
        const value = condition();
        if (value) return value;
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    throw new Error(`the panel never showed ${what}`);
};

// `answers` maps a backend path to the JSON the backend would give.
function openPanel(answers) {
    const byId = {};
    const element = id => (byId[id] ??= new FakeElement(id));
    const pageListeners = {};
    const page = {
        console: { log() {}, warn() {}, error() {} },
        URL,
        setTimeout: fn => setImmediate(fn),
        setInterval() {},
        document: {
            getElementById: element,
            querySelector: element,
            createElement: tagName => new FakeElement(tagName),
            body: new FakeElement('body'),
            addEventListener: (type, listener) => { pageListeners[type] = listener; },
        },
        chrome: { runtime: {}, storage: { local: { get: (keys, done) => done({}) } } },
        fetch: async url => {
            const answer = answers[new URL(url).pathname];
            return { ok: answer !== undefined, status: answer === undefined ? 404 : 200, json: async () => answer };
        },
    };
    page.window = { addEventListener() {}, parent: {} };
    vm.createContext(page);
    const html = fs.readFileSync(path.join(extension, 'panel.html'), 'utf8');
    for (const [, src] of html.matchAll(/<script src="([^"]+)"/g)) {
        vm.runInContext(fs.readFileSync(path.join(extension, src), 'utf8'), page, { filename: src });
    }
    pageListeners.DOMContentLoaded();
    return { element, until };
}

module.exports = { openPanel, FakeElement };
