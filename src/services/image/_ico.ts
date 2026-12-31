/**
 * Construit un fichier .ico contenant des images PNG embarquées (format supporté par
 * tous les navigateurs modernes). En-tête ICONDIR + une ICONDIRENTRY par image + données PNG.
 */
export function buildIco(images: Array<{ size: number; png: Buffer }>): Buffer {
  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // réservé
  header.writeUInt16LE(1, 2); // type = icône
  header.writeUInt16LE(count, 4);

  const entries: Buffer[] = [];
  const datas: Buffer[] = [];
  let offset = 6 + count * 16;

  for (const img of images) {
    const e = Buffer.alloc(16);
    const dim = img.size >= 256 ? 0 : img.size; // 0 = 256
    e.writeUInt8(dim, 0); // largeur
    e.writeUInt8(dim, 1); // hauteur
    e.writeUInt8(0, 2); // palette
    e.writeUInt8(0, 3); // réservé
    e.writeUInt16LE(1, 4); // plans
    e.writeUInt16LE(32, 6); // bits/pixel
    e.writeUInt32LE(img.png.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    datas.push(img.png);
    offset += img.png.length;
  }

  return Buffer.concat([header, ...entries, ...datas]);
}
