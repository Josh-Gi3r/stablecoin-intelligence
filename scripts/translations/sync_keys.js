const fs = require('fs');
const path = require('path');

const messagesDir = path.join(__dirname, 'i18n/messages');
const enPath = path.join(messagesDir, 'en.json');
const enContent = JSON.parse(fs.readFileSync(enPath, 'utf8'));

const languages = ['zh', 'ms', 'id', 'pt-br'];

function syncKeys(source, target) {
  const result = { ...target };
  for (const key in source) {
    if (typeof source[key] === 'object' && source[key] !== null) {
      if (!result[key] || typeof result[key] !== 'object') {
        result[key] = {};
      }
      result[key] = syncKeys(source[key], result[key]);
    } else {
      if (!result.hasOwnProperty(key)) {
        result[key] = source[key]; // Copy English value as placeholder
      }
    }
  }
  return result;
}

languages.forEach(lang => {
  const langPath = path.join(messagesDir, `${lang}.json`);
  let langContent = {};
  if (fs.existsSync(langPath)) {
    langContent = JSON.parse(fs.readFileSync(langPath, 'utf8'));
  }
  
  const syncedContent = syncKeys(enContent, langContent);
  
  fs.writeFileSync(langPath, JSON.stringify(syncedContent, null, 2));
  console.log(`Synced ${lang}.json`);
});
