// A group message can steer what the model writes, so its HTML never reaches the browser's HTML parser.
// Only these tags are rebuilt, without their attributes; anything else is dropped or stays visible as text.
const SUMMARY_TAGS = new Set(['div', 'h2', 'p', 'strong', 'em', 'ul', 'li', 'a']);
const TAG_OR_COMMENT = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/gi;
const NAMED_CHARACTERS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function decodeCharacters(text) {
    return text.replace(/&(?:#(\d{1,7})|#x([0-9a-f]{1,6})|(amp|lt|gt|quot|apos|nbsp));/gi, (whole, decimal, hex, name) => {
        if (name) return NAMED_CHARACTERS[name.toLowerCase()];
        const code = decimal ? parseInt(decimal, 10) : parseInt(hex, 16);
        return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    });
}

function webAddress(attributes) {
    const [, double, single] = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attributes) || [];
    try {
        const url = new URL(decodeCharacters(double ?? single ?? ''));
        return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
    } catch (error) {
        return null;
    }
}

function appendSafeHtml(parent, html) {
    const open = [{ tag: null, element: parent }];
    const appendText = text => { if (text) open.at(-1).element.append(decodeCharacters(text)); };
    let position = 0;

    for (const match of html.matchAll(TAG_OR_COMMENT)) {
        const [whole, slash, name, attributes] = match;
        appendText(html.slice(position, match.index));
        position = match.index + whole.length;

        const tag = name?.toLowerCase();
        if (!SUMMARY_TAGS.has(tag)) continue;
        if (slash) {
            const start = open.findLastIndex(entry => entry.tag === tag);
            if (start > 0) open.length = start;
            continue;
        }
        const address = tag === 'a' ? webAddress(attributes) : null;
        if (tag === 'a' && !address) continue;
        const element = document.createElement(tag);
        if (address) {
            element.href = address;
            element.target = '_blank';
            element.rel = 'noopener noreferrer';
        }
        open.at(-1).element.append(element);
        open.push({ tag, element });
    }
    appendText(html.slice(position));
}
