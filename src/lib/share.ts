import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

export const isNative = () => Capacitor.isNativePlatform();

/**
 * File banao aur Android ke share sheet se bhejo (Drive / WhatsApp).
 * Browser par simple download ho jata hai.
 */
export async function saveAndShare(filename: string, content: string, mime: string) {
  if (!isNative()) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { shared: false, path: filename };
  }

  const res = await Filesystem.writeFile({
    path: filename,
    data: content,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
    recursive: true,
  });

  try {
    await Share.share({ title: filename, url: res.uri });
    return { shared: true, path: res.uri };
  } catch {
    // Share sheet band kar diya ya available nahi -> file to bani hai
    return { shared: false, path: res.uri };
  }
}

/** Binary (Excel) file ke liye: base64 likh ke share */
export async function saveAndShareBinary(filename: string, base64: string, mime: string) {
  if (!isNative()) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return { shared: false, path: filename };
  }

  const res = await Filesystem.writeFile({
    path: filename,
    data: base64,
    directory: Directory.Cache,
    recursive: true,
  });
  try {
    await Share.share({ title: filename, url: res.uri });
    return { shared: true, path: res.uri };
  } catch {
    return { shared: false, path: res.uri };
  }
}
