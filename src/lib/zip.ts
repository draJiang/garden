export interface ZipInputEntry {
  /** Vault-relative POSIX path, e.g. "notes/spatial-anchoring.md". */
  path: string;
  /** UTF-8 string or raw binary payload. */
  content: string | Uint8Array;
}

export interface CreateZipOptions {
  /** Optional modification timestamp applied to all archive entries. */
  mtime?: Date;
}

const UTF8_ENCODER = new TextEncoder();
const ZIP_UTF8_FLAG = 0x0800;
const ZIP_METHOD_STORE = 0;
const ZIP_VERSION_NEEDED = 20;
const ZIP_VERSION_MADE_BY_UNIX = (3 << 8) | 20;
const UNIX_REGULAR_FILE_ATTRS = (0o100644 << 16) >>> 0;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let crc = i;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    table[i] = crc >>> 0;
  }
  return table;
})();

export function computeCrc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function normalizeZipEntryPath(rawPath: string): string {
  const normalized = rawPath
    .trim()
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");

  const segments = normalized.split("/").filter((seg) => seg.length > 0 && seg !== ".");
  if (segments.length === 0 || segments.some((seg) => seg === "..")) {
    throw new Error(`Invalid ZIP entry path: "${rawPath}"`);
  }
  return segments.join("/");
}

function encodeDosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.min(2107, Math.max(1980, date.getFullYear()));
  const month = date.getMonth() + 1;
  const day = date.getDate();
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosTime = ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f);
  const dosDate = (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Creates a standards-compliant, UTF-8-safe uncompressed (STORE) ZIP archive
 * in pure TypeScript with CRC-32 checksums and Unix `0644` file attributes.
 */
export function createZipArchive(
  entries: readonly ZipInputEntry[],
  options?: CreateZipOptions,
): Uint8Array<ArrayBuffer> {
  const deduped = new Map<string, Uint8Array>();
  for (const entry of entries) {
    const cleanPath = normalizeZipEntryPath(entry.path);
    const bytes =
      typeof entry.content === "string"
        ? UTF8_ENCODER.encode(entry.content)
        : entry.content;
    deduped.set(cleanPath, bytes);
  }

  const { dosTime, dosDate } = encodeDosDateTime(options?.mtime ?? new Date());

  interface PreparedEntry {
    nameBytes: Uint8Array;
    data: Uint8Array;
    crc: number;
    localHeaderOffset: number;
  }

  const prepared: PreparedEntry[] = [];
  let localSectionSize = 0;
  let centralDirectorySize = 0;

  for (const [entryPath, data] of deduped.entries()) {
    const nameBytes = UTF8_ENCODER.encode(entryPath);
    const crc = computeCrc32(data);
    prepared.push({
      nameBytes,
      data,
      crc,
      localHeaderOffset: localSectionSize,
    });
    localSectionSize += 30 + nameBytes.length + data.length;
    centralDirectorySize += 46 + nameBytes.length;
  }

  const totalSize = localSectionSize + centralDirectorySize + 22;
  const buffer = new ArrayBuffer(totalSize);
  const output = new Uint8Array(buffer);
  const view = new DataView(buffer);

  let offset = 0;

  // 1. Local file headers + file payloads
  for (const entry of prepared) {
    view.setUint32(offset, 0x04034b50, true);
    view.setUint16(offset + 4, ZIP_VERSION_NEEDED, true);
    view.setUint16(offset + 6, ZIP_UTF8_FLAG, true);
    view.setUint16(offset + 8, ZIP_METHOD_STORE, true);
    view.setUint16(offset + 10, dosTime, true);
    view.setUint16(offset + 12, dosDate, true);
    view.setUint32(offset + 14, entry.crc, true);
    view.setUint32(offset + 18, entry.data.length, true);
    view.setUint32(offset + 22, entry.data.length, true);
    view.setUint16(offset + 26, entry.nameBytes.length, true);
    view.setUint16(offset + 28, 0, true);
    offset += 30;

    output.set(entry.nameBytes, offset);
    offset += entry.nameBytes.length;

    output.set(entry.data, offset);
    offset += entry.data.length;
  }

  // 2. Central directory records
  const centralDirOffset = offset;
  for (const entry of prepared) {
    view.setUint32(offset, 0x02014b50, true);
    view.setUint16(offset + 4, ZIP_VERSION_MADE_BY_UNIX, true);
    view.setUint16(offset + 6, ZIP_VERSION_NEEDED, true);
    view.setUint16(offset + 8, ZIP_UTF8_FLAG, true);
    view.setUint16(offset + 10, ZIP_METHOD_STORE, true);
    view.setUint16(offset + 12, dosTime, true);
    view.setUint16(offset + 14, dosDate, true);
    view.setUint32(offset + 16, entry.crc, true);
    view.setUint32(offset + 20, entry.data.length, true);
    view.setUint32(offset + 24, entry.data.length, true);
    view.setUint16(offset + 28, entry.nameBytes.length, true);
    view.setUint16(offset + 30, 0, true);
    view.setUint16(offset + 32, 0, true);
    view.setUint16(offset + 34, 0, true);
    view.setUint16(offset + 36, 0, true);
    view.setUint32(offset + 38, UNIX_REGULAR_FILE_ATTRS, true);
    view.setUint32(offset + 42, entry.localHeaderOffset, true);
    offset += 46;

    output.set(entry.nameBytes, offset);
    offset += entry.nameBytes.length;
  }

  // 3. End of central directory record
  view.setUint32(offset, 0x06054b50, true);
  view.setUint16(offset + 4, 0, true);
  view.setUint16(offset + 6, 0, true);
  view.setUint16(offset + 8, prepared.length, true);
  view.setUint16(offset + 10, prepared.length, true);
  view.setUint32(offset + 12, centralDirectorySize, true);
  view.setUint32(offset + 16, centralDirOffset, true);
  view.setUint16(offset + 20, 0, true);

  return output;
}
