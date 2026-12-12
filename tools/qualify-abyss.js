import { measureAbyss } from "../src/abyss-validation.js";
console.log(JSON.stringify(await measureAbyss(process.argv[2]??"examples/verdant-abyss"),null,2));
