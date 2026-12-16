const HEX_COLOR_RE = /^(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

export function extractPlainTextFromNoteContent(raw: string | null | undefined): string {
  if (!raw) return '';
  let html = raw.trim();
  if (html.startsWith('{')) {
    try {
      const parsed = JSON.parse(html) as { pages?: Array<{ content?: string }> };
      if (Array.isArray(parsed.pages)) {
        html = parsed.pages.map((p) => p.content || '').join(' ');
      }
    } catch {
      // fallback to raw html
    }
  }
  const withoutTags = html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(withoutTags).replace(/\s+/g, ' ').trim();
}

export function extractHashtags(text: string): string[] {
  if (!text) return [];
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, ' ');
  const hashtagRegex = /(?:^|\s)#([\p{L}0-9_-]+)/gu;
  const tags = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = hashtagRegex.exec(withoutUrls)) !== null) {
    const candidate = match[1]?.trim().toLowerCase();
    if (!candidate) continue;
    if (HEX_COLOR_RE.test(candidate) || /^\d+$/.test(candidate)) continue;
    tags.add(candidate);
  }
  return Array.from(tags);
}

export function extractHashtagsFromNote(
  title: string | null | undefined,
  content: string | null | undefined
): string[] {
  const plainBody = extractPlainTextFromNoteContent(content);
  return extractHashtags(`${title || ''} ${plainBody}`);
}

export function computeTagSyncDiff(
  currentTagIds: Iterable<string>,
  desiredTagIds: Iterable<string>
): { toAdd: string[]; toRemove: string[] } {
  const currentSet = new Set(currentTagIds);
  const desiredSet = new Set(desiredTagIds);
  const toAdd: string[] = [];
  const toRemove: string[] = [];

  for (const id of desiredSet) {
    if (!currentSet.has(id)) toAdd.push(id);
  }
  for (const id of currentSet) {
    if (!desiredSet.has(id)) toRemove.push(id);
  }
  return { toAdd, toRemove };
}
