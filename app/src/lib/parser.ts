// Parse prompt files: .json and {} block text files

export interface ParsedPrompt {
  text: string;
  imageUrl?: string;
  order: number;
}

export interface ParseResult {
  prompts: ParsedPrompt[];
  errors: string[];
}

export async function parsePromptFile(
  file: File | ArrayBuffer,
  mimeType: string,
  filename: string
): Promise<ParseResult> {
  const text = file instanceof File
    ? await file.text()
    : new TextDecoder().decode(file);

  const ext = filename.toLowerCase().split('.').pop();

  if (ext === 'json' || mimeType === 'application/json') {
    return parseJson(text);
  }

  return parseBraceBlocks(text);
}

function parseJson(text: string): ParseResult {
  const prompts: ParsedPrompt[] = [];
  const errors: string[] = [];

  try {
    const data = JSON.parse(text);

    // Support { "prompts": [...] } wrapper format
    let arr: unknown[];
    if (Array.isArray(data)) {
      arr = data;
    } else if (data && typeof data === 'object' && 'prompts' in data && Array.isArray((data as Record<string, unknown>).prompts)) {
      arr = (data as Record<string, unknown>).prompts as unknown[];
    } else {
      arr = [data];
    }

    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        if (typeof obj.prompt === 'string' || typeof obj.text === 'string') {
          prompts.push({
            text: (obj.prompt || obj.text) as string,
            imageUrl: (obj.image_url || obj.imageUrl || obj.image) as string | undefined,
            order: (obj.order ?? obj.day ?? i + 1) as number,
          });
        } else if (typeof item === 'string') {
          prompts.push({ text: item, order: i + 1 });
        } else {
          errors.push(`Item ${i + 1}: missing "prompt" or "text" field`);
        }
      } else if (typeof item === 'string') {
        prompts.push({ text: item, order: i + 1 });
      } else {
        errors.push(`Item ${i + 1}: missing "prompt" or "text" field`);
      }
    }
  } catch (e) {
    errors.push(`JSON parse error: ${e instanceof Error ? e.message : String(e)}`);
  }

  return { prompts, errors };
}

function parseBraceBlocks(text: string): ParseResult {
  const prompts: ParsedPrompt[] = [];
  const errors: string[] = [];

  // Match JSON-like blocks by counting braces, supports multiline content
  // Format: { "prompt": "...", "image_url": "...", "order": 1 }
  // OR simple: { prompt text here }
  let pos = 0;
  let order = 1;

  while (pos < text.length) {
    // Skip whitespace
    while (pos < text.length && /\s/.test(text[pos])) pos++;
    if (pos >= text.length) break;

    if (text[pos] !== '{') {
      pos++;
      continue;
    }

    // Find matching closing brace
    let depth = 0;
    let start = pos + 1;
    let end = -1;

    for (let i = pos; i < text.length; i++) {
      if (text[i] === '{') depth++;
      else if (text[i] === '}') {
        depth--;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }

    if (end === -1) {
      // Unclosed brace
      pos++;
      continue;
    }

    const content = text.slice(start, end).trim();
    pos = end + 1;

    if (content.length === 0) continue;

    // Try to parse as JSON object
    if (content.startsWith('{') || content.startsWith('"') || /^\s*"?\w+"?\s*:/.test(content)) {
      try {
        const obj = JSON.parse(`{${content}}`);
        prompts.push({
          text: obj.prompt || obj.text || content,
          imageUrl: obj.image_url || obj.imageUrl || obj.image,
          order: obj.order ?? obj.day ?? order,
        });
        order++;
        continue;
      } catch {
        // Not JSON — treat whole block as prompt text
      }
    }

    // Plain text prompt
    prompts.push({ text: content, order });
    order++;
  }

  if (prompts.length === 0) {
    errors.push('No {} blocks found in file. Wrap each prompt in curly braces: {Your prompt here}');
  }

  return { prompts, errors };
}
