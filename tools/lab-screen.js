import { parseArgs } from "node:util";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { sweep, writeJSON } from "../lab/experiment.js";

const string={type:"string"};
const {values:o}=parseArgs({options:{seeds:string,from:string,stride:string,theme:string,method:string,
  measure:{type:"boolean"},out:string,work:string,archive:string}});
const n=Number(o.seeds??10),first=Number(o.from??1000),step=Number(o.stride??7919);
if (!Number.isSafeInteger(n) || n<1 || n>10000 || !Number.isInteger(step) || !Number.isInteger(first))
  throw Error("Invalid seed range");
const record=await sweep({theme:o.theme??"silk-expanse",method:o.method??"grammar",measure:!!o.measure,
  seeds:Array.from({length:n},(_,i)=>first+i*step),work:o.work});
for (const [file,data] of [[o.out,record],[o.archive,record.archive]]) {
  if (!file) continue;
  await mkdir(dirname(file),{recursive:true});
  await writeJSON(file,data);
}
console.log(JSON.stringify(record.summary));
