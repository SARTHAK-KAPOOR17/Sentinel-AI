import { formatMetric } from './format.js';

function escapePdfText(value = '') {
  // The built-in PDF fonts only cover basic Latin characters.
  return String(value)
    .replace(/–/g, '-')
    .replace(/[^\x20-\x7e]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

export function buildServerPdfReport({ server, summary, alerts }) {
  const lines = [];
  const left = 44;
  let y = 726;

  const text = (size, value, { bold = false, gap = size + 8 } = {}) => {
    lines.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${left} ${y} Td (${escapePdfText(value)}) Tj ET`);
    y -= gap;
  };
  const pair = (label, value) => text(10, `${label}: ${value}`, { gap: 15 });
  const rule = () => {
    lines.push(`0.82 0.87 0.94 RG ${left} ${y} m 568 ${y} l S`);
    y -= 18;
  };
  const bar = (label, value, color) => {
    text(10, `${label}: ${formatMetric(value, '%')}`, { gap: 4 });
    lines.push(`0.90 0.93 0.97 rg ${left} ${y - 8} 260 8 re f`);
    if (Number.isFinite(value)) {
      lines.push(`${color} rg ${left} ${y - 8} ${Math.max(0, Math.min(260, value * 2.6))} 8 re f`);
    }
    lines.push('0 0 0 rg');
    y -= 22;
  };

  lines.push('0.10 0.22 0.47 rg 28 696 556 64 re f', '1 1 1 rg');
  text(20, 'Sentinel AI Server Report', { bold: true, gap: 18 });
  text(11, `Generated: ${new Date().toLocaleString('en-US')}`, { gap: 40 });
  lines.push('0 0 0 rg');

  text(16, server.name, { bold: true, gap: 20 });
  pair('Status', server.status);
  pair('Risk score', formatMetric(server.risk, ' / 100'));
  pair('Role', server.role);
  pair('Environment', server.environment);
  pair('Host', server.hostname || '-');
  pair('Operating system', server.os || '-');
  pair('Last seen', server.lastSeen ? new Date(server.lastSeen).toLocaleString('en-US') : 'Never');
  rule();

  text(14, 'Latest reading', { bold: true, gap: 18 });
  bar('CPU', server.cpu, '0.15 0.39 0.92');
  bar('RAM', server.ram, '0.05 0.46 0.42');
  bar('Disk', server.disk, '0.92 0.30 0.09');
  pair('Temperature', formatMetric(server.temperature, ' C'));
  pair('Network', formatMetric(server.network, ' KB/s'));
  pair('Processes', formatMetric(server.processes));
  rule();

  text(14, 'Assessment', { bold: true, gap: 18 });
  pair('Cause', server.cause);
  pair('Recommendation', server.recommendation);
  rule();

  text(14, 'All servers', { bold: true, gap: 18 });
  pair('Healthy / warning / critical', `${summary?.healthy ?? 0} / ${summary?.warning ?? 0} / ${summary?.critical ?? 0}`);
  pair('Offline / waiting for data', `${summary?.offline ?? 0} / ${summary?.pending ?? 0}`);
  pair('Active alerts', alerts.length);

  const stream = lines.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}
