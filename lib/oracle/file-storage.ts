// File-based storage layer for Oracle content
// Supabase handles auth/permissions, GitHub repo stores actual content
import { readFile, writeFile, mkdir, readdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import type { SupabaseClient } from '@supabase/supabase-js';

const ORACLE_BASE = join(process.cwd(), 'oracle');
const STORIES_DIR = join(ORACLE_BASE, 'stories');
const ENTRIES_DIR = join(ORACLE_BASE, 'entries');
const SETTINGS_DIR = join(ORACLE_BASE, 'settings');

// Ensure directories exist
async function ensureDir(path: string) {
  if (!existsSync(path)) {
    await mkdir(path, { recursive: true });
  }
}

// ──────────────────────────────────────────────
// Stories
// ──────────────────────────────────────────────

export interface StoryMeta {
  id: string;
  title: string;
  synopsis: string;
  genre: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface StoryContent {
  meta: StoryMeta;
  chapters: Array<{
    id: string;
    title: string;
    order: number;
    content: string;
    updated_at: string;
  }>;
  lore: Array<{
    id: string;
    title: string;
    content: string;
    canon_state: string;
  }>;
  timeline: Array<{
    id: string;
    title: string;
    description: string;
    occurred_at: string | null;
  }>;
  elements: Array<{
    id: string;
    type: 'CHARACTER' | 'PLACE';
    name: string;
    description: string;
  }>;
  relationships: Array<{
    id: string;
    source: string;
    target: string;
    type: string;
    description: string;
  }>;
  visual_refs: Array<{
    id: string;
    title: string;
    type: 'IMAGE' | 'VIDEO';
    source: 'REPOSITORY' | 'GALLERY';
    path: string;
  }>;
}

export async function saveStory(memberId: string, storyId: string, content: StoryContent) {
  const storyDir = join(STORIES_DIR, memberId, storyId);
  await ensureDir(storyDir);
  await ensureDir(join(storyDir, 'chapters'));
  
  // Save metadata
  await writeFile(join(storyDir, 'meta.json'), JSON.stringify(content.meta, null, 2));
  
  // Save chapters as Markdown
  for (const chapter of content.chapters) {
    const chapterFile = join(storyDir, 'chapters', `chapter-${chapter.order}.md`);
    const md = `# ${chapter.title}\n\n${chapter.content}`;
    await writeFile(chapterFile, md);
  }
  
  // Save structured data as JSON
  await writeFile(join(storyDir, 'lore.json'), JSON.stringify(content.lore, null, 2));
  await writeFile(join(storyDir, 'timeline.json'), JSON.stringify(content.timeline, null, 2));
  await writeFile(join(storyDir, 'elements.json'), JSON.stringify(content.elements, null, 2));
  await writeFile(join(storyDir, 'relationships.json'), JSON.stringify(content.relationships, null, 2));
  await writeFile(join(storyDir, 'visual-refs.json'), JSON.stringify(content.visual_refs, null, 2));
}

export async function loadStory(memberId: string, storyId: string): Promise<StoryContent | null> {
  const storyDir = join(STORIES_DIR, memberId, storyId);
  if (!existsSync(storyDir)) return null;
  
  try {
    const metaRaw = await readFile(join(storyDir, 'meta.json'), 'utf-8');
    const meta = JSON.parse(metaRaw) as StoryMeta;
    
    // Load chapters
    const chaptersDir = join(storyDir, 'chapters');
    const chapterFiles = await readdir(chaptersDir).catch(() => []);
    const chapters = [];
    for (const file of chapterFiles.filter(f => f.endsWith('.md')).sort()) {
      const md = await readFile(join(chaptersDir, file), 'utf-8');
      const lines = md.split('\n');
      const title = lines[0].replace(/^# /, '');
      const content = lines.slice(2).join('\n');
      const orderMatch = file.match(/chapter-(\d+)/);
      chapters.push({
        id: `${storyId}-${orderMatch?.[1]}`,
        title,
        order: Number(orderMatch?.[1]),
        content,
        updated_at: meta.updated_at,
      });
    }
    
    const loadJson = async (file: string) => {
      const path = join(storyDir, file);
      if (!existsSync(path)) return [];
      const raw = await readFile(path, 'utf-8');
      return JSON.parse(raw);
    };
    
    return {
      meta,
      chapters,
      lore: await loadJson('lore.json'),
      timeline: await loadJson('timeline.json'),
      elements: await loadJson('elements.json'),
      relationships: await loadJson('relationships.json'),
      visual_refs: await loadJson('visual-refs.json'),
    };
  } catch {
    return null;
  }
}

export async function listStories(memberId: string): Promise<StoryMeta[]> {
  const memberDir = join(STORIES_DIR, memberId);
  if (!existsSync(memberDir)) return [];
  
  const dirs = await readdir(memberDir).catch(() => []);
  const stories = [];
  for (const dir of dirs) {
    const metaPath = join(memberDir, dir, 'meta.json');
    if (existsSync(metaPath)) {
      const raw = await readFile(metaPath, 'utf-8');
      stories.push(JSON.parse(raw));
    }
  }
  return stories.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

export async function deleteStory(memberId: string, storyId: string) {
  const { rm } = await import('fs/promises');
  const storyDir = join(STORIES_DIR, memberId, storyId);
  if (existsSync(storyDir)) {
    await rm(storyDir, { recursive: true, force: true });
  }
}

// ──────────────────────────────────────────────
// Oracle Entries (reflections)
// ──────────────────────────────────────────────

export interface OracleEntry {
  id: string;
  title: string;
  content: string;
  tags: string[];
  mood_code: string | null;
  intention: string | null;
  scheduled_for: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export async function saveEntry(memberId: string, entry: OracleEntry) {
  const entryDir = join(ENTRIES_DIR, memberId);
  await ensureDir(entryDir);
  await writeFile(join(entryDir, `${entry.id}.json`), JSON.stringify(entry, null, 2));
}

export async function loadEntry(memberId: string, entryId: string): Promise<OracleEntry | null> {
  const path = join(ENTRIES_DIR, memberId, `${entryId}.json`);
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function listEntries(memberId: string): Promise<OracleEntry[]> {
  const entryDir = join(ENTRIES_DIR, memberId);
  if (!existsSync(entryDir)) return [];
  
  const files = await readdir(entryDir).catch(() => []);
  const entries = [];
  for (const file of files.filter(f => f.endsWith('.json'))) {
    const raw = await readFile(join(entryDir, file), 'utf-8');
    entries.push(JSON.parse(raw));
  }
  return entries.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export async function deleteEntry(memberId: string, entryId: string) {
  const { unlink } = await import('fs/promises');
  const path = join(ENTRIES_DIR, memberId, `${entryId}.json`);
  if (existsSync(path)) {
    await unlink(path);
  }
}

// ──────────────────────────────────────────────
// Settings
// ──────────────────────────────────────────────

export async function loadAdminSettings() {
  const path = join(SETTINGS_DIR, 'admin-defaults.json');
  if (!existsSync(path)) {
    return {
      admin_defaults: {
        writing_style: 'cinematic',
        creativity_level: 'balanced',
        scene_length: 'medium',
        detail_level: 'moderate',
        tone_profile: 'dark_fantasy',
        max_paragraphs: 12,
        enable_draft_footer: true,
        enable_instruction_readout: true,
      },
      updated_at: new Date().toISOString(),
    };
  }
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function saveAdminSettings(settings: any) {
  await ensureDir(SETTINGS_DIR);
  settings.updated_at = new Date().toISOString();
  await writeFile(join(SETTINGS_DIR, 'admin-defaults.json'), JSON.stringify(settings, null, 2));
}

export async function loadMemberSettings(memberId: string) {
  const path = join(SETTINGS_DIR, `${memberId}.json`);
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function saveMemberSettings(memberId: string, settings: any) {
  await ensureDir(SETTINGS_DIR);
  settings.updated_at = new Date().toISOString();
  await writeFile(join(SETTINGS_DIR, `${memberId}.json`), JSON.stringify(settings, null, 2));
}
