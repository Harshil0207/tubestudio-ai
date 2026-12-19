export function researchUrl(value: string) {
  const url = URL.parse(value.trim());
  return url && ["http:", "https:"].includes(url.protocol) &&
    !url.username && !url.password ? url.href : null;
}

export function parseTrendsCsv(csv: string) {
  const rows = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((line) =>
    (line.match(/(?:^|,)(?:"(?:[^"]|"")*"|[^,"]*)/g) ?? []).map((cell) =>
      cell.replace(/^,/, "").replace(/^"(.*)"$/, "$1").replace(/""/g, '"').trim()
    )
  );
  const headerIndex = rows.findIndex(([label, ...topics]) =>
    /^(day|week|month|hour|minute|date|time)$/i.test(label ?? "") &&
    topics.length > 0 && topics.every(Boolean)
  );
  if (headerIndex < 0) throw Error("Choose an English Google Trends Interest over time CSV.");
  const [period, ...topics] = rows[headerIndex];
  const points = rows.slice(headerIndex + 1).filter((row) => row.some(Boolean)).map(([date, ...values]) => {
    if (!date || values.length !== topics.length ||
        values.some((value) => !/^(?:<1|100|[0-9]{1,2})$/.test(value)))
      throw Error("The CSV contains an unsupported date or interest value.");
    return { date, values };
  });
  if (!points.length) throw Error("The CSV contains no interest data.");
  return { period, topics, points };
}
