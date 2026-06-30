import fs from "fs";
import path from "path";

const folder = path.join(process.cwd(), "public/stablecoins");

const files = fs.readdirSync(folder);

files.forEach((file) => {
    const oldPath = path.join(folder, file);
    const newPath = path.join(folder, file.toLowerCase());

    if (oldPath !== newPath) {
        fs.renameSync(oldPath, newPath);
        console.log(`Renamed: ${file} -> ${file.toLowerCase()}`);
    }
});

console.log("All files renamed to lowercase.");
