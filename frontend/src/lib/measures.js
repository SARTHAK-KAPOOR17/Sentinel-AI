// What the charts show. Each measured value has the same name and colour everywhere.
export const CPU = { name: 'cpu', label: 'CPU', color: 'text-cpu' };
export const MEMORY = { name: 'ram', label: 'Memory', color: 'text-ram' };
export const DISK = { name: 'disk', label: 'Disk', color: 'text-disk' };
export const RESOURCES = [CPU, MEMORY, DISK];

export const CHARTS = [
  { title: 'Resource use', unit: 'percent', series: RESOURCES },
  { title: 'Network traffic', unit: 'speed', series: [{ name: 'network', label: 'Network', color: 'text-other' }] },
  { title: 'Temperature', unit: 'degrees', series: [{ name: 'temperature', label: 'Temperature', color: 'text-other' }] },
  { title: 'Latency to Sentinel', unit: 'milliseconds', series: [{ name: 'latency', label: 'Latency', color: 'text-other' }] }
];
