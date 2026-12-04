// OOXML reader adapted from Antigravity 7a8700c.
const decoder = new TextDecoder('utf-8');

const MAX_ARCHIVE_BYTES = 5 * 1024 * 1024;
const MAX_ZIP_ENTRIES = 100;
const MAX_ENTRY_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_UNCOMPRESSED_BYTES = 10 * 1024 * 1024;
const MAX_COMPRESSION_RATIO = 100;
const MAX_ROWS = 5000;

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input instanceof ArrayBuffer) return new Uint8Array(input);
  if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  throw Error('Cal un ArrayBuffer o Uint8Array vàlid per llegir el fitxer XLSX.');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function decodeXmlEntities(text) {
  return String(text ?? '')
    .replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#x([0-9A-Fa-f]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseXmlAttributes(tagHeader) {
  const attrs = {};
  const attrRegex = /([A-Za-z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = attrRegex.exec(tagHeader)) !== null) {
    attrs[match[1]] = decodeXmlEntities(match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function colLettersToIndex(letters) {
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

function colIndexToLetters(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function excelSerialToString(serial, kind = 'datetime') {
  if (!Number.isFinite(serial) || serial < 0) return String(serial);
  const wholeDays = Math.floor(serial);
  const frac = serial - wholeDays;
  let totalMinutes = Math.round(frac * 1440);
  let dayCarry = 0;
  if (totalMinutes >= 1440) {
    dayCarry = 1;
    totalMinutes = 0;
  }
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;

  if (kind === 'time' || (wholeDays === 0 && frac > 0)) {
    return `${pad2(hh)}:${pad2(mm)}`;
  }

  const effectiveDays = wholeDays + dayCarry;
  const epochMs = effectiveDays < 60 ? Date.UTC(1899, 11, 31) : Date.UTC(1899, 11, 30);
  const dt = new Date(epochMs + effectiveDays * 86400000);
  const datePart = `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;

  if (kind === 'date' || (frac === 0 && kind !== 'datetime')) {
    return datePart;
  }
  if (frac === 0) return datePart;
  return `${datePart} ${pad2(hh)}:${pad2(mm)}`;
}

async function inflateRawBounded(compressedBytes, maxBytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw Error('Aquest entorn no disposa de DecompressionStream per descomprimir XLSX.');
  }
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();

  const writePromise = (async () => {
    try {
      await writer.write(compressedBytes);
      await writer.close();
    } catch {
      // Aborted by bounded reader.
    }
  })();

  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel('ZIP entry exceeds safety limit');
          throw Error('El contingut descomprimit del fitxer XLSX supera el límit de seguretat (protecció ZIP-bomb).');
        }
        chunks.push(value);
      }
    }
  } finally {
    await writePromise;
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

async function unzipOoxmlArchive(bytes) {
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_ARCHIVE_BYTES) {
    throw Error('El fitxer XLSX és massa gran o està incomplet (màxim 5 MB).');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.byteLength - 65557);
  for (let i = bytes.byteLength - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw Error('El fitxer no té una estructura ZIP/XLSX vàlida.');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  const cdSize = view.getUint32(eocdOffset + 12, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);

  if (entryCount === 0 || entryCount > MAX_ZIP_ENTRIES) {
    throw Error('El nombre d’entrades internes del fitxer XLSX supera el límit permès.');
  }
  if (cdOffset + cdSize > bytes.byteLength) {
    throw Error('Directori central ZIP malmès o truncat.');
  }

  const entries = new Map();
  const compressionMethods = new Set();
  let totalDeclaredUncompressed = 0;
  let totalActualUncompressed = 0;
  let pos = cdOffset;

  for (let i = 0; i < entryCount; i++) {
    if (pos + 46 > bytes.byteLength || view.getUint32(pos, true) !== 0x02014b50) {
      throw Error('Capçalera del directori central ZIP no vàlida.');
    }
    const method = view.getUint16(pos + 10, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOffset = view.getUint32(pos + 42, true);

    if (pos + 46 + nameLen > bytes.byteLength) {
      throw Error('Nom d’entrada ZIP truncat.');
    }
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (name.includes('..') || name.startsWith('/') || name.startsWith('\\') || name.includes('\0')) {
      throw Error(`Ruta interna ZIP no segura rebutjada: ${name}`);
    }
    if (name.endsWith('/')) continue;

    if (method !== 0 && method !== 8) {
      throw Error(`Mètode de compressió ZIP no admès (${method}) a ${name}. Només s’admeten store (0) i deflate (8).`);
    }
    compressionMethods.add(method);

    if (uncompressedSize > MAX_ENTRY_BYTES) {
      throw Error(`L’entrada ${name} supera la mida màxima descomprimida permesa.`);
    }
    totalDeclaredUncompressed += uncompressedSize;
    if (totalDeclaredUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw Error('La mida descomprimida total del fitxer XLSX supera el límit de seguretat (protecció ZIP-bomb).');
    }
    if (
      method === 8 &&
      uncompressedSize > 4096 &&
      compressedSize > 0 &&
      uncompressedSize / compressedSize > MAX_COMPRESSION_RATIO
    ) {
      throw Error(`Ràtio de compressió anòmal detectat a ${name} (protecció ZIP-bomb).`);
    }

    if (localHeaderOffset + 30 > bytes.byteLength || view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw Error(`Capçalera local ZIP no vàlida per a ${name}.`);
    }
    const lhNameLen = view.getUint16(localHeaderOffset + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.byteLength) {
      throw Error(`Dades truncades a l’entrada ZIP ${name}.`);
    }

    const rawSlice = bytes.subarray(dataStart, dataEnd);
    const content = method === 0
      ? rawSlice
      : await inflateRawBounded(rawSlice, MAX_ENTRY_BYTES);

    totalActualUncompressed += content.byteLength;
    if (totalActualUncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES) {
      throw Error('La mida real descomprimida del fitxer XLSX supera el límit de seguretat.');
    }
    entries.set(name.replace(/\\/g, '/'), content);
  }

  return {
    entries,
    meta: {
      entryCount: entries.size,
      compressionMethods: [...compressionMethods].sort((a, b) => a - b),
      totalUncompressedBytes: totalActualUncompressed,
    },
  };
}

function parseSharedStringsXml(xmlText) {
  const strings = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/gi;
  let siMatch;
  while ((siMatch = siRegex.exec(xmlText)) !== null) {
    const body = siMatch[1];
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
    let combined = '';
    let tMatch;
    while ((tMatch = tRegex.exec(body)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function classifyExcelFormatCode(formatCode) {
  const cleaned = String(formatCode ?? '')
    .replace(/"[^"]*"/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase();
  const hasDate = /[ymd]/.test(cleaned);
  const hasTime = /[hs]/.test(cleaned);
  if (hasDate && hasTime) return 'datetime';
  if (hasDate) return 'date';
  if (hasTime) return 'time';
  return null;
}

function parseStylesDateKinds(xmlText) {
  const customNumFmts = new Map();
  const numFmtRegex = /<numFmt\b([^>]*?)\/>/gi;
  let m;
  while ((m = numFmtRegex.exec(xmlText)) !== null) {
    const attrs = parseXmlAttributes(m[1]);
    const id = Number(attrs.numFmtId);
    if (Number.isInteger(id) && attrs.formatCode) {
      const kind = classifyExcelFormatCode(attrs.formatCode);
      if (kind) customNumFmts.set(id, kind);
    }
  }

  const builtInKind = numFmtId => {
    if ([14, 15, 16, 17].includes(numFmtId)) return 'date';
    if ([18, 19, 20, 21, 45, 46, 47].includes(numFmtId)) return 'time';
    if (numFmtId === 22) return 'datetime';
    return customNumFmts.get(numFmtId) ?? null;
  };

  const cellXfsMatch = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/i.exec(xmlText);
  const xfDateKinds = [];
  if (cellXfsMatch) {
    const xfRegex = /<xf\b([^>]*?)(?:\/>|>[\s\S]*?<\/xf>)/gi;
    let xfMatch;
    while ((xfMatch = xfRegex.exec(cellXfsMatch[1])) !== null) {
      const attrs = parseXmlAttributes(xfMatch[1]);
      const numFmtId = Number(attrs.numFmtId ?? 0);
      xfDateKinds.push(builtInKind(numFmtId));
    }
  }
  return xfDateKinds;
}

function resolveWorkbookSheets(entries) {
  const workbookBytes = entries.get('xl/workbook.xml');
  const relsBytes = entries.get('xl/_rels/workbook.xml.rels');
  if (!workbookBytes) {
    const fallback = [...entries.keys()].find(name => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!fallback) throw Error('No s’ha trobat cap full de càlcul dins del fitxer XLSX.');
    return [{ name: 'Full 1', path: fallback }];
  }

  const relMap = new Map();
  if (relsBytes) {
    const relXml = decoder.decode(relsBytes);
    const relRegex = /<Relationship\b([^>]*?)\/?>/gi;
    let rm;
    while ((rm = relRegex.exec(relXml)) !== null) {
      const attrs = parseXmlAttributes(rm[1]);
      if (attrs.Id && attrs.Target) {
        const target = attrs.Target.replace(/^\/+/, '');
        relMap.set(attrs.Id, target.startsWith('xl/') ? target : `xl/${target}`);
      }
    }
  }

  const wbXml = decoder.decode(workbookBytes);
  const sheets = [];
  const sheetRegex = /<sheet\b([^>]*?)\/?>/gi;
  let sm;
  while ((sm = sheetRegex.exec(wbXml)) !== null) {
    const attrs = parseXmlAttributes(sm[1]);
    const rId = attrs['r:id'] ?? attrs.id;
    const target = (rId && relMap.get(rId)) || `xl/worksheets/sheet${sheets.length + 1}.xml`;
    if (entries.has(target)) {
      sheets.push({ name: attrs.name || `Full ${sheets.length + 1}`, path: target });
    }
  }
  if (!sheets.length) {
    const fallback = [...entries.keys()].find(name => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name));
    if (!fallback) throw Error('No s’ha trobat cap full de càlcul dins del fitxer XLSX.');
    sheets.push({ name: 'Full 1', path: fallback });
  }
  return sheets;
}

function parseWorksheetXml(xmlText, sharedStrings, xfDateKinds) {
  const rows = [];
  const formulaCells = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/gi;
  let rowMatch;

  let lastRow = 0;
  while ((rowMatch = rowRegex.exec(xmlText)) !== null) {
    const rowIndex = Number(parseXmlAttributes(rowMatch[1]).r ?? lastRow + 1);
    if (!Number.isInteger(rowIndex) || rowIndex <= lastRow || rowIndex > MAX_ROWS) throw Error('Numeració XLSX no vàlida.');
    lastRow = rowIndex;
    if (rows.length > MAX_ROWS + 1) {
      throw Error(`Massa files al full XLSX (màxim ${MAX_ROWS}).`);
    }
    const rowBody = rowMatch[2];
    const rowValues = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/gi;
    let cellMatch;
    let autoCol = 0;

    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const attrs = parseXmlAttributes(cellMatch[1]);
      const inner = cellMatch[2] ?? '';
      const ref = attrs.r ?? '';
        const colMatch = /^([A-Z]+)(\d+)$/i.exec(ref);
        if(ref&&(!colMatch||Number(colMatch[2])!==rowIndex))throw Error('La cel·la XLSX no correspon a la fila declarada.');
      const colIndex = colMatch ? colLettersToIndex(colMatch[1].toUpperCase()) : autoCol;
      autoCol = colIndex + 1;

      const hasFormulaTag = /<f\b[^>]*>[\s\S]*?<\/f>|<f\b[^>]*\/>/i.test(inner);
      let formulaText = null;
      if (hasFormulaTag) {
        const fMatch = /<f\b[^>]*>([\s\S]*?)<\/f>/i.exec(inner);
        formulaText = fMatch ? decodeXmlEntities(fMatch[1]) : '';
      }

      const cellType = attrs.t ?? '';
      const styleIdx = attrs.s != null ? Number(attrs.s) : null;
      let cellValue = '';

      if (cellType === 'inlineStr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/gi;
        let tm;
        while ((tm = tRegex.exec(inner)) !== null) {
          cellValue += decodeXmlEntities(tm[1]);
        }
      } else if (cellType === 's') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(inner);
        const idx = vMatch ? Number(vMatch[1].trim()) : -1;
        cellValue = idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
      } else if (cellType === 'b') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(inner);
        cellValue = vMatch && vMatch[1].trim() === '1' ? 'TRUE' : 'FALSE';
      } else if (cellType === 'str' || cellType === 'e') {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(inner);
        cellValue = vMatch ? decodeXmlEntities(vMatch[1]) : '';
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/i.exec(inner);
        const rawNum = vMatch ? vMatch[1].trim() : '';
        if (rawNum !== '') {
          const num = Number(rawNum);
          const dateKind = styleIdx != null ? xfDateKinds[styleIdx] : null;
          if (dateKind && Number.isFinite(num)) {
            cellValue = excelSerialToString(num, dateKind);
          } else {
            cellValue = rawNum;
          }
        }
      }

      if (hasFormulaTag) {
        formulaCells.push({
          rowIndex: rowIndex - 1,
          colIndex,
          ref: ref || `${colIndexToLetters(colIndex)}${rowIndex}`,
          formula: formulaText || cellValue,
        });
        if (!cellValue) {
          cellValue = formulaText ? `=${formulaText}` : '=FORMULA';
        }
      }

      while (rowValues.length < colIndex) rowValues.push('');
      rowValues[colIndex] = String(cellValue ?? '');
    }

    rows[rowIndex - 1] = rowValues;
  }

  return { rows, formulaCells };
}

/**
 * Reads an OOXML .xlsx file in browser or Node using native DecompressionStream('deflate-raw').
 * Supports ZIP method 0 (store) and method 8 (deflate), sharedStrings.xml, inlineStr,
 * Excel date serials, anti-ZIP-bomb limits, and formula cell tracking.
 */
export async function readBrowserXlsxFile(arrayBuffer) {
  const bytes = toUint8Array(arrayBuffer);
  const { entries, meta } = await unzipOoxmlArchive(bytes);
  const sharedStringsBytes = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsBytes ? parseSharedStringsXml(decoder.decode(sharedStringsBytes)) : [];
  const stylesBytes = entries.get('xl/styles.xml');
  const xfDateKinds = stylesBytes ? parseStylesDateKinds(decoder.decode(stylesBytes)) : [];
  const sheetDefs = resolveWorkbookSheets(entries);

  const sheets = sheetDefs.map(def => {
    const xmlText = decoder.decode(entries.get(def.path));
    const parsed = parseWorksheetXml(xmlText, sharedStrings, xfDateKinds);
    return {
      name: def.name,
      path: def.path,
      rows: parsed.rows,
      formulaCells: parsed.formulaCells,
    };
  });

  const primary = sheets[0];
  return {
    sheetName: primary.name,
    rows: primary.rows,
    formulaCells: primary.formulaCells,
    sheets,
    meta,
  };
}

export function readXlsxRange(sheet,firstRow,lastRow,lastColumn){
 if(!Number.isInteger(firstRow)||!Number.isInteger(lastRow)||firstRow<1||lastRow<firstRow||
  lastRow>MAX_ROWS||lastRow-firstRow>100||!/^[A-Z]{1,2}$/.test(lastColumn))throw Error('Rang XLSX no vàlid.');
 const width=colLettersToIndex(lastColumn)+1;
 if(width>27)throw Error('El rang XLSX supera les columnes de calendari admeses.');
 if(sheet.formulaCells.some(cell=>cell.rowIndex>=firstRow-1&&cell.rowIndex<lastRow&&cell.colIndex<width))
  throw Error('El rang de calendari conté fórmules. Exporta els valors originals abans d’importar.');
 return Array.from({length:lastRow-firstRow+1},(_,i)=>
  Array.from({length:width},(_,column)=>sheet.rows[i+firstRow-1]?.[column]??''));
}
