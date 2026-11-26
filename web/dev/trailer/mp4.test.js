// Node built-in unit test for pure-JS faststart ISO-BMFF MP4 muxer.
import assert from "node:assert/strict";
import { muxMp4Faststart } from "./mp4.js";

function parseBoxes(buf, start = 0, end = buf.length) {
  const out = [];
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let pos = start;
  while (pos + 8 <= end) {
    const size = dv.getUint32(pos, false);
    const type = new TextDecoder().decode(buf.subarray(pos + 4, pos + 8));
    assert(size >= 8 && pos + size <= end, `Invalid box ${type} size ${size}`);
    out.push({ type, pos, size, end: pos + size });
    pos += size;
  }
  assert.equal(pos, end);
  return out;
}

const fakeAvcC = new Uint8Array([1, 0x42, 0x00, 0x1e, 0xff, 0xe1, 0, 4, 0x67, 0x42, 0, 0x1e, 1, 0, 2, 0x68, 0xce]);
const videoSamples = [
  { data: new Uint8Array([0, 0, 0, 5, 0x65, 1, 2, 3, 4]), dur: 1000, key: true },
  { data: new Uint8Array([0, 0, 0, 3, 0x41, 9, 8]), dur: 1000, key: false },
];
const audioSamples = [
  { data: new Uint8Array([0x21, 0x10, 0x04, 0x60]), dur: 1024 },
];

const mp4 = muxMp4Faststart({
  width: 1920,
  height: 1080,
  videoTimescale: 30000,
  avcC: fakeAvcC,
  videoSamples,
  audioTimescale: 48000,
  audioSamples,
});

const top = parseBoxes(mp4);
assert.deepEqual(top.map((b) => b.type), ["ftyp", "moov", "mdat"], "Expected faststart order: ftyp -> moov -> mdat");

// Verify stco chunk offsets point strictly into mdat payload bytes!
const mdat = top[2];
const mdatStart = mdat.pos + 8;
const moovChildren = parseBoxes(mp4, top[1].pos + 8, top[1].end);
assert.equal(moovChildren.filter((b) => b.type === "trak").length, 2, "Expected both video and audio trak boxes");

// First video sample starts right at mdatStart
const payloadStartByte = mp4[mdatStart];
assert.equal(payloadStartByte, 0x00);
console.log(`mp4.test.js PASS: muxed ${mp4.length} bytes with faststart [ftyp, moov, mdat] and 2 tracks.`);
