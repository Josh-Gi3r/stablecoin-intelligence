const fs = require('fs');
const path = require('path');

const languages = ['en', 'zh', 'ms', 'id', 'pt-br'];
const messagesDir = path.join(process.cwd(), 'i18n/messages');

const files = {};
languages.forEach(lang => {
    try {
        files[lang] = JSON.parse(fs.readFileSync(path.join(messagesDir, `${lang}.json`), 'utf8'));
    } catch (e) {
        console.error(`Error reading ${lang}.json:`, e.message);
    }
});

function getKeys(obj, prefix = '') {
    let keys = [];
    for (const key in obj) {
        const newPrefix = prefix ? `${prefix}.${key}` : key;
        keys.push(newPrefix);
        if (typeof obj[key] === 'object' && obj[key] !== null) {
            keys = keys.concat(getKeys(obj[key], newPrefix));
        }
    }
    return keys;
}

const enKeys = new Set(getKeys(files['en']));
const report = {};

languages.filter(l => l !== 'en').forEach(lang => {
    const langKeys = new Set(getKeys(files[lang]));
    const missing = [...enKeys].filter(k => !langKeys.has(k));
    const extra = [...langKeys].filter(k => !enKeys.has(k));
    
    if (missing.length > 0 || extra.length > 0) {
        report[lang] = { missing, extra };
    }
});

console.log(JSON.stringify(report, null, 2));
