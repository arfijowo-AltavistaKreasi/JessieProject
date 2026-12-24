/* Jessie Page Builder — pembuat ZIP tanpa pustaka luar.
 * Hanya menyimpan file (method 0 / store) karena isinya PNG yang sudah terkompresi.
 * Data PNG tetap berupa Blob sampai ZIP dirakit, sehingga hemat memori.
 */
(function (global) {
  'use strict';

  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[n] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function dosDateTime(date) {
    const d = date instanceof Date ? date : new Date();
    const year = Math.max(1980, d.getFullYear());
    const time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() >> 1) & 0x1f);
    const day = (((year - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    return { time, day };
  }

  /**
   * @param {{name: string, blob: Blob}[]} files
   * @returns {Promise<Blob>} ZIP (application/zip)
   */
  async function buildZipBlob(files) {
    if (!Array.isArray(files)) throw new Error('Daftar file ZIP tidak valid.');
    const encoder = new TextEncoder();
    const { time, day } = dosDateTime(new Date());
    const localParts = [];
    const centralParts = [];
    const entries = [];
    let offset = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const name = String(file && file.name ? file.name : 'file-' + (i + 1));
      const blob = file && file.blob;
      if (!(blob instanceof Blob)) throw new Error('File ZIP tidak valid: ' + name);

      const nameBytes = encoder.encode(name);
      const data = new Uint8Array(await blob.arrayBuffer());
      const crc = crc32(data);
      const size = data.length;

      // Local file header
      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true); // nama file UTF-8
      lv.setUint16(8, 0, true); // store
      lv.setUint16(10, time, true);
      lv.setUint16(12, day, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      local.set(nameBytes, 30);

      localParts.push(local, blob);
      entries.push({ nameBytes, crc, size, localOffset: offset });
      offset += local.length + size;
    }

    let centralSize = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const nameLen = entry.nameBytes.length;
      const central = new Uint8Array(46 + nameLen);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true); // version made by
      cv.setUint16(6, 20, true); // version needed
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, day, true);
      cv.setUint32(16, entry.crc, true);
      cv.setUint32(20, entry.size, true);
      cv.setUint32(24, entry.size, true);
      cv.setUint16(28, nameLen, true);
      cv.setUint16(30, 0, true); // extra
      cv.setUint16(32, 0, true); // comment
      cv.setUint16(34, 0, true); // disk
      cv.setUint16(36, 0, true); // internal attr
      cv.setUint32(38, 0, true); // external attr
      cv.setUint32(42, entry.localOffset, true);
      central.set(entry.nameBytes, 46);
      centralParts.push(central);
      centralSize += central.length;
    }

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob(localParts.concat(centralParts, [end]), { type: 'application/zip' });
  }

  global.JessieZip = Object.freeze({ crc32, buildZipBlob });
})(typeof window !== 'undefined' ? window : globalThis);
