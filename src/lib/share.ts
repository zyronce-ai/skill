import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = () => Capacitor.isNativePlatform();

export interface SavedFile {
  name: string;
  uri: string;
}

/** Browser par seedha download */
function browserDownload(filename: string, content: Blob) {
  const url = URL.createObjectURL(content);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function base64ToBlob(base64: string, mime: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

/** Text file phone mein likho (share nahi karta) */
export async function saveText(filename: string, content: string): Promise<SavedFile> {
  const res = await Filesystem.writeFile({
    path: filename,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });
  return { name: filename, uri: res.uri };
}

/** Binary (Excel) file phone mein likho */
export async function saveBinary(filename: string, base64: string): Promise<SavedFile> {
  const res = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  });
  return { name: filename, uri: res.uri };
}

/**
 * Ek hi share sheet mein saari file bhejo.
 *
 * Pehle `files` ke saath koshish karte hain (do file ek saath).
 * Kuch purane phone usko mana kar dete hain, to ek-ek karke bhejte hain.
 */
export async function shareFiles(files: SavedFile[], title: string): Promise<'shared' | 'saved'> {
  if (!files.length) return 'saved';

  try {
    await Share.share({ title, files: files.map((f) => f.uri) });
    return 'shared';
  } catch (eMulti) {
    const msg = String((eMulti as Error)?.message ?? '');
    // User ne khud band kiya -> file to bani hai, dobara mat kholo
    if (/cancel/i.test(msg)) return 'saved';

    try {
      await Share.share({ title, url: files[0].uri });
      return 'shared';
    } catch (eSingle) {
      const m2 = String((eSingle as Error)?.message ?? '');
      if (/cancel/i.test(m2)) return 'saved';
      throw eSingle;
    }
  }
}

/** Ek text file: likho aur share karo (browser par download) */
export async function saveAndShare(filename: string, content: string, mime: string) {
  if (!isNative()) {
    browserDownload(filename, new Blob([content], { type: mime }));
    return { shared: false as const, path: filename };
  }
  const f = await saveText(filename, content);
  const r = await shareFiles([f], filename);
  return { shared: r === 'shared', path: f.uri };
}

/** Ek binary file: likho aur share karo (browser par download) */
export async function saveAndShareBinary(filename: string, base64: string, mime: string) {
  if (!isNative()) {
    browserDownload(filename, base64ToBlob(base64, mime));
    return { shared: false as const, path: filename };
  }
  const f = await saveBinary(filename, base64);
  const r = await shareFiles([f], filename);
  return { shared: r === 'shared', path: f.uri };
}
