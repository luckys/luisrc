export function summarize(data) {
  const memory = data.memory;
  if (!Array.isArray(memory.samples) || memory.samples.length !== 9) throw new Error('Se esperaban nueve muestras');
  const median = field => {
    const values = memory.samples.map(sample => sample[field]);
    if (values.some(value => !Number.isFinite(value) || value < 0)) throw new Error('Muestra inválida');
    return values.sort((a, b) => a - b)[4];
  };
  if (memory.samples.some(sample => sample.memory_sum !== memory.checksum || sample.file_sum !== memory.checksum)) throw new Error('Checksum inconsistente');
  const memoryMedian = median('memory_ms');
  const fileMedian = median('file_ms');
  if (memoryMedian !== memory.median_memory_ms || fileMedian !== memory.median_file_ms) throw new Error('Mediana inconsistente');
  return { memoryMedian, fileMedian, samples: memory.samples };
}
