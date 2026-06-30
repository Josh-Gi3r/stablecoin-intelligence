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

// Read the current file
const filePath = path.join(__dirname, '../data/fiatCurrencies.ts');
const fileContent = fs.readFileSync(filePath, 'utf8');

// Extract and parse the array
const arrayStart = fileContent.indexOf('const currencies = [');
const arrayEnd = fileContent.indexOf('\n]\n', arrayStart);
const arrayContent = fileContent.substring(arrayStart + 'const currencies = '.length, arrayEnd + 2);
const currencies = JSON.parse(arrayContent);

// Create a map of currency code to emoji
// For currencies used by multiple countries, we'll use the first country or a representative one
const currencyEmojiMap = {};

// Special cases for multi-country currencies
const specialCases = {
    'EUR': '🇪🇺', // European Union flag
    'XCD': '🇦🇬', // East Caribbean Dollar - use Antigua
    'XOF': '🇸🇳', // West African CFA franc - use Senegal
    'XAF': '🇨🇲', // Central African CFA franc - use Cameroon
    'XPF': '🇵🇫', // CFP franc - use French Polynesia
};

currencies.forEach(country => {
    const currencyCode = country.currency.code;

    // If special case exists, use it
    if (specialCases[currencyCode]) {
        currencyEmojiMap[currencyCode] = specialCases[currencyCode];
    }
    // If currency not yet mapped, use this country's flag
    else if (!currencyEmojiMap[currencyCode]) {
        currencyEmojiMap[currencyCode] = countryCodeToEmoji(country.code);
    }
});

// Sort by currency code
const sortedMap = Object.keys(currencyEmojiMap)
    .sort()
    .reduce((acc, key) => {
        acc[key] = currencyEmojiMap[key];
        return acc;
    }, {});

// Generate the TypeScript file
const tsContent = `// Currency code to emoji flag mapping
// Auto-generated from fiatCurrencies.ts

export const currencyEmojiMap: Record<string, string> = ${JSON.stringify(sortedMap, null, 4)};

/**
 * Get the emoji flag for a currency code
 * @param currencyCode - The ISO 4217 currency code (e.g., 'USD', 'EUR', 'GBP')
 * @returns The emoji flag string or empty string if not found
 */
export const getCurrencyEmoji = (currencyCode?: string): string => {
    if (!currencyCode) return '';
    return currencyEmojiMap[currencyCode.toUpperCase()] || '';
};

/**
 * Get all available currency codes
 * @returns Array of all currency codes that have emoji mappings
 */
export const getAvailableCurrencyCodes = (): string[] => {
    return Object.keys(currencyEmojiMap);
};

export default currencyEmojiMap;
`;

// Write the new file
const outputPath = path.join(__dirname, '../data/currencyEmojis.ts');
fs.writeFileSync(outputPath, tsContent, 'utf8');

console.log('✅ Successfully created currency emoji mapping!');
console.log(`📁 File created: data/currencyEmojis.ts`);
console.log(`\n📊 Statistics:`);
console.log(`   Total unique currencies: ${Object.keys(currencyEmojiMap).length}`);
console.log(`\n🔍 Sample mappings:`);

// Show some examples
const examples = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'AUD', 'CAD', 'CHF', 'BRL'];
examples.forEach(code => {
    if (currencyEmojiMap[code]) {
        const country = currencies.find(c => c.currency.code === code);
        console.log(`   ${currencyEmojiMap[code]} ${code} - ${country?.currency.name}`);
    }
});
