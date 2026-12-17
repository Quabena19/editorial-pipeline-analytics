// A small in-memory OOXML fixture. No fixture files or external workbook libraries.
const { deflateRawSync, crc32 } = require('node:zlib');
function zip(entries) {
  const parts = [], directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(entries)) {
    const bytes = Buffer.from(text), data = deflateRawSync(bytes), filename = Buffer.from(name);
    const entry = Buffer.alloc(30);
    entry.writeUInt32LE(0x04034b50);
    entry.writeUInt16LE(20,4);
    entry.writeUInt16LE(8,8);
    entry.writeUInt32LE(crc32(bytes),14);
    entry.writeUInt32LE(data.length,18);
    entry.writeUInt32LE(bytes.length,22);
    entry.writeUInt16LE(filename.length,26);
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50);
    header.writeUInt16LE(20,4);
    entry.copy(header,6,4,30);
    header.writeUInt32LE(offset,42);
    directory.push(header,filename);
    parts.push(entry,filename,data);
    offset += entry.length + filename.length + data.length;
  }
  const central = Buffer.concat(directory), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(directory.length / 2,8);
  end.writeUInt16LE(directory.length / 2,10);
  end.writeUInt32LE(central.length,12);
  end.writeUInt32LE(offset,16);
  return Buffer.concat([...parts,central,end]);
}

module.exports = function workbook(mode = '') {
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
  const sheet = `<worksheet ${ns}><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>
    <row r="2"><c r="A2" t="inlineStr"><is><t>Workbook-1</t></is></c><c r="B2">${mode === 'formula' ? '<f>1+1</f>' : ''}<v>45658</v></c>
    <c r="C2" t="s"><v>3</v></c></row></sheetData></worksheet>`;
  const parts = {
    'xl/workbook.xml':`<workbook ${ns}><workbookPr date1904="${mode === '1904' ? '1':'0'}"/></workbook>`,
    'xl/sharedStrings.xml':`<sst ${ns}><si><t>id</t></si><si><t>submitted</t></si><si><t>stage</t></si><si><t>Test stage</t></si></sst>`,
    'xl/worksheets/sheet1.xml':`<worksheet ${ns}><sheetData/></worksheet>`,
    'xl/worksheets/sheet2.xml':sheet
  };
  if (mode === 'multiple') parts['xl/worksheets/sheet3.xml'] = sheet;
  if (mode === 'external') parts['xl/externalLinks/externalLink1.xml'] = '<x/>';
  if (mode === 'doctype') parts['xl/sharedStrings.xml'] = '<!DOCTYPE sst>' + parts['xl/sharedStrings.xml'];
  return zip(parts);
};
