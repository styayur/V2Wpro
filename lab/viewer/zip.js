import { crc32 } from "node:zlib";

// STORE only, small ASCII names and no ZIP64. Keep the asset bytes verbatim.
export function packageZip(files) {
  const local=[], central=[];
  let offset=0;
  for (const [path,bytes] of files) {
    if (!/^(manifest\.json|assets\/[0-9a-f]{64}\.(glb|json))$/.test(path)) throw Error("Bad zip entry");
    const name=Buffer.from(path), header=Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50);
    header.writeUInt16LE(20,4);
    header.writeUInt16LE(33,12);
    header.writeUInt32LE(crc32(bytes),14);
    header.writeUInt32LE(bytes.length,18);
    header.writeUInt32LE(bytes.length,22);
    header.writeUInt16LE(name.length,26);
    local.push(header,name,bytes);
    const record=Buffer.alloc(46);
    record.writeUInt32LE(0x02014b50);
    record.writeUInt16LE(20,4);
    header.copy(record,6,4);
    record.writeUInt32LE(offset,42);
    central.push(record,name);
    offset+=header.length+name.length+bytes.length;
  }
  const directory=Buffer.concat(central), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(local.length/3,8);
  end.writeUInt16LE(local.length/3,10);
  end.writeUInt32LE(directory.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,directory,end]);
}
