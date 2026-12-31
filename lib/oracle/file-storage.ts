// File-based storage layer for Oracle content
// Supabase handles auth/permissions, GitHub repo stores actual content
import { readFile, writeFile, mkdir, readdir, rm, unlink } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';

const ORACLE_BASE = join(process.cwd(), 'oracle');
const STORIES_DIR = join(ORACLE_BASE, 'stories');
const ENTRIES_DIR = join(ORACLE_BASE, 'entries');
const SETTINGS_DIR = join(ORACLE_BASE, 'settings');

async function ensureDir(path: string) {
  if (!existsSync(path)) {
    await mkdir(path, { recursive: true });
  }
}

// ──────────────────────────────────────────────
// ID Generation (compatible with UUID format used in Supabase)
// ──────────────────────────────────────────────

export function generateId(): string {
  return randomUUID();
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

export interface ChapterData {
  id: string;
  title: string;
  body: string;
  chapter_order: number;
  updated_at: string;
}

export interface ChapterRevision {
  id: string;
  chapter_id: string;
  title: string;
  body: string;
  saved_at: string;
}

export interface StoryElement {
  id: string;
  element_type: 'CHARACTER' | 'PLACE';
  name: string;
  description: string;
}

export interface StoryLore {
  id: string;
  title: string;
  content: string;
  canon_state: string;
  source_note: string;
}

export interface TimelineEvent {
  id: string;
  title: string;
  description: string;
  occurred_at: string | null;
  canon_state: string;
  sort_order: number;
}

export interface StoryRelationship {
  id: string;
  source_element_id: string;
  target_element_id: string;
  relationship_type: string;
  description: string;
}

export interface VisualReference {
  id: string;
  title: string;
  media_type: 'IMAGE' | 'VIDEO';
  source_type: 'REPOSITORY' | 'GALLERY';
  repository_path: string | null;
  gallery_item_id: string | null;
}

export interface StorySubmission {
  id: string;
  story_id: string;
  status: string;
  created_at: string;
  moderator_note: string;
}

export interface StoryData {
  meta: StoryMeta;
  chapters: ChapterData[];
  chapter_revisions: ChapterRevision[];
  elements: StoryElement[];
  lore: StoryLore[];
  timeline: TimelineEvent[];
  relationships: StoryRelationship[];
  visual_references: VisualReference[];
  submission: StorySubmission | null;
}

function storyDir(memberId: string, storyId: string): string {
  return join(STORIES_DIR, memberId, storyId);
}

export async function saveStoryFull(memberId: string, storyId: string, data: StoryData) {
  const dir = storyDir(memberId, storyId);
  await ensureDir(dir);
  await ensureDir(join(dir, 'chapters'));
  await ensureDir(join(dir, 'revisions'));

  await writeFile(join(dir, 'meta.json'), JSON.stringify(data.meta, null, 2));
  await writeFile(join(dir, 'chapters.json'), JSON.stringify(data.chapters, null, 2));
  await writeFile(join(dir, 'chapter-revisions.json'), JSON.stringify(data.chapter_revisions, null, 2));
  await writeFile(join(dir, 'elements.json'), JSON.stringify(data.elements, null, 2));
  await writeFile(join(dir, 'lore.json'), JSON.stringify(data.lore, null, 2));
  await writeFile(join(dir, 'timeline.json'), JSON.stringify(data.timeline, null, 2));
  await writeFile(join(dir, 'relationships.json'), JSON.stringify(data.relationships, null, 2));
  await writeFile(join(dir, 'visual-references.json'), JSON.stringify(data.visual_references, null, 2));
  await writeFile(join(dir, 'submission.json'), JSON.stringify(data.submission, null, 2));
}

export async function loadStoryFull(memberId: string, storyId: string): Promise<StoryData | null> {
  const dir = storyDir(memberId, storyId);
  if (!existsSync(dir)) return null;

  try {
    const load = async (file: string) => {
      const path = join(dir, file);
      if (!existsSync(path)) return null;
      return JSON.parse(await readFile(path, 'utf-8'));
    };

    const meta = await load('meta.json') as StoryMeta | null;
    if (!meta) return null;

    return {
      meta,
      chapters: (await load('chapters.json')) ?? [],
      chapter_revisions: (await load('chapter-revisions.json')) ?? [],
      elements: (await load('elements.json')) ?? [],
      lore: (await load('lore.json')) ?? [],
      timeline: (await load('timeline.json')) ?? [],
      relationships: (await load('relationships.json')) ?? [],
      visual_references: (await load('visual-references.json')) ?? [],
      submission: await load('submission.json'),
    };
  } catch {
    return null;
  }
}

export async function listStories(memberId: string): Promise<StoryMeta[]> {
  const memberDir = join(STORIES_DIR, memberId);
  if (!existsSync(memberDir)) return [];

  const dirs = await readdir(memberDir).catch(() => []);
  const stories: StoryMeta[] = [];
  for (const dir of dirs) {
    const metaPath = join(memberDir, dir, 'meta.json');
    if (existsSync(metaPath)) {
      const raw = await readFile(metaPath, 'utf-8');
      stories.push(JSON.parse(raw));
    }
  }
  return stories.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
}

export async function createStory(memberId: string, title: string, synopsis: string, genre: string): Promise<StoryMeta> {
  const id = generateId();
  const now = new Date().toISOString();
  const meta: StoryMeta = {
    id,
    title,
    synopsis,
    genre,
    status: 'DRAFT',
    created_at: now,
    updated_at: now,
  };

  const firstChapter: ChapterData = {
    id: generateId(),
    title: 'Chapter One',
    body: '',
    chapter_order: 1,
    updated_at: now,
  };

  const data: StoryData = {
    meta,
    chapters: [firstChapter],
    chapter_revisions: [],
    elements: [],
    lore: [],
    timeline: [],
    relationships: [],
    visual_references: [],
    submission: null,
  };

  await saveStoryFull(memberId, id, data);
  return meta;
}

export async function deleteStory(memberId: string, storyId: string) {
  const dir = storyDir(memberId, storyId);
  if (existsSync(dir)) {
    await rm(dir, { recursive: true, force: true });
  }
}

// ──────────────────────────────────────────────
// Oracle Entries (reflections)
// ──────────────────────────────────────────────

export interface OracleEntryContent {
  prompt_code: string | null;
  prompt: string;
  reflection: string;
  gallery_media: Array<{
    title: string;
    media_type: string;
    repository_path?: string;
    item_id?: string;
    asset_id?: string;
  }>;
}

export interface OracleEntry {
  id: string;
  owner_id: string;
  title: string;
  content: OracleEntryContent;
  tags: string[];
  mood_code: string | null;
  intention: string | null;
  scheduled_for: string | null;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export interface OracleEntryRevision {
  id: string;
  entry_id: string;
  title: string;
  content: Record<string, unknown>;
  tags: string[];
  mood_code: string | null;
  intention: string | null;
  scheduled_for: string | null;
  saved_at: string;
}

function entryPath(memberId: string, entryId: string): string {
  return join(ENTRIES_DIR, memberId, `${entryId}.json`);
}

function revisionsPath(memberId: string, entryId: string): string {
  return join(ENTRIES_DIR, memberId, `${entryId}-revisions.json`);
}

export async function saveEntry(memberId: string, entry: OracleEntry) {
  await ensureDir(join(ENTRIES_DIR, memberId));
  entry.owner_id = memberId;
  await writeFile(entryPath(memberId, entry.id), JSON.stringify(entry, null, 2));
}

export async function loadEntry(memberId: string, entryId: string): Promise<OracleEntry | null> {
  const path = entryPath(memberId, entryId);
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function updateEntry(memberId: string, entryId: string, updates: Partial<OracleEntry>) {
  const entry = await loadEntry(memberId, entryId);
  if (!entry) return null;
  const updated = { ...entry, ...updates, updated_at: new Date().toISOString() };
  await saveEntry(memberId, updated);
  return updated;
}

export async function deleteEntry(memberId: string, entryId: string) {
  const path = entryPath(memberId, entryId);
  const revisionsFile = revisionsPath(memberId, entryId);
  if (existsSync(path)) await unlink(path);
  if (existsSync(revisionsFile)) await unlink(revisionsFile);
}

export async function listEntries(memberId: string): Promise<OracleEntry[]> {
  const entryDir = join(ENTRIES_DIR, memberId);
  if (!existsSync(entryDir)) return [];

  const files = await readdir(entryDir).catch(() => []);
  const entries: OracleEntry[] = [];
  for (const file of files.filter(f => f.endsWith('.json') && !f.includes('-revisions'))) {
    try {
      const raw = await readFile(join(entryDir, file), 'utf-8');
      entries.push(JSON.parse(raw));
    } catch { /* skip corrupted files */ }
  }
  return entries.sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());
}

export async function saveEntryRevision(memberId: string, entry: OracleEntry): Promise<OracleEntryRevision> {
  const revision: OracleEntryRevision = {
    id: generateId(),
    entry_id: entry.id,
    title: entry.title,
    content: entry.content as unknown as Record<string, unknown>,
    tags: entry.tags,
    mood_code: entry.mood_code,
    intention: entry.intention,
    scheduled_for: entry.scheduled_for,
    saved_at: new Date().toISOString(),
  };

  const rPath = revisionsPath(memberId, entry.id);
  let revisions: OracleEntryRevision[] = [];
  if (existsSync(rPath)) {
    const raw = await readFile(rPath, 'utf-8');
    revisions = JSON.parse(raw);
  }
  revisions.unshift(revision);
  await writeFile(rPath, JSON.stringify(revisions, null, 2));
  return revision;
}

export async function listEntryRevisions(memberId: string, entryId: string): Promise<OracleEntryRevision[]> {
  const path = revisionsPath(memberId, entryId);
  if (!existsSync(path)) return [];
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function loadEntryRevision(memberId: string, revisionId: string): Promise<OracleEntryRevision | null> {
  const entryDir = join(ENTRIES_DIR, memberId);
  if (!existsSync(entryDir)) return null;

  const files = await readdir(entryDir).catch(() => []);
  for (const file of files.filter(f => f.endsWith('-revisions.json'))) {
    const raw = await readFile(join(entryDir, file), 'utf-8');
    const revisions: OracleEntryRevision[] = JSON.parse(raw);
    const found = revisions.find(r => r.id === revisionId);
    if (found) return found;
  }
  return null;
}

// ──────────────────────────────────────────────
// Settings
// ──────────────────────────────────────────────

export interface OracleAdminSettingsData {
  admin_defaults: Record<string, unknown>;
  updated_at: string;
}

export async function loadAdminSettings(): Promise<OracleAdminSettingsData> {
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

export async function saveAdminSettings(settings: OracleAdminSettingsData) {
  await ensureDir(SETTINGS_DIR);
  settings.updated_at = new Date().toISOString();
  await writeFile(join(SETTINGS_DIR, 'admin-defaults.json'), JSON.stringify(settings, null, 2));
}

export async function loadMemberSettings(memberId: string): Promise<Record<string, unknown> | null> {
  const path = join(SETTINGS_DIR, `${memberId}.json`);
  if (!existsSync(path)) return null;
  const raw = await readFile(path, 'utf-8');
  return JSON.parse(raw);
}

export async function saveMemberSettings(memberId: string, settings: Record<string, unknown>) {
  await ensureDir(SETTINGS_DIR);
  (settings as Record<string, unknown>).updated_at = new Date().toISOString();
  await writeFile(join(SETTINGS_DIR, `${memberId}.json`), JSON.stringify(settings, null, 2));
}

export async function countAllStories(): Promise<number> {
  if (!existsSync(STORIES_DIR)) return 0;
  
  const memberDirs = await readdir(STORIES_DIR).catch(() => []);
  let count = 0;
  for (const memberDir of memberDirs) {
    const storyDirs = await readdir(join(STORIES_DIR, memberDir)).catch(() => []);
    count += storyDirs.length;
  }
  return count;
}
