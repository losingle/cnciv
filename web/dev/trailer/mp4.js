// Pure-JS zero-dependency ISO-BMFF MP4 muxer with faststart (ftyp + moov before mdat).

function u32be(v) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, v >>> 0, false);
  return b;
}

function u64be(v) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, BigInt(v), false);
  return b;
}

function u16be(v) {
  return new Uint8Array([(v >>> 8) & 255, v & 255]);
}

function ascii(s) {
  return new TextEncoder().encode(s);
}

function concat(parts) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

export function box(type, ...children) {
  const payload = concat(children);
  return concat([u32be(payload.length + 8), ascii(type), payload]);
}

export function fullBox(type, version, flags, ...children) {
  const hdr = new Uint8Array([version & 255, (flags >>> 16) & 255, (flags >>> 8) & 255, flags & 255]);
  return box(type, hdr, ...children);
}

function makeEsds(ascBytes) {
  // AudioSpecificConfig inside ES_Descriptor (tag 3 -> tag 4 -> tag 5)
  const asc = ascBytes?.length ? ascBytes : new Uint8Array([0x11, 0x90]); // 48kHz stereo AAC-LC
  const decSpecific = concat([new Uint8Array([0x05, asc.length]), asc]);
  const decConfig = concat([
    new Uint8Array([0x04, 13 + decSpecific.length, 0x40, 0x15, 0, 0, 0, 0, 1, 244, 0, 0, 1, 244, 0]),
    decSpecific,
  ]);
  const sl = new Uint8Array([0x06, 0x01, 0x02]);
  const es = concat([new Uint8Array([0x03, 3 + decConfig.length + sl.length, 0, 1, 0]), decConfig, sl]);
  return fullBox("esds", 0, 0, es);
}

function buildTrackBox({ trackId, handler, handlerName, width, height, timescale, samples, stsdEntry, isVideo }) {
  const duration = samples.reduce((s, x) => s + x.dur, 0);
  const matrix = new Uint8Array([
    0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0, 0, 0,
  ]);

  const tkhd = fullBox(
    "tkhd",
    0,
    0x03,
    u32be(0), u32be(0), u32be(trackId), u32be(0), u32be(duration),
    new Uint8Array(8),
    u16be(0), u16be(0), u16be(isVideo ? 0 : 0x0100), u16be(0),
    matrix,
    u32be(isVideo ? width << 16 : 0),
    u32be(isVideo ? height << 16 : 0)
  );

  const mdhd = fullBox(
    "mdhd",
    0,
    0,
    u32be(0), u32be(0), u32be(timescale), u32be(duration), u16be(0x55c4), u16be(0)
  );
  const hdlr = fullBox("hdlr", 0, 0, u32be(0), ascii(handler), new Uint8Array(12), ascii(`${handlerName}\0`));

  const minfHeader = isVideo
    ? fullBox("vmhd", 0, 1, u16be(0), u16be(0), u16be(0), u16be(0))
    : fullBox("smhd", 0, 0, u16be(0), u16be(0));
  const dref = fullBox("dref", 0, 0, u32be(1), fullBox("url ", 0, 1));
  const dinf = box("dinf", dref);

  const stsd = fullBox("stsd", 0, 0, u32be(1), stsdEntry);

  // Run-length encode stts
  const sttsRuns = [];
  for (const s of samples) {
    if (sttsRuns.length && sttsRuns[sttsRuns.length - 1].dur === s.dur) sttsRuns[sttsRuns.length - 1].cnt++;
    else sttsRuns.push({ cnt: 1, dur: s.dur });
  }
  const stts = fullBox("stts", 0, 0, u32be(sttsRuns.length), ...sttsRuns.flatMap((r) => [u32be(r.cnt), u32be(r.dur)]));
  const stsc = fullBox("stsc", 0, 0, u32be(1), u32be(1), u32be(1), u32be(1));
  const stsz = fullBox("stsz", 0, 0, u32be(0), u32be(samples.length), ...samples.map((s) => u32be(s.data.length)));

  const syncIdx = samples.map((s, i) => (s.key ? i + 1 : 0)).filter((x) => x > 0);
  const stss = isVideo && syncIdx.length ? fullBox("stss", 0, 0, u32be(syncIdx.length), ...syncIdx.map(u32be)) : new Uint8Array(0);

  // Placeholder stco filled after computing mdat header offset
  const stcoOffsets = samples.map((s) => s.offset);
  const stco = fullBox("stco", 0, 0, u32be(stcoOffsets.length), ...stcoOffsets.map(u32be));

  const stbl = box("stbl", stsd, stts, stsc, stsz, stco, stss);
  const minf = box("minf", minfHeader, dinf, stbl);
  const mdia = box("mdia", mdhd, hdlr, minf);
  return box("trak", tkhd, mdia);
}

/**
 * Mux encoded H.264 (+ optional AAC) chunks into a faststart MP4 Uint8Array.
 * videoSamples: [{ data: Uint8Array, dur: number, key: boolean }]
 * audioSamples: [{ data: Uint8Array, dur: number }] (optional)
 */
export function muxMp4Faststart({
  width,
  height,
  videoTimescale = 30000,
  avcC,
  videoSamples = [],
  audioTimescale = 48000,
  audioConfig,
  audioSamples = [],
}) {
  const ftyp = box("ftyp", ascii("isom"), u32be(0x200), ascii("isomiso2avc1mp41"));

  const mvhdTimescale = 1000;
  const vDurMs = (videoSamples.reduce((s, x) => s + x.dur, 0) / videoTimescale) * mvhdTimescale;
  const aDurMs = audioSamples.length ? (audioSamples.reduce((s, x) => s + x.dur, 0) / audioTimescale) * mvhdTimescale : 0;
  const totalDurMs = Math.round(Math.max(vDurMs, aDurMs));

  const matrix = new Uint8Array([
    0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0, 0, 0,
  ]);
  const nextTrackId = audioSamples.length ? 3 : 2;
  const mvhd = fullBox(
    "mvhd", 0, 0, u32be(0), u32be(0), u32be(mvhdTimescale), u32be(totalDurMs),
    u32be(0x00010000), u16be(0x0100), new Uint8Array(10), matrix, new Uint8Array(24), u32be(nextTrackId)
  );

  // Assign contiguous mdat payload ordering (relative offsets starting at 0, then shifted by baseOffset)
  const chunks = [];
  let rel = 0;
  const vIndexed = videoSamples.map((s) => {
    const entry = { ...s, offset: rel };
    chunks.push(s.data);
    rel += s.data.length;
    return entry;
  });
  const aIndexed = audioSamples.map((s) => {
    const entry = { ...s, key: true, offset: rel };
    chunks.push(s.data);
    rel += s.data.length;
    return entry;
  });

  const avcCBox = box("avcC", avcC || new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe1, 0, 0, 0x01, 0, 0]));
  const avc1 = box(
    "avc1",
    new Uint8Array(6), u16be(1), new Uint8Array(16), u16be(width), u16be(height),
    u32be(0x00480000), u32be(0x00480000), u32be(0), u16be(1), new Uint8Array(32), u16be(0x0018), u16be(0xffff),
    avcCBox
  );

  const mp4a = audioSamples.length
    ? box(
        "mp4a",
        new Uint8Array(6), u16be(1), new Uint8Array(8), u16be(2), u16be(16), u16be(0), u16be(0),
        u32be(audioTimescale << 16), makeEsds(audioConfig)
      )
    : null;

  function buildMoovWithBase(baseOffset) {
    const vShifted = vIndexed.map((s) => ({ ...s, offset: s.offset + baseOffset }));
    const tracks = [
      buildTrackBox({
        trackId: 1, handler: "vide", handlerName: "VideoHandler",
        width, height, timescale: videoTimescale, samples: vShifted, stsdEntry: avc1, isVideo: true,
      }),
    ];
    if (aIndexed.length) {
      const aShifted = aIndexed.map((s) => ({ ...s, offset: s.offset + baseOffset }));
      tracks.push(
        buildTrackBox({
          trackId: 2, handler: "soun", handlerName: "SoundHandler",
          width: 0, height: 0, timescale: audioTimescale, samples: aShifted, stsdEntry: mp4a, isVideo: false,
        })
      );
    }
    return box("moov", mvhd, ...tracks);
  }

  // First pass measures exact moov length so baseOffset points straight to first byte of mdat payload
  const moovProbe = buildMoovWithBase(0);
  const mdatPayload = concat(chunks);
  const use64Mdat = mdatPayload.length + 8 > 0xffffffff;
  const mdatHdrLen = use64Mdat ? 16 : 8;
  const baseOffset = ftyp.length + moovProbe.length + mdatHdrLen;
  const moovFinal = buildMoovWithBase(baseOffset);

  const mdatHdr = use64Mdat
    ? concat([u32be(1), ascii("mdat"), u64be(mdatPayload.length + 16)])
    : concat([u32be(mdatPayload.length + 8), ascii("mdat")]);

  return concat([ftyp, moovFinal, mdatHdr, mdatPayload]);
}
