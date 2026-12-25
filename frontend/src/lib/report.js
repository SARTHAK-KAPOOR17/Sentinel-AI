import { formatMoment, formatValue } from './format.js';

// Writes a page of a PDF by hand. Its format is plain text with drawing commands, and
// a library for it would be larger than all pages of this site.
const PAGE = { width: 612, height: 792, left: 44, right: 568 };
const BLUE = '0.10 0.22 0.47';
const COLORS = { cpu: '0.15 0.39 0.92', ram: '0.05 0.46 0.42', disk: '0.92 0.30 0.09' };

// The fonts that every PDF reader has only know basic Latin letters.
const escape = (text) =>
  String(text)
    .replaceAll('\u00a0', ' ')
    .replaceAll('–', '-')
    .replaceAll('°', '')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/[\\()]/g, '\\$&');

function drawPage({ server, summary, alerts, now }) {
  const commands = [];
  let y = 726;
  const write = (size, text, { isBold = false, gap = size + 8 } = {}) => {
    commands.push(`BT /${isBold ? 'F2' : 'F1'} ${size} Tf ${PAGE.left} ${y} Td (${escape(text)}) Tj ET`);
    y -= gap;
  };
  const title = (text) => write(14, text, { isBold: true, gap: 18 });
  const fact = (label, value) => write(10, `${label}: ${value}`, { gap: 15 });
  const rule = () => {
    commands.push(`0.82 0.87 0.94 RG ${PAGE.left} ${y} m ${PAGE.right} ${y} l S`);
    y -= 18;
  };
  const bar = (label, value, color) => {
    write(10, `${label}: ${formatValue(value, 'percent')}`, { gap: 4 });
    commands.push(`0.90 0.93 0.97 rg ${PAGE.left} ${y - 8} 260 8 re f`);
    if (Number.isFinite(value)) commands.push(`${color} rg ${PAGE.left} ${y - 8} ${(value * 2.6).toFixed(1)} 8 re f`);
    commands.push('0 0 0 rg');
    y -= 22;
  };

  commands.push(`${BLUE} rg 28 696 556 64 re f`, '1 1 1 rg');
  write(20, 'Sentinel AI Server Report', { isBold: true, gap: 18 });
  write(11, `Generated: ${formatMoment(now)}`, { gap: 40 });
  commands.push('0 0 0 rg');

  write(16, server.name, { isBold: true, gap: 20 });
  fact('Status', server.status);
  fact('Risk score', `${formatValue(server.risk, 'number')} of 100`);
  fact('Role', `${server.role}, ${server.environment}`);
  fact('Host', server.hostname ?? '-');
  fact('Operating system', server.os ?? '-');
  fact('Last reading', formatMoment(server.lastSeen));
  rule();

  title('Latest reading');
  bar('CPU', server.cpu, COLORS.cpu);
  bar('Memory', server.ram, COLORS.ram);
  bar('Disk', server.disk, COLORS.disk);
  fact('Temperature', formatValue(server.temperature, 'degrees'));
  fact('Network', formatValue(server.network, 'speed'));
  fact('Processes', formatValue(server.processes, 'number'));
  rule();

  title('Assessment');
  fact('Cause', server.cause);
  fact('Recommendation', server.recommendation);
  rule();

  title('All servers');
  fact('Healthy / warning / critical', `${summary.healthy} / ${summary.warning} / ${summary.critical}`);
  fact('Offline / waiting for data', `${summary.offline} / ${summary.pending}`);
  fact('Open alerts', alerts.length);
  return commands.join('\n');
}

export function writeReport(content) {
  const page = drawPage(content);
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${page.length} >>\nstream\n${page}\nendstream`
  ];

  // A PDF ends with a table of the places where its parts start.
  let text = '%PDF-1.4\n';
  const places = objects.map((object, index) => {
    const place = text.length;
    text += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(place).padStart(10, '0')} 00000 n \n`;
  });
  const table = text.length;
  const size = objects.length + 1;
  return `${text}xref\n0 ${size}\n0000000000 65535 f \n${places.join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF`;
}

export function downloadReport(content) {
  const address = URL.createObjectURL(new Blob([writeReport(content)], { type: 'application/pdf' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = `${content.server.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-report.pdf`;
  link.click();
  URL.revokeObjectURL(address);
}
