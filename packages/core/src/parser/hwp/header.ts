import { ByteReader } from "../../binary/byte-reader.js";
export const FILE_HEADER_SIZE = 256;
export const HWP_SIGNATURE = "HWP Document File";
export interface HwpVersion {
  major: number;
  minor: number;
  build: number;
  revision: number;
}
export function isSupportedVersion(v: HwpVersion) {
  return v.major === 5 && (v.minor === 0 || v.minor === 1);
}
export function parseFileHeader(data: Uint8Array) {
  if (data.length < FILE_HEADER_SIZE)
    throw new RangeError(`FileHeader too short: ${data.length}`);
  const reader = new ByteReader(data);
  for (let i = 0; i < HWP_SIGNATURE.length; i++)
    if (reader.readU8() !== HWP_SIGNATURE.charCodeAt(i))
      throw new Error("Invalid HWP signature");
  reader.setPosition(32);
  const revision = reader.readU8(),
    build = reader.readU8(),
    minor = reader.readU8(),
    major = reader.readU8();
  const raw = reader.readU32();
  reader.skip(4);
  return {
    version: { major, minor, build, revision },
    flags: {
      raw,
      compressed: !!(raw & 1),
      encrypted: !!(raw & 2),
      distribution: !!(raw & 4),
      script: !!(raw & 8),
      drm: !!(raw & 16),
      xmlTemplate: !!(raw & 32),
      documentHistory: !!(raw & 64),
      digitalSignature: !!(raw & 128),
      publicKeyEncrypted: !!(raw & 256),
      modifiedCertificate: !!(raw & 512),
      prepareDistribution: !!(raw & 1024),
    },
    encryptVersion: reader.readU32(),
  };
}
export type FileHeader = ReturnType<typeof parseFileHeader>;
