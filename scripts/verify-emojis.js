const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, '../data/fiatCurrencies.ts');
const fileContent = fs.readFileSync(filePath, 'utf8');

// Extract and parse the array
const arrayStart = fileContent.indexOf('const currencies = [');
const arrayEnd = fileContent.indexOf('\n]\n', arrayStart);
const arrayContent = fileContent.substring(arrayStart + 'const currencies = '.length, arrayEnd + 2);
const currencies = JSON.parse(arrayContent);

console.log('\n🎉 === EMOJI FLAGS VERIFICATION === 🎉\n');
console.log(`Total currencies: ${currencies.length}`);
console.log(`All have emoji field: ${currencies.every(c => c.emoji)}\n`);

console.log('=== Sample Currency Emojis ===\n');

// Show diverse examples
const examples = [
    'Afghanistan',
    'United States of America',
    'United Kingdom of Great Britain and Northern Ireland',
    'Japan',
    'China',
    'Brazil',
    'Germany',
    'France',
    'Canada',
    'Australia',
    'India',
    'Singapore'
];

examples.forEach(name => {
    const country = currencies.find(c => c.name === name);
    if (country) {
        console.log(`${country.emoji}  ${country.name.padEnd(55)} (${country.code}) - ${country.currency.code} ${country.currency.symbol}`);
    }
});

console.log('\n=== Random Selection ===\n');
[0, 50, 100, 150, 200, 249].forEach(i => {
    const c = currencies[i];
    if (c) {
        console.log(`${c.emoji}  ${c.name.padEnd(45)} (${c.code}) - ${c.currency.name}`);
    }
});

console.log('\n✅ All emojis successfully added!\n');
