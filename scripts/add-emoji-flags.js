const fs = require('fs');
const path = require('path');

// Function to convert country code to flag emoji
function countryCodeToEmoji(countryCode) {
    if (!countryCode || countryCode.length !== 2) return '';

    const codePoints = countryCode
        .toUpperCase()
        .split('')
        .map(char => 127397 + char.charCodeAt(0));

    return String.fromCodePoint(...codePoints);
}

// Read the file
const filePath = path.join(__dirname, '../data/fiatCurrencies.ts');
const fileContent = fs.readFileSync(filePath, 'utf8');

// Extract the currencies array - look for array between const currencies = [ and ]
const arrayStart = fileContent.indexOf('const currencies = [');
const arrayEnd = fileContent.indexOf('\n]\n', arrayStart);

if (arrayStart === -1 || arrayEnd === -1) {
    console.error('Could not find currencies array');
    process.exit(1);
}

// Get the array content
const arrayContent = fileContent.substring(arrayStart + 'const currencies = '.length, arrayEnd + 2);

// Parse the JSON array
let currencies;
try {
    currencies = JSON.parse(arrayContent);
} catch (e) {
    console.error('Failed to parse currencies array:', e.message);
    process.exit(1);
}

// Add emoji field to each currency
currencies = currencies.map(currency => ({
    ...currency,
    emoji: countryCodeToEmoji(currency.code)
}));

// Convert back to formatted string
const updatedContent = `const currencies = ${JSON.stringify(currencies, null, 4)}


export default currencies;

export const getCurrencyByCode = (code?: string) => currencies.find(currency => currency.currency.code === code)?.region || null;
export const getCurrencyFlagByCode = (code?: string) => currencies.find(currency => currency.currency.code === code)?.flag || null;
export const getCurrencyEmojiByCode = (code?: string) => currencies.find(currency => currency.currency.code === code)?.emoji || null;
`;

// Write back to file
fs.writeFileSync(filePath, updatedContent, 'utf8');

console.log('✅ Successfully added emoji flags to all currencies!');
console.log('Sample emojis:');
currencies.slice(0, 5).forEach(c => {
    console.log(`  ${c.emoji} ${c.name} (${c.code})`);
});
